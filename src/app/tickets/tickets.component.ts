import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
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

/** Les trois étapes d'une visite, dans l'ordre où le patient les passe. */
export type EtapeVisite = 'caisse' | 'triage' | 'consultation' | 'terminee';

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [GuideComponent, AccesPortailComponent, FicheIdentiteComponent, DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent, ChoixPatientComponent],
  templateUrl: './tickets.component.html',
  styleUrls: ['./tickets.component.css'],
})
export class TicketsComponent implements OnInit {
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

  motifConsultation: MotifConsultation[] = [];
  modaleOuverte = false;
  selection: Ticket | null = null;
  patient: PatientChoisi | null = null;
  enregistrement = false;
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
          // Étape suivante proposée : la caisse (le patient règle avant le triage et la consultation).
          const peutEncaisser = this.auth.hasPermission('CAISSE.READ') && !!cree?.id;
          this.snackBar.open('Ticket créé. Étape suivante : la caisse.', peutEncaisser ? 'Aller à la caisse' : 'OK', {duration: 8000})
            .onAction().subscribe(() => { if (peutEncaisser) void this.router.navigate(['/caisse', cree.id]); });
        },
        error: erreur => this.erreurFormulaire = typeof erreur.error === 'string' && erreur.error
          ? erreur.error : modification ? 'Impossible de modifier le ticket.' : 'Impossible de créer le ticket.',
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

  etat(ticket: Ticket): string { return ticket.etat === 'Traiter' ? 'Traité' : ticket.etat || 'En attente'; }

  ouvrirConsultation(ticket: Ticket): void { void this.router.navigate(['/consultation'], {queryParams: {ticket: ticket.id}}); }
  ouvrirTriage(ticket: Ticket): void { void this.router.navigate(['/triage', ticket.id]); }
  imprimerRecu(ticket: Ticket): void { void this.router.navigate(['/recu', ticket.id]); }
}
