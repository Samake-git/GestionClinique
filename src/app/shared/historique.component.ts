import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { jetonWeb } from '../service/session-web';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ModaleComponent } from './modale.component';

export interface LigneJournal {
  id: number; quand: string; auteur: string | null; role: string | null; objet: string; objetId: number; action: string; detail: string | null;
}

export const ACTIONS_JOURNAL: Record<string, {libelle: string; icone: string}> = {
  CREATION: {libelle: 'Création', icone: 'add_circle'},
  MODIFICATION: {libelle: 'Modification', icone: 'edit'},
  ETAT: {libelle: 'Changement d’état', icone: 'sync_alt'},
  CONSULTATION: {libelle: 'Consultation', icone: 'stethoscope'},
  TICKET: {libelle: 'Ticket', icone: 'confirmation_number'},
  SUPPRESSION: {libelle: 'Suppression', icone: 'delete'},
  MOT_DE_PASSE: {libelle: 'Mot de passe', icone: 'key'},
  MOT_DE_PASSE_OUBLIE: {libelle: 'Mot de passe oublié', icone: 'help'},
};

export const ROLES_JOURNAL: Record<string, string> = {
  ADMIN: 'Direction', MEDECIN: 'Médecin', RECEPTIONNISTE: 'Accueil', CAISSIER: 'Caisse', LABORANTIN: 'Laboratoire',
  INFIRMIER: 'Soins', PHARMACIEN: 'Pharmacie', COMPTABLE: 'Comptabilité', SAGE_FEMME: 'Maternité', KINESITHERAPEUTE: 'Rééducation', PATIENT: 'Patient',
};

/** Historique « qui a fait quoi, et quand » d'une fiche (patient ou ticket), dans la fenêtre commune. */
@Component({
  selector: 'app-historique',
  standalone: true,
  imports: [ModaleComponent, MatIconModule, DatePipe],
  template: `
    <app-modale [ouverte]="objetId() != null" [titre]="titre()" sousTitre="Qui a fait quoi, et quand. Rien ne peut y être effacé."
                icone="history" largeur="40rem" (fermee)="fermee.emit()">
      @if (chargement()) { <p role="status">Chargement…</p> }
      @else if (erreur()) { <p class="erreur" role="alert">{{ erreur() }}</p> }
      @else if (!lignes().length) { <p>Aucune action enregistrée pour le moment.</p> }
      @else {
        <ol class="fil">
          @for (l of lignes(); track l.id) {
            <li>
              <mat-icon aria-hidden="true">{{ action(l.action).icone }}</mat-icon>
              <div>
                <p class="tete"><b>{{ action(l.action).libelle }}</b> · {{ l.quand | date:'dd/MM/yyyy à HH:mm' }}</p>
                <p class="qui">par {{ l.auteur || 'Système' }}@if (l.role) { <span class="role">{{ role(l.role) }}</span> }</p>
                @if (l.detail) { <p class="detail">{{ l.detail }}</p> }
              </div>
            </li>
          }
        </ol>
      }
      <ng-container actions><button type="button" class="ui-button" (click)="fermee.emit()">Fermer</button></ng-container>
    </app-modale>
  `,
  styles: [`
    .fil { list-style: none; margin: 0; padding: 0; display: grid; gap: .2rem; }
    .fil li { display: grid; grid-template-columns: 2rem 1fr; gap: .6rem; padding: .65rem 0; border-bottom: 1px solid var(--line, #e3ebe8); }
    .fil li:last-child { border-bottom: 0; }
    .fil mat-icon { color: var(--accent, #0f766e); margin-top: .1rem; }
    p { margin: 0; }
    .tete { font-size: .95rem; }
    .qui { color: var(--muted, #5d6f6b); font-size: .88rem; display: flex; gap: .4rem; align-items: center; flex-wrap: wrap; }
    .role { padding: 0 .45rem; border-radius: 999px; background: var(--accent-soft, #e2f4ef); color: var(--ink, #10302c); font-size: .78rem; font-weight: 600; }
    .detail { margin-top: .25rem; font-size: .9rem; white-space: pre-line; overflow-wrap: anywhere; }
    .erreur { color: #9b1c2e; }
  `],
})
export class HistoriqueComponent {
  private readonly http = inject(HttpClient);
  readonly objet = input.required<'PATIENT' | 'TICKET'>();
  readonly objetId = input<number | null>(null);
  readonly titre = input('Historique');
  readonly fermee = output<void>();
  readonly lignes = signal<LigneJournal[]>([]);
  readonly chargement = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      const id = this.objetId();
      if (id == null) return;
      this.chargement.set(true);
      this.erreur.set('');
      this.http.get<LigneJournal[]>(`/api/journal/${this.objet()}/${id}`, {headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({
        next: lignes => { this.lignes.set(lignes); this.chargement.set(false); },
        error: () => { this.erreur.set('Historique indisponible.'); this.chargement.set(false); },
      });
    });
  }

  action(code: string) { return ACTIONS_JOURNAL[code] ?? {libelle: code, icone: 'radio_button_checked'}; }
  role(code: string) { return ROLES_JOURNAL[code] ?? code; }
}
