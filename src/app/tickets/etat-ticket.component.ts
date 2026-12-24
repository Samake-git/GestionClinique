import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { Ticket } from '../interfaces/ticket.model';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
import { AuthService } from '../service/auth.service';
import { TicketService } from '../service/ticket.service';

/** Codes stockés côté serveur (voir EtatTicket) : « En cours » = pris en charge, « Traiter » = traité. */
export const ETATS_TICKET = {attente: 'En Attente', pris: 'En cours', consultation: 'En consultation', traite: 'Traiter'} as const;

export function etatTicket(t: Ticket): 'attente' | 'pris' | 'consultation' | 'traite' {
  const e = (t.etat ?? '').trim();
  if (e === ETATS_TICKET.traite) return 'traite';
  if (e === ETATS_TICKET.consultation) return 'consultation';
  if (e === ETATS_TICKET.pris) return 'pris';
  return 'attente';
}

/**
 * État du ticket et actions du médecin, sans ambiguïté : Prendre en charge → Démarrer la consultation → Terminer.
 * Un ticket pris par un autre médecin affiche son nom et ne propose aucune action.
 */
@Component({
  selector: 'app-etat-ticket',
  standalone: true,
  imports: [DatePipe, MatIconModule],
  template: `
    @let t = ticket();
    @let e = etat();
    <div class="etat-ticket">
      <span class="ui-tag pastille" [attr.data-etat]="e">
        <mat-icon aria-hidden="true">{{ icones[e] }}</mat-icon>{{ t.etatLibelle || libelles[e] }}</span>
      @if (t.priseEnCharge; as p) {
        <span class="qui">{{ t.prisParMoi ? 'Par vous' : 'Dr ' + p.medecin }}{{ p.le ? ' · ' + (p.le | date:'HH:mm') : '' }}</span>
      }
      @if (actions() && auth.hasPermission('CONSULTATIONS.CREATE')) {
        <div class="actions">
          @switch (e) {
            @case ('attente') {
              @if (!sansReseau()) {
                <button class="ui-button primary" type="button" [disabled]="envoi()" (click)="prendre()">
                  <mat-icon aria-hidden="true">pan_tool</mat-icon>Prendre en charge</button>
              } @else if (t.patientAccueil && !t.consulte) {
                <button class="ui-button primary" type="button" (click)="consulter()" title="Sans connexion : prévenez vos collègues que vous prenez ce patient">
                  <mat-icon aria-hidden="true">stethoscope</mat-icon>Démarrer la consultation</button>
              }
            }
            @case ('pris') {
              @if (titulaire()) {
                @if (t.patientAccueil) {
                  <button class="ui-button primary" type="button" [disabled]="envoi()" (click)="consulter()">
                    <mat-icon aria-hidden="true">stethoscope</mat-icon>Démarrer la consultation</button>
                }
                <button class="ui-button" type="button" [disabled]="envoi()" (click)="rendre()" title="Remettre le ticket dans la file d’attente">
                  <mat-icon aria-hidden="true">undo</mat-icon>Rendre</button>
              }
            }
            @case ('consultation') {
              @if (titulaire() && !sansReseau()) {
                <button class="ui-button" type="button" [disabled]="envoi()" (click)="consulter()">
                  <mat-icon aria-hidden="true">edit_note</mat-icon>Ouvrir la consultation</button>
                <button class="ui-button primary" type="button" [disabled]="envoi()" (click)="terminer()">
                  <mat-icon aria-hidden="true">task_alt</mat-icon>Terminer</button>
              }
            }
          }
        </div>
      }
    </div>`,
  styles: [`
    .etat-ticket { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .5rem; }
    .pastille { display: inline-flex; align-items: center; gap: .25rem; font-weight: 700; white-space: nowrap; }
    .pastille mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .pastille[data-etat="attente"] { background: #fff1dc; color: #8f540c; }
    .pastille[data-etat="pris"] { background: #e3eef7; color: #2d5e86; }
    .pastille[data-etat="consultation"] { background: #efe7fb; color: #5b3a96; }
    .pastille[data-etat="traite"] { background: #e2f5ec; color: #126652; }
    .qui { font-size: .8rem; color: var(--muted); white-space: nowrap; }
    .actions { display: flex; flex-wrap: wrap; gap: .35rem; width: 100%; }
    .actions .ui-button { min-height: 34px; padding: .3rem .7rem; font-size: .85rem; }
    .actions mat-icon { width: 18px; height: 18px; font-size: 18px; }
  `],
})
export class EtatTicketComponent {
  readonly ticket = input.required<Ticket>();
  /** Afficher les boutons du médecin (sinon l'état seul). */
  readonly actions = input(true);
  readonly change = output<Ticket>();

  protected readonly auth = inject(AuthService);
  private readonly api = inject(TicketService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly envoi = signal(false);

  protected readonly libelles = {attente: 'En attente', pris: 'Pris en charge', consultation: 'En consultation', traite: 'Traité'};
  protected readonly icones = {attente: 'schedule', pris: 'person_pin', consultation: 'medical_services', traite: 'task_alt'};

  private readonly hl = inject(HorsLigneService);
  /** Sans réseau, on ne peut pas réserver le patient auprès des collègues : le médecin passe droit à la consultation. */
  protected sansReseau(): boolean { return !this.hl.enLigne() || estProvisoire(this.ticket().id); }

  protected etat() { return etatTicket(this.ticket()); }
  /** Le médecin du ticket, ou la direction (qui peut débloquer un ticket oublié). */
  protected titulaire(): boolean { return !!this.ticket().prisParMoi || this.auth.isUserAdmin(); }

  prendre(): void {
    this.executer(this.api.prendreEnCharge(this.ticket().id), 'Ticket pris en charge : il est à vous.', true);
  }

  rendre(): void {
    if (!confirm(`Remettre le ticket nº ${this.ticket().numero ?? this.ticket().id} dans la file d’attente ?`)) return;
    this.executer(this.api.liberer(this.ticket().id), 'Ticket remis dans la file d’attente.');
  }

  terminer(): void {
    if (!confirm(`Terminer le ticket nº ${this.ticket().numero ?? this.ticket().id} ? Il passera à « Traité ».`)) return;
    this.executer(this.api.traiter(this.ticket().id), 'Ticket traité.');
  }

  consulter(): void { void this.router.navigate(['/consultation'], {queryParams: {ticket: this.ticket().id}}); }

  private executer(requete: Observable<Ticket>, succes: string, ouvrir = false): void {
    if (this.envoi()) return;
    this.envoi.set(true);
    requete.subscribe({
      next: t => {
        this.envoi.set(false);
        this.snackBar.open(succes, 'Fermer', {duration: 3000});
        this.change.emit(t);
        if (ouvrir && t.patientAccueil) {
          this.snackBar.open(succes, 'Démarrer la consultation', {duration: 6000}).onAction().subscribe(() => this.consulter());
        }
      },
      error: (e: unknown) => {
        this.envoi.set(false);
        const msg = e instanceof HttpErrorResponse && typeof e.error?.message === 'string' && e.error.message
          ? e.error.message : e instanceof HttpErrorResponse && typeof e.error?.detail === 'string' ? e.error.detail
          : 'Action impossible. Rechargez la liste et réessayez.';
        this.snackBar.open(msg, 'Fermer', {duration: 6000});
        this.change.emit(this.ticket());
      },
    });
  }
}
