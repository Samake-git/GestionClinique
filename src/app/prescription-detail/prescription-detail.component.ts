import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { AuthService } from '../service/auth.service';
import { PrescriptionService } from '../service/prescription.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';

/** Médicaments d'une ordonnance : ajout et modification en fenêtre modale. */
@Component({
  selector: 'app-prescription-detail',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent],
  templateUrl: './prescription-detail.component.html',
  styleUrls: ['./prescription-detail.component.css'],
})
export class PrescriptionDetailComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly prescriptions = inject(PrescriptionService);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(MatSnackBar);

  readonly form = inject(FormBuilder).nonNullable.group({
    nomMedicament: ['', [Validators.required, Validators.maxLength(150)]],
    dosage: ['', [Validators.required, Validators.maxLength(80)]],
    frequence: ['', [Validators.required, Validators.maxLength(80)]],
    duree: ['', [Validators.required, Validators.maxLength(80)]],
    instructions: ['', Validators.maxLength(500)],
    datePremierDose: [''],
    heurePremierDose: [''],
  });

  prescriptionId = 0;
  prescription?: Prescription;
  lignes: PrescriptionDetail[] = [];
  chargement = true;
  erreur = false;
  modaleOuverte = false;
  selection: PrescriptionDetail | null = null;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';

  ngOnInit(): void {
    this.prescriptionId = Number(this.route.snapshot.paramMap.get('id'));
    this.prescriptions.getPrescriptionById(this.prescriptionId).subscribe({next: p => this.prescription = p});
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = false;
    this.prescriptions.getPrescriptionDetails(this.prescriptionId).pipe(finalize(() => this.chargement = false)).subscribe({
      next: lignes => this.lignes = Array.isArray(lignes) ? lignes : [lignes],
      error: () => this.erreur = true,
    });
  }

  /** « 08:00:00 » → « 08:00 ». */
  heure(valeur: unknown): string {
    return typeof valeur === 'string' ? valeur.slice(0, 5) : '';
  }

  ouvrir(ligne: PrescriptionDetail | null): void {
    this.selection = ligne;
    this.erreurFormulaire = '';
    this.form.reset();
    if (ligne) {
      this.form.setValue({
        nomMedicament: ligne.nomMedicament ?? '', dosage: ligne.dosage ?? '', frequence: ligne.frequence ?? '',
        duree: ligne.duree ?? '', instructions: ligne.instructions ?? '',
        datePremierDose: (ligne.datePremierDose ?? '').slice(0, 10), heurePremierDose: this.heure(ligne.heurePremierDose),
      });
    }
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = 'Renseignez le médicament, le dosage, la fréquence et la durée.';
      return;
    }
    const v = this.form.getRawValue();
    const corps = {
      ...v,
      datePremierDose: v.datePremierDose || undefined,
      heurePremierDose: (v.heurePremierDose || undefined) as unknown as Date | undefined,
    } as PrescriptionDetail;
    const selection = this.selection;
    const requete = selection?.id
      ? this.prescriptions.updatePrescriptionDetail(selection.id, {...corps, id: selection.id})
      : this.prescriptions.createPrescriptionDetail(corps, this.prescriptionId);
    this.erreurFormulaire = '';
    this.enregistrement = true;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: () => {
        this.modaleOuverte = false;
        this.snackBar.open(selection ? 'Médicament modifié.' : 'Médicament ajouté.', 'Fermer', {duration: 3000});
        this.charger();
      },
      error: () => this.erreurFormulaire = 'Enregistrement impossible : l’ordonnance a peut-être déjà été délivrée en pharmacie.',
    });
  }

  supprimer(ligne: PrescriptionDetail): void {
    if (!ligne.id || this.suppression) return;
    const id = ligne.id;
    this.confirmations.confirmer({titre: `Retirer ${ligne.nomMedicament || 'ce médicament'} ?`, bouton: 'Retirer', danger: true,
      texte: 'La ligne sera retirée de l’ordonnance.'}).subscribe(ok => {
      if (!ok) return;
      this.suppression = id;
      this.prescriptions.deletePrescriptionDetail(id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Médicament retiré.', 'Fermer', {duration: 3000}); this.charger(); },
        error: () => this.snackBar.open('Impossible de retirer cette ligne (déjà délivrée ?).', 'Fermer', {duration: 5000}),
      });
    });
  }
}
