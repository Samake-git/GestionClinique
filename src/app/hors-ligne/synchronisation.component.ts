import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { ConfirmationService } from '../shared/confirmation.service';
import { Brouillon, BrouillonsService } from './brouillons.service';
import { HorsLigneService, utilisateurDuJeton } from './hors-ligne.service';
import { contenuDe, SaisieEnAttente } from './regles-hors-ligne';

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
            <strong>{{ s.libelle }}@if (s.resume) { · {{ s.resume }} }</strong>
            @if (contenu(s); as c) { <p class="contenu">{{ c }}</p> }
            <span>Saisie le {{ s.saisiLe | date:'dd/MM/yyyy à HH:mm' }}@if (s.tentatives) { · {{ s.tentatives }} tentative(s) }@if (s.utilisateur !== moi) { · autre compte }</span>
            @if (hl.attend(s); as parent) { <span>Partira juste après : {{ parent.libelle }}@if (parent.etat === 'REFUSEE') { (refusée, à régler d’abord) }</span> }
            @if (s.erreur) { <em>{{ s.erreur }}</em> }
          </div>
          @if (s.etat === 'REFUSEE') { <button class="ui-button" type="button" (click)="hl.reessayer(s.cle)">Réessayer</button> }
          <button class="ui-button danger" type="button" (click)="abandonner(s)">Abandonner</button>
        </article>
      }
    </div>
  }

  @if (brouillons.perdus().length) {
    <section class="ui-panel liste textes" aria-labelledby="titre-textes">
      <header><h2 id="titre-textes">Textes tapés mais non enregistrés</h2>
        <p class="muted">Le poste s’est éteint, la page a été fermée ou la session a expiré avant l’enregistrement. Ouvrez l’écran et remplissez de nouveau la fiche :
          votre texte vous sera proposé sous le champ, ou copiez-le ici. Il est gardé trois jours sur ce poste.</p></header>
      @for (b of brouillons.perdus(); track b.cle) {
        <article>
          <mat-icon aria-hidden="true">edit_note</mat-icon>
          <div class="texte">
            <strong>{{ b.titre }}@if (b.champ) { · {{ b.champ }} }</strong>
            <p class="contenu">{{ b.texte }}</p>
            <span>Tapé le {{ b.le | date:'dd/MM/yyyy à HH:mm' }}</span>
          </div>
          <a class="ui-button" [href]="b.adresse" (click)="$event.preventDefault(); ouvrir(b)">Ouvrir l’écran</a>
          <button class="ui-button" type="button" (click)="copier(b)">{{ copie() === b.cle ? 'Copié' : 'Copier' }}</button>
          <button class="ui-button danger" type="button" (click)="brouillons.effacer(b.cle)">Effacer</button>
        </article>
      }
    </section>
  }
</main>`,
  styles: [`
    .etat { display: flex; align-items: center; gap: .8rem; margin-bottom: 1rem; border-color: #b6e3c8; background: #ecfaf2; }
    .etat.coupe { border-color: #fcd34d; background: #fffbeb; }
    .etat div { display: grid; }
    .etat span { color: var(--muted); }
    .liste { padding: 0; }
    .textes { margin-top: 1rem; }
    .textes header { padding: 1rem 1rem .4rem; border-bottom: 1px solid var(--line); }
    .textes h2 { margin: 0 0 .2rem; font-size: 1.1rem; }
    article { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem; padding: .75rem 1rem; border-bottom: 1px solid var(--line); }
    article[data-etat="REFUSEE"] { background: #fff5f5; }
    article[data-etat="REFUSEE"] mat-icon { color: #b42318; }
    .texte { flex: 1 1 16rem; min-width: 0; display: grid; }
    .contenu { margin: .1rem 0; white-space: pre-line; overflow-wrap: anywhere; }
    .texte span { color: var(--muted); font-size: .85rem; }
    .texte em { color: #b42318; font-style: normal; font-size: .88rem; }
    .vide { text-align: center; color: var(--muted); }
    .vide mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; color: #16a34a; }
  `],
})
export class SynchronisationComponent {
  readonly hl = inject(HorsLigneService);
  private readonly confirmations = inject(ConfirmationService);
  readonly brouillons = inject(BrouillonsService);
  private readonly router = inject(Router);
  readonly moi = utilisateurDuJeton();
  readonly copie = signal('');

  contenu(s: SaisieEnAttente): string { return contenuDe(s).join(' · '); }

  ouvrir(b: Brouillon): void { void this.router.navigateByUrl(b.adresse); }

  async copier(b: Brouillon): Promise<void> {
    try { await navigator.clipboard.writeText(b.texte); this.copie.set(b.cle); } catch { /* Presse-papiers refusé : le texte reste sélectionnable à l'écran. */ }
  }

  async abandonner(s: SaisieEnAttente): Promise<void> {
    const suites = this.hl.suites(s);
    const ok = await firstValueFrom(this.confirmations.confirmer({titre: 'Abandonner cette saisie ?',
      texte: `« ${s.libelle} »${s.resume ? ' de ' + s.resume : ''} ne sera jamais envoyée.${suites.length ? ` Ce qui en dépend sera perdu aussi : ${suites.map(x => x.libelle.toLowerCase()).join(', ')}.` : ''} Il faudra ressaisir si besoin.`,
      bouton: 'Abandonner', danger: true}));
    if (ok) await this.hl.supprimer(s.cle);
  }
}
