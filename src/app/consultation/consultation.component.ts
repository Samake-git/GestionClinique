import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Consultation } from '../interfaces/consultation.model';
import { Ticket } from '../interfaces/ticket.model';
import { AuthService } from '../service/auth.service';
import { ConsultationService } from '../service/consultation.service';
import { TicketService } from '../service/ticket.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { TriageComponent } from '../triage/triage.component';
import { GuideComponent } from '../shared/guide.component';
import { PrescriptionKineComponent } from '../reeducation/prescription-kine.component';
import { PrescriptionLaboComponent } from '../laboratoire/prescription-labo.component';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { Prescription } from '../service/laboratoire.service';

@Component({
  selector: 'app-consultation',
  standalone: true,
  imports: [GuideComponent, DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent,
    ChoixPatientComponent, TriageComponent, PrescriptionKineComponent, PrescriptionLaboComponent],
  templateUrl: './consultation.component.html',
  styleUrl: './consultation.component.css',
})
export class ConsultationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly consultations = inject(ConsultationService);
  private readonly tickets = inject(TicketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly typesAnalyse = inject(TypeAnalyseService);

  /** Consultation pour laquelle la fenêtre « Analyses » est ouverte. */
  analysesPour: number | null = null;
  catalogueLabo: TypeAnalyse[] = [];
  /** La note de consultation sert de renseignements cliniques pour le laboratoire (modifiable). */
  analysesNote = '';

  get peutDemanderAnalyses(): boolean {
    return this.auth.hasPermission('LABORATOIRE.CREATE') && this.auth.hasPermission('LABORATOIRE.READ');
  }

  /** Ouvre la liste des examens sur place : le médecin coche, le laboratoire s'occupe du reste. */
  demanderAnalyses(consultationId: number, note?: string | null): void {
    if (!this.peutDemanderAnalyses) return;
    this.analysesNote = (note ?? '').trim().slice(0, 500);
    if (this.catalogueLabo.length) { this.analysesPour = consultationId; return; }
    this.typesAnalyse.getAllTypeAnalyses().subscribe({
      next: types => { this.catalogueLabo = types; this.analysesPour = consultationId; },
      error: () => this.snackBar.open('Le catalogue des examens est indisponible.', 'Fermer', {duration: 4000}),
    });
  }

  analysesPrescrites(prescription: Prescription): void {
    this.analysesPour = null;
    const n = prescription.creees.length;
    this.snackBar.open(n ? `${n} examen(s) demandé(s) au laboratoire. Le patient passe à la caisse pour les régler.`
      : 'Aucun nouvel examen : ils étaient déjà demandés.', 'Fermer', {duration: 6000});
  }

  readonly liste = new ListePaginee<Consultation>(
    (q, page, taille) => this.consultations.getConsultationsPage(q, page, taille), inject(DestroyRef));

  readonly form = inject(FormBuilder).nonNullable.group({
    description: ['', [Validators.maxLength(4000)]],
    note: ['', [Validators.required, Validators.maxLength(4000)]],
  });

  modaleOuverte = false;
  selection: Consultation | null = null;
  patient: PatientChoisi | null = null;
  ticket: Ticket | null = null;
  ticketEnCours = false;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';
  message = '';

  get peutCreer(): boolean {
    return this.auth.hasPermission('CONSULTATIONS.CREATE') && this.auth.hasPermission('PATIENTS.READ');
  }
  get peutModifier(): boolean { return this.auth.hasPermission('CONSULTATIONS.UPDATE'); }

  ngOnInit(): void {
    this.liste.charger();
    const ticketId = Number(this.route.snapshot.queryParamMap.get('ticket'));
    if (Number.isSafeInteger(ticketId) && ticketId > 0
      && this.auth.hasPermission('ACCUEIL.READ') && this.auth.hasPermission('CONSULTATIONS.CREATE')) {
      this.ticketEnCours = true;
      this.tickets.getTicketById(ticketId).pipe(finalize(() => this.ticketEnCours = false)).subscribe({
        next: ticket => {
          if (!ticket.patientAccueil || ticket.etat === 'Traiter') {
            this.message = 'Ce ticket doit être associé à un patient et encore ouvert.';
            return;
          }
          if (ticket.etat === 'En consultation') {
            this.message = `La consultation du ticket nº ${ticket.id} est déjà enregistrée : ouvrez-la dans la liste pour la compléter, prescrire ou demander des analyses.`;
            return;
          }
          if (ticket.priseEnCharge && !ticket.prisParMoi && !this.auth.isUserAdmin()) {
            this.message = `Ce ticket est pris en charge par Dr ${ticket.priseEnCharge.medecin}.`;
            return;
          }
          this.nouvelle();
          this.ticket = ticket;
          this.patient = ticket.patientAccueil;
        },
        error: () => this.message = 'Impossible d’ouvrir ce ticket.',
      });
    }
  }

  nouvelle(): void {
    this.selection = null;
    this.ticket = null;
    this.patient = null;
    this.erreurFormulaire = '';
    this.form.reset();
    this.modaleOuverte = true;
  }

  modifier(consultation: Consultation): void {
    this.nouvelle();
    this.selection = consultation;
    this.patient = consultation.patient;
    this.form.setValue({description: consultation.description ?? '', note: consultation.note ?? ''});
  }

  fermer(): void {
    if (this.enregistrement) return;
    this.modaleOuverte = false;
    if (this.route.snapshot.queryParamMap.has('ticket')) {
      void this.router.navigate([], {queryParams: {ticket: null}, queryParamsHandling: 'merge', replaceUrl: true});
    }
    this.ticket = null;
  }

  enregistrer(puisAnalyses = false): void {
    if (this.enregistrement) return;
    if (this.form.invalid || !this.patient) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = this.patient ? 'Renseignez la note de consultation.' : 'Choisissez le patient.';
      return;
    }
    this.erreurFormulaire = '';
    this.enregistrement = true;
    const {description, note} = this.form.getRawValue();
    const corps: Consultation = {
      id: this.selection?.id ?? 0,
      ticketId: this.ticket?.id,
      patient: {id: this.patient.id, nom: this.patient.nom, prenom: this.patient.prenom},
      description: description.trim() || 'Aucun antécédent connu', note,
      dateCreation: this.selection?.dateCreation ?? new Date().toISOString(),
    };
    const requete = this.selection
      ? this.consultations.modifierConsultation(this.selection.id, corps)
      : this.consultations.ajouterConsultation(corps);
    const modification = !!this.selection;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: (enregistree: Partial<Consultation> | null) => {
        this.enregistrement = false;
        const patient = corps.patient;
        this.fermer();
        this.liste.charger();
        const id = enregistree?.id ?? (modification ? corps.id : undefined);
        if (id && puisAnalyses) {
          this.snackBar.open('Consultation enregistrée. Cochez les examens à demander.', 'Fermer', {duration: 3000});
          this.demanderAnalyses(id, note);
          return;
        }
        if (id && this.auth.hasPermission('PRESCRIPTIONS.CREATE')) {
          // Enchaîner sur l’ordonnance sans ressaisir le patient.
          this.snackBar.open(modification ? 'Consultation modifiée.' : 'Consultation enregistrée.', 'Prescrire', {duration: 8000})
            .onAction().subscribe(() => this.prescrire(id, patient));
        } else {
          this.snackBar.open(modification ? 'Consultation modifiée.' : 'Consultation enregistrée.', 'Fermer', {duration: 3000});
        }
      },
      error: erreur => this.erreurFormulaire = erreur.status === 409
        ? (typeof erreur.error?.detail === 'string' ? erreur.error.detail : 'Le ticket a changé ou a déjà été traité. Vérifiez la file d’accueil.')
        : 'Impossible d’enregistrer la consultation. Réessayez.',
    });
  }

  /** Consultation dont le médecin prescrit la rééducation (fenêtre ouverte). */
  reeducation?: Consultation;

  prescrireReeducation(c: Consultation): void { this.reeducation = c; }

  reeducationEnvoyee(): void {
    this.reeducation = undefined;
    this.snackBar.open('Prescription envoyée au centre de rééducation.', 'Fermer', {duration: 4000});
  }

  prescrire(consultationId: number, patient: {id: number; nom?: string; prenom?: string}): void {
    void this.router.navigate(['/prescription'], {queryParams: {
      patient: patient.id, nom: patient.nom ?? '', prenom: patient.prenom ?? '', consultation: consultationId}});
  }

  supprimer(consultation: Consultation): void {
    if (this.suppression) return;
    this.confirmations.confirmer({
      titre: 'Supprimer cette consultation ?', bouton: 'Supprimer', danger: true,
      texte: `La consultation de ${consultation.patient?.prenom ?? ''} ${consultation.patient?.nom ?? ''} sera supprimée définitivement.`,
    }).subscribe(ok => {
      if (!ok) return;
      this.suppression = consultation.id;
      this.consultations.supprimerConsultation(consultation.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Consultation supprimée.', 'Fermer', {duration: 3000}); this.liste.charger(); },
        error: erreur => this.snackBar.open(erreur.status === 409
          ? 'Cette consultation contient des demandes d’analyse : elle ne peut pas être supprimée.'
          : 'Impossible de supprimer la consultation.', 'Fermer', {duration: 5000}),
      });
    });
  }
}
