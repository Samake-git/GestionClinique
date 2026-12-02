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

@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule, RouterLink, TablePagesComponent, ModaleComponent, ChoixPatientComponent],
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
    description: ['', [Validators.required, Validators.maxLength(255)]],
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

  ngOnInit(): void {
    if (this.auth.hasPermission('ACCUEIL.CREATE') || this.auth.hasPermission('ACCUEIL.UPDATE')) {
      this.motifs.getAllmotifconsultations().subscribe({next: data => this.motifConsultation = data});
    }
    this.liste.charger();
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

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (!this.auth.hasPermission(this.selection ? 'ACCUEIL.UPDATE' : 'ACCUEIL.CREATE')) return;
    if (!this.selection && !this.patient) { this.erreurFormulaire = 'Choisissez le patient avant de créer le ticket.'; return; }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = 'Renseignez la description, le téléphone et le motif.';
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
        next: () => {
          this.modaleOuverte = false;
          this.snackBar.open(modification ? 'Ticket modifié.' : 'Ticket créé.', 'Fermer', {duration: 3000});
          this.liste.charger();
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
  /** Ticket sans visite patient (ancien circuit) : encaissement direct après confirmation du montant. */
  payerTicket(ticket: Ticket): void {
    if (this.encaissement) return;
    const prix = ticket.motifConsultation?.prix ?? 0;
    this.confirmations.confirmer({titre: `Encaisser le ticket nº ${ticket.id} ?`, bouton: 'Encaisser', icone: 'payments',
      texte: `${prix.toLocaleString('fr-FR')} FCFA · ${ticket.motifConsultation?.nom ?? 'Consultation'}. Le ticket sera marqué comme payé.`})
      .subscribe(ok => {
        if (!ok) return;
        this.encaissement = ticket.id;
        this.ticketService.payerTicket(ticket.id).pipe(finalize(() => this.encaissement = undefined)).subscribe({
          next: () => { this.snackBar.open('Ticket encaissé.', 'Fermer', {duration: 3000}); this.liste.charger(); },
          error: () => this.snackBar.open('Encaissement impossible. Réessayez.', 'Fermer', {duration: 5000}),
        });
      });
  }
  encaissement?: number;
  imprimerRecu(ticket: Ticket): void { void this.router.navigate(['/recu', ticket.id]); }
}
