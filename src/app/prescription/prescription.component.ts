import { messageErreur } from '../shared/message-erreur';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { Prescription } from '../interfaces/prescription.model';
import { OrdonnanceDialogComponent } from '../ordonnance-dialog/ordonnance-dialog.component';
import { AuthService } from '../service/auth.service';
import { PrescriptionService } from '../service/prescription.service';
import { PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { TablePagesComponent } from '../shared/table-pages.component';
import { estGardee } from '../hors-ligne/hors-ligne.interceptor';
import { ImpressionLocaleService } from '../hors-ligne/impression-locale';
import { NumeroPipe } from '../hors-ligne/numero.pipe';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
import { ouvrirPdf } from './posologie';
import { MonCachetComponent } from './mon-cachet.component';
import { RedactionOrdonnanceComponent } from './redaction-ordonnance.component';
import { GuideComponent } from '../shared/guide.component';

@Component({
  selector: 'app-prescription',
  standalone: true,
  imports: [NumeroPipe, GuideComponent, DatePipe, MatIconModule, RouterLink, TablePagesComponent, RedactionOrdonnanceComponent, MonCachetComponent],
  templateUrl: './prescription.component.html',
  styleUrls: ['./prescription.component.css'],
})
export class PrescriptionComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly prescriptions = inject(PrescriptionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly liste = new ListePaginee<Prescription>(
    (q, page, taille) => this.prescriptions.getPrescriptionsPage(q, page, taille), inject(DestroyRef));
  modaleOuverte = false;
  cachetOuvert = false;
  patient: PatientChoisi | null = null;
  consultationId: number | null = null;
  suppression?: number;
  ouverture?: number;
  impression?: number;

  get peutCreer(): boolean {
    return this.auth.hasPermission('PRESCRIPTIONS.CREATE') && this.auth.hasPermission('PATIENTS.READ');
  }
  get peutGererMedicaments(): boolean {
    return this.auth.hasPermission('PRESCRIPTIONS.CREATE') || this.auth.hasPermission('PRESCRIPTIONS.UPDATE')
      || this.auth.hasPermission('PRESCRIPTIONS.DELETE');
  }

  ngOnInit(): void {
    this.liste.charger();
    // « Prescrire » depuis une consultation : le patient et la consultation arrivent dans l’adresse.
    const parametres = this.route.snapshot.queryParamMap;
    const patientId = Number(parametres.get('patient'));
    if (patientId && this.peutCreer) {
      this.patient = {id: patientId, nom: parametres.get('nom') ?? '', prenom: parametres.get('prenom') ?? ''};
      this.consultationId = Number(parametres.get('consultation')) || null;
      this.modaleOuverte = true;
    }
  }

  nouvelle(): void {
    this.patient = null;
    this.consultationId = null;
    this.modaleOuverte = true;
  }

  fermer(): void {
    this.modaleOuverte = false;
    if (this.route.snapshot.queryParamMap.has('patient')) void this.router.navigate([], {queryParams: {}, replaceUrl: true});
  }

  creee(ordonnance: Prescription): void {
    this.fermer();
    this.liste.charger();
    const message = this.snackBar.open(estGardee(ordonnance) ? 'Ordonnance gardée sur ce poste : elle partira seule au retour du réseau.' : `Ordonnance nº ${ordonnance.numero ?? ordonnance.id} enregistrée.`,
      'Imprimer', {duration: 12000});
    message.onAction().subscribe(() => this.imprimer(ordonnance));
  }

  readonly provisoire = estProvisoire;
  private readonly locale = inject(ImpressionLocaleService);
  private readonly hl = inject(HorsLigneService);

  imprimer(ordonnance: Prescription): void {
    if (this.impression) return;
    // Faite pendant une coupure : le poste l'imprime lui-même.
    if (estGardee(ordonnance)) { void this.locale.ordonnance(ordonnance); return; }
    const id = this.hl.traduire(ordonnance).id;
    this.impression = id;
    this.prescriptions.pdf(id).pipe(finalize(() => this.impression = undefined)).subscribe({
      next: pdf => ouvrirPdf(pdf, 'ordonnance.pdf'),
      error: e => this.snackBar.open(e.status === 0 ? 'Hors connexion : cette ordonnance s’imprimera au retour du réseau.'
        : 'Impossible d’imprimer : ajoutez au moins un médicament à l’ordonnance.', 'Fermer', {duration: 5000}),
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
      titre: `Supprimer la prescription nº ${prescription.numero ?? prescription.id} ?`, bouton: 'Supprimer', danger: true,
      texte: 'L’ordonnance et ses médicaments seront supprimés définitivement.',
    }).subscribe(ok => {
      if (!ok) return;
      this.suppression = prescription.id;
      this.prescriptions.deletePrescription(prescription.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Prescription supprimée.', 'Fermer', {duration: 3000}); this.liste.charger(); },
        error: e => this.snackBar.open(messageErreur(e, 'Impossible de supprimer cette prescription (déjà délivrée en pharmacie ?).'), 'Fermer', {duration: 6000}),
      });
    });
  }
}
