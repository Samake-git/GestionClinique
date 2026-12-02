import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { Prescription } from '../interfaces/prescription.model';
import { OrdonnanceDialogComponent } from '../ordonnance-dialog/ordonnance-dialog.component';
import { AuthService } from '../service/auth.service';
import { PrescriptionService } from '../service/prescription.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';

@Component({
  selector: 'app-prescription',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent, ChoixPatientComponent],
  templateUrl: './prescription.component.html',
  styleUrls: ['./prescription.component.css'],
})
export class PrescriptionComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly prescriptions = inject(PrescriptionService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly liste = new ListePaginee<Prescription>(
    (q, page, taille) => this.prescriptions.getPrescriptionsPage(q, page, taille), inject(DestroyRef));
  readonly form = inject(FormBuilder).nonNullable.group({
    commentaire: ['', [Validators.required, Validators.maxLength(1000)]],
  });

  modaleOuverte = false;
  patient: PatientChoisi | null = null;
  enregistrement = false;
  suppression?: number;
  ouverture?: number;
  erreurFormulaire = '';

  get peutCreer(): boolean {
    return this.auth.hasPermission('PRESCRIPTIONS.CREATE') && this.auth.hasPermission('PATIENTS.READ');
  }
  get peutGererMedicaments(): boolean {
    return this.auth.hasPermission('PRESCRIPTIONS.CREATE') || this.auth.hasPermission('PRESCRIPTIONS.UPDATE')
      || this.auth.hasPermission('PRESCRIPTIONS.DELETE');
  }

  ngOnInit(): void { this.liste.charger(); }

  nouvelle(): void {
    this.patient = null;
    this.erreurFormulaire = '';
    this.form.reset();
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement || !this.peutCreer) return;
    if (!this.patient || this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = this.patient ? 'Ajoutez un commentaire (diagnostic ou consigne).' : 'Choisissez le patient.';
      return;
    }
    this.erreurFormulaire = '';
    this.enregistrement = true;
    this.prescriptions.createPrescription({patient: {id: this.patient.id}, commentaire: this.form.getRawValue().commentaire})
      .pipe(finalize(() => this.enregistrement = false)).subscribe({
        next: creee => {
          this.modaleOuverte = false;
          this.liste.charger();
          const message = this.snackBar.open('Prescription créée. Ajoutez maintenant les médicaments.', 'Ajouter', {duration: 6000});
          if (creee?.id && this.peutGererMedicaments) message.onAction().subscribe(() => this.medicaments(creee.id));
        },
        error: () => this.erreurFormulaire = 'Impossible de créer la prescription. Réessayez.',
      });
  }

  voir(prescription: Prescription): void {
    if (this.ouverture) return;
    this.ouverture = prescription.id;
    forkJoin({
      prescription: this.prescriptions.getPrescriptionById(prescription.id),
      details: this.prescriptions.getPrescriptionDetails(prescription.id),
    }).pipe(finalize(() => this.ouverture = undefined)).subscribe({
      next: data => this.dialog.open(OrdonnanceDialogComponent, {
        data, width: '640px', maxWidth: 'calc(100vw - 24px)', maxHeight: '86vh', panelClass: 'ordonnance-dialog',
      }),
      error: () => this.snackBar.open('Impossible d’ouvrir l’ordonnance.', 'Fermer', {duration: 4000}),
    });
  }

  medicaments(id: number): void { void this.router.navigate(['/prescription-detail', id]); }

  supprimer(prescription: Prescription): void {
    if (this.suppression) return;
    this.confirmations.confirmer({
      titre: `Supprimer la prescription nº ${prescription.id} ?`, bouton: 'Supprimer', danger: true,
      texte: 'L’ordonnance et ses médicaments seront supprimés définitivement.',
    }).subscribe(ok => {
      if (!ok) return;
      this.suppression = prescription.id;
      this.prescriptions.deletePrescription(prescription.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Prescription supprimée.', 'Fermer', {duration: 3000}); this.liste.charger(); },
        error: () => this.snackBar.open('Impossible de supprimer cette prescription (déjà délivrée en pharmacie ?).', 'Fermer', {duration: 5000}),
      });
    });
  }
}
