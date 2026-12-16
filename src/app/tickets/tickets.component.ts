import { HistoriqueComponent } from '../shared/historique.component';
import { EtatTicketComponent } from './etat-ticket.component';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { finalize, map } from 'rxjs';
import { MotifConsultation } from '../interfaces/motifconsultation.model';
import { Ticket } from '../interfaces/ticket.model';
import { AuthService } from '../service/auth.service';
import { MotifConsultationService } from '../service/motifconsultation.service';
import { TicketService } from '../service/ticket.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';
import { MatDialog } from '@angular/material/dialog';
import { Patient } from '../interfaces/patient.model';
import { AjouterPatientComponent } from '../patient/ajouter-patient/ajouter-patient.component';
import { AccesPortail, AccesPortailComponent, TitulaireAcces } from '../shared/acces-portail.component';
import { FicheIdentiteComponent } from '../shared/fiche-identite.component';
import { resumeIdentite } from '../shared/identite';
import { PatientService } from '../service/patient.service';
import { CaisseCentraleService } from '../service/caisse-centrale.service';

/** Les trois étapes d'une visite, dans l'ordre où le patient les passe. */
export type EtapeVisite = 'caisse' | 'triage' | 'consultation' | 'terminee';

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [HistoriqueComponent, EtatTicketComponent, GuideComponent, AccesPortailComponent, FicheIdentiteComponent, DatePipe, ReactiveFormsModule, MatIconModule, TablePagesComponent, ModaleComponent, ChoixPatientComponent],
  templateUrl: './tickets.component.html',
  styleUrls: ['./tickets.component.css'],
})
export class TicketsComponent implements OnInit {
  /** Ticket dont on affiche l’historique. */
  historique: number | null = null;
  readonly auth = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly ticketService = inject(TicketService);
  private readonly motifs = inject(MotifConsultationService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly liste = new ListePaginee<Ticket>((q, page, taille) => this.ticketService.getTicketsPage(q, page, taille), inject(DestroyRef));
  /** Recherche de patient de l'accueil (droits ACCUEIL, sans l'annuaire complet des patients). */
  readonly sourcePatients = (terme: string) => this.ticketService.rechercherPatients(terme).pipe(map(p => p.slice(0, 8)));

  readonly form = inject(FormBuilder).nonNullable.group({
    description: ['', Validators.maxLength(255)],
    tel: ['', [Validators.required, Validators.maxLength(30)]],
    motifConsultationId: [0, Validators.min(1)],
  });

  /** « rapide » : nouveau patient inscrit avec le motif, la description et le téléphone ; le reste se complète plus tard. */
  mode: 'existant' | 'rapide' = 'existant';
  nomRapide = '';
  private readonly patients = inject(PatientService);
  private readonly caisse = inject(CaisseCentraleService);
  motifConsultation: MotifConsultation[] = [];
  modaleOuverte = false;
  selection: Ticket | null = null;
  patient: PatientChoisi | null = null;
  enregistrement = false;
  /** « Créer et encaisser » : la caisse s'ouvre aussitôt, patient choisi et montant prêt. */
  encaisserApres = false;
  suppression?: number;
  erreurFormulaire = '';
  acces: AccesPortail | null = null;
  titulaire: TitulaireAcces | null = null;
  readonly resume = resumeIdentite;
  private readonly dialog = inject(MatDialog);

  ngOnInit(): void {
    if (this.auth.hasPermission('ACCUEIL.CREATE') || this.auth.hasPermission('ACCUEIL.UPDATE')) {
      this.motifs.getAllmotifconsultations().subscribe({next: data => this.motifConsultation = data});
    }
    this.liste.charger();
    // Arrivée depuis la fiche patient tout juste créée : le ticket s'ouvre avec ce patient déjà choisi.
    const pour = (typeof history === 'undefined' ? null : history.state?.nouveauTicketPour) as PatientChoisi | null;
    if (pour?.id && this.auth.hasPermission('ACCUEIL.CREATE')) {
      this.nouveau();
      this.choisirPatient(pour);
      history.replaceState({...history.state, nouveauTicketPour: null}, '');
    }
  }

  nouveau(): void {
    this.selection = null;
    this.patient = null;
    this.erreurFormulaire = '';
    this.mode = 'existant';
    this.nomRapide = '';
    this.encaisserApres = this.peutEncaisser;
    this.form.reset();
    this.modaleOuverte = true;
  }

  modifier(ticket: Ticket): void {
    this.nouveau();
    this.selection = ticket;
    this.patient = ticket.patientAccueil ?? null;
    this.form.setValue({description: ticket.description ?? '', tel: ticket.tel ?? '', motifConsultationId: ticket.motifConsultation?.id ?? 0});
  }

  choisirPatient(patient: PatientChoisi | null): void {
    this.patient = patient;
    if (patient?.phone && !this.form.controls.tel.value) this.form.patchValue({tel: patient.phone});
  }

  /** Patient introuvable : sa fiche se crée sans quitter le ticket, puis il est choisi d'office. */
  creerFiche(terme: string): void {
    const chiffres = terme.replace(/\D/g, '');
    const pre = chiffres.length >= 6 && chiffres.length >= terme.replace(/\s/g, '').length - 4 ? {phone: terme} : {nom: terme};
    this.dialog.open(AjouterPatientComponent, {width: '720px', maxWidth: '95vw', data: {prefill: pre}})
      .afterClosed().subscribe(cree => {
        if (!cree || typeof cree !== 'object') return;
        const p = cree as Patient;
        this.choisirPatient({id: p.id, nom: p.nom, prenom: p.prenom, phone: p.phone, numeroDossier: p.numeroDossier, sexe: p.sexe,
          age: p.ageActuel ?? p.age, dateNaissance: p.dateNaissance, dateNaissanceEstimee: p.dateNaissanceEstimee});
        if (p.accesPortail) {
          this.titulaire = {prenom: p.prenom, nom: p.nom, numeroDossier: p.numeroDossier};
          this.acces = p.accesPortail;
        }
      });
  }

  fermerAcces(): void { this.acces = null; this.titulaire = null; }

  /** Prochaine étape de la visite : caisse, puis triage, puis consultation (une analyse ajoutée renvoie à la caisse). */
  etape(t: Ticket): EtapeVisite {
    if (!t.patientAccueil) return 'terminee';
    if (!t.estPaye) return 'caisse';
    if (t.etat === 'Traiter' || t.consulte) return 'terminee';
    return t.trie ? 'consultation' : 'triage';
  }

  etapeFaite(t: Ticket, e: 'caisse' | 'triage' | 'consultation'): boolean {
    if (e === 'caisse') return !!t.estPaye;
    if (e === 'triage') return !!t.trie;
    return !!t.consulte || t.etat === 'Traiter';
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (!this.auth.hasPermission(this.selection ? 'ACCUEIL.UPDATE' : 'ACCUEIL.CREATE')) return;
    if (!this.selection && this.mode === 'rapide') { this.enregistrerRapide(); return; }
    if (!this.selection && !this.patient) { this.erreurFormulaire = 'Choisissez le patient avant de créer le ticket.'; return; }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = 'Choisissez le motif et renseignez le téléphone.';
      return;
    }
    const valeurs = this.form.getRawValue();
    const motif = this.motifConsultation.find(m => m.id === Number(valeurs.motifConsultationId));
    const corps: Ticket = {
      id: this.selection?.id ?? 0,
      patientId: this.patient?.id,
      description: valeurs.description,
      tel: valeurs.tel,
      etat: this.selection ? this.selection.etat || 'Attente' : undefined,
      motifConsultation: {id: motif?.id ?? 0, prix: motif?.prix ?? 0, description: motif?.description ?? '', nom: motif?.nom ?? ''},
    };
    const modification = !!this.selection;
    this.erreurFormulaire = '';
    this.enregistrement = true;
    (modification ? this.ticketService.updateTicket(corps) : this.ticketService.createTicket(corps))
      .pipe(finalize(() => this.enregistrement = false)).subscribe({
        next: cree => {
          this.modaleOuverte = false;
          this.liste.charger();
          if (modification) { this.snackBar.open('Ticket modifié.', 'Fermer', {duration: 3000}); return; }
          this.apresCreation(cree, 'Ticket créé.');
        },
        error: erreur => this.erreurFormulaire = typeof erreur.error === 'string' && erreur.error
          ? erreur.error : modification ? 'Impossible de modifier le ticket.' : 'Impossible de créer le ticket.',
      });
  }

  /** Patient pas encore enregistré : sa fiche minimale et le ticket sont créés ensemble, puis direction la caisse. */
  private enregistrerRapide(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = 'Choisissez le motif et renseignez le téléphone.';
      return;
    }
    const v = this.form.getRawValue();
    this.erreurFormulaire = '';
    this.enregistrement = true;
    this.ticketService.createTicketRapide({motifConsultationId: Number(v.motifConsultationId), description: v.description, tel: v.tel,
      nomComplet: this.nomRapide.trim()}).pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: cree => {
        this.modaleOuverte = false;
        this.liste.charger();
        const dossier = cree?.patientAccueil?.numeroDossier;
        this.apresCreation(cree, `Patient inscrit${dossier ? ' (dossier ' + dossier + ')' : ''} et ticket créé.`);
      },
      error: erreur => this.erreurFormulaire = typeof erreur.error === 'string' && erreur.error ? erreur.error : 'Impossible de créer le ticket.',
    });
  }

  /** Triage et consultation ne concernent que les comptes qui les font (pas la caisse). */
  get voitSoins(): boolean { return this.auth.hasPermission('TRIAGE.READ') || this.auth.hasPermission('CONSULTATIONS.READ'); }

  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }

  /** Encaisser : la caisse centrale s'ouvre sur le patient, tout ce qu'il doit déjà coché. */
  encaisser(ticket: Ticket): void {
    const patient = ticket.patientAccueil?.id ?? ticket.patientId;
    void this.router.navigate(['/caisse'], {queryParams: patient ? {patient} : {}});
  }

  /** Après la création : droit à la caisse si demandé, sinon un rappel avec le raccourci. */
  private apresCreation(cree: Ticket, message: string): void {
    const patient = cree?.patientAccueil?.id ?? cree?.patientId;
    if (this.encaisserApres && this.peutEncaisser && patient) {
      void this.router.navigate(['/caisse'], {queryParams: {patient}});
      return;
    }
    const peutAller = this.auth.hasPermission('CAISSE.READ') && !!patient;
    this.snackBar.open(`${message} Étape suivante : la caisse.`, peutAller ? 'Encaisser' : 'OK', {duration: 8000})
      .onAction().subscribe(() => { if (peutAller) void this.router.navigate(['/caisse'], {queryParams: {patient}}); });
  }

  /** Fiche inscrite en vitesse : on la retrouve par son nº de dossier et on ouvre la fiche complète pour la terminer. */
  completerFiche(ticket: Ticket): void {
    const p = ticket.patientAccueil;
    if (!p) return;
    this.patients.getPatientsPage(p.numeroDossier || p.phone || p.nom, 0, 10).subscribe({
      next: page => {
        const patient = page.contenu?.find(x => x.id === p.id);
        if (!patient) { this.snackBar.open('Fiche du patient introuvable.', 'Fermer', {duration: 4000}); return; }
        // Nom provisoire de l'inscription rapide : les champs s'ouvrent vides pour saisir le vrai nom.
        const provisoire = patient.nom === 'À COMPLÉTER' && patient.prenom === 'Patient';
        this.dialog.open(AjouterPatientComponent, {width: '720px', maxWidth: '95vw',
          data: provisoire ? {...patient, nom: '', prenom: ''} : patient}).afterClosed().subscribe(ok => {
          if (ok) { this.snackBar.open('Fiche du patient complétée.', 'Fermer', {duration: 3000}); this.liste.charger(); }
        });
      },
      error: () => this.snackBar.open('Impossible d’ouvrir la fiche du patient.', 'Fermer', {duration: 4000}),
    });
  }

  supprimer(ticket: Ticket): void {
    if (this.suppression) return;
    this.confirmations.confirmer({titre: `Supprimer le ticket nº ${ticket.id} ?`, bouton: 'Supprimer', danger: true,
      texte: 'Le ticket sera retiré de la file d’accueil définitivement.'}).subscribe(ok => {
      if (!ok) return;
      this.suppression = ticket.id;
      this.ticketService.deleteTicket(ticket.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
        next: () => { this.snackBar.open('Ticket supprimé.', 'Fermer', {duration: 3000}); this.liste.charger(); },
        error: erreur => this.snackBar.open(typeof erreur.error === 'string' && erreur.error ? erreur.error
          : 'Impossible de supprimer ce ticket.', 'Fermer', {duration: 5000}),
      });
    });
  }


  /** Après une action du médecin (prise en charge, remise, clôture). */
  recharger(): void { this.liste.charger(); }
  ouvrirTriage(ticket: Ticket): void { void this.router.navigate(['/triage', ticket.id]); }
  /** Le reçu de caisse qui a réglé cette visite (le même que celui remis au patient), sinon l'ancien reçu du ticket. */
  imprimerRecu(ticket: Ticket): void {
    const patient = ticket.patientAccueil?.id;
    if (!patient) { void this.router.navigate(['/recu', ticket.id]); return; }
    this.caisse.situation(patient).subscribe({
      next: s => {
        const recu = s.recus.find(r => !r.annuleLe && r.lignes.some(l => l.source === 'VISITE' && l.sourceId === ticket.id));
        void this.router.navigate(recu ? ['/caisse/recus', recu.id] : ['/recu', ticket.id]);
      },
      error: () => void this.router.navigate(['/recu', ticket.id]),
    });
  }
}
