import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { ConfirmationService } from '../shared/confirmation.service';
import { HorsLigneService, utilisateurDuJeton } from './hors-ligne.service';

/** Saisies faites hors connexion : en attente, en cours d'envoi, ou refusées par le serveur (à corriger). */
@Component({
  standalone: true,
  imports: [DatePipe, MatIconModule],
  template: `
<main class="ui-page synchro">
  <header class="ui-heading">
    <div>
      <h1>Saisies hors connexion</h1>
      <p>Ce qui a été saisi pendant une coupure. Chaque saisie part avec son heure réelle et ne peut pas être enregistrée deux fois.</p>
    </div>
    <button class="ui-button primary" type="button" (click)="hl.synchroniser()" [disabled]="!hl.enLigne() || hl.synchronisation() || !hl.enAttente()">
      <mat-icon aria-hidden="true">sync</mat-icon> Envoyer maintenant</button>
  </header>

  <section class="etat ui-panel" [class.coupe]="!hl.enLigne()">
    <mat-icon aria-hidden="true">{{ hl.enLigne() ? 'cloud_done' : 'cloud_off' }}</mat-icon>
    <div><strong>{{ hl.enLigne() ? 'Connexion rétablie' : 'Hors connexion' }}</strong>
      <span>{{ hl.enAttente() }} en attente · {{ hl.refusees() }} refusée(s)@if (hl.derniereSynchro()) { · dernier envoi {{ hl.derniereSynchro() | date:'HH:mm:ss' }} }</span></div>
  </section>

  @if (!hl.saisies().length) {
    <div class="ui-panel vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Tout est envoyé : aucune saisie en attente.</p></div>
  } @else {
    <div class="ui-panel liste">
      @for (s of hl.saisies(); track s.cle) {
        <article [attr.data-etat]="s.etat">
          <mat-icon aria-hidden="true">{{ s.etat === 'REFUSEE' ? 'error' : 'schedule_send' }}</mat-icon>
          <div class="texte">
            <strong>{{ s.libelle }}</strong>
            <span>Saisie le {{ s.saisiLe | date:'dd/MM/yyyy à HH:mm' }}@if (s.tentatives) { · {{ s.tentatives }} tentative(s) }@if (s.utilisateur !== moi) { · autre compte }</span>
            @if (s.erreur) { <em>{{ s.erreur }}</em> }
          </div>
          @if (s.etat === 'REFUSEE') { <button class="ui-button" type="button" (click)="hl.reessayer(s.cle)">Réessayer</button> }
          <button class="ui-button danger" type="button" (click)="abandonner(s.cle, s.libelle)">Abandonner</button>
        </article>
      }
    </div>
  }
</main>`,
  styles: [`
    .etat { display: flex; align-items: center; gap: .8rem; margin-bottom: 1rem; border-color: #b6e3c8; background: #ecfaf2; }
    .etat.coupe { border-color: #fcd34d; background: #fffbeb; }
    .etat div { display: grid; }
    .etat span { color: var(--muted); }
    .liste { padding: 0; }
    article { display: flex; align-items: center; gap: .7rem; padding: .75rem 1rem; border-bottom: 1px solid var(--line); }
    article[data-etat="REFUSEE"] { background: #fff5f5; }
    article[data-etat="REFUSEE"] mat-icon { color: #b42318; }
    .texte { flex: 1; display: grid; }
    .texte span { color: var(--muted); font-size: .85rem; }
    .texte em { color: #b42318; font-style: normal; font-size: .88rem; }
    .vide { text-align: center; color: var(--muted); }
    .vide mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; color: #16a34a; }
  `],
})
export class SynchronisationComponent {
  readonly hl = inject(HorsLigneService);
  private readonly confirmations = inject(ConfirmationService);
  readonly moi = utilisateurDuJeton();

  async abandonner(cle: string, libelle: string): Promise<void> {
    const ok = await firstValueFrom(this.confirmations.confirmer({titre: 'Abandonner cette saisie ?',
      texte: `${libelle} ne sera jamais envoyée. Il faudra la ressaisir si besoin.`, bouton: 'Abandonner', danger: true}));
    if (ok) await this.hl.supprimer(cle);
  }
}
