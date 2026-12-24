import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { BrouillonsService } from './brouillons.service';
import { HorlogeService } from './horloge.service';
import { HorsLigneService } from './hors-ligne.service';

/** Bandeau toujours visible pendant une coupure, ou tant que des saisies attendent d'être envoyées. */
@Component({
  selector: 'app-bandeau-hors-ligne',
  standalone: true,
  imports: [DatePipe, MatIconModule, RouterLink],
  template: `
@if (!hl.enLigne()) {
  <div class="bandeau coupe no-print" role="status" aria-live="polite">
    <mat-icon aria-hidden="true">cloud_off</mat-icon>
    <span><b>Hors connexion : continuez à travailler.</b> Ce que vous faites est gardé sur ce poste et partira seul au retour du réseau.
      Vos collègues ne le voient pas encore.</span>
    @if (hl.enAttente()) { <a routerLink="/synchronisation">{{ hl.enAttente() }} en attente</a> }
  </div>
} @else if (hl.copieDu(); as du) {
  <div class="bandeau attente no-print" role="status"><mat-icon aria-hidden="true">hourglass_bottom</mat-icon>
    <span>Connexion très lente : vous voyez les données de {{ du | date:'HH:mm' }}.</span></div>
} @else if (hl.synchronisation()) {
  <div class="bandeau envoi no-print" role="status"><mat-icon aria-hidden="true">sync</mat-icon><span>Envoi des saisies faites hors connexion…</span></div>
} @else if (hl.enAttente() || hl.refusees()) {
  <div class="bandeau attente no-print" role="status">
    <mat-icon aria-hidden="true">{{ hl.refusees() ? 'sync_problem' : 'cloud_upload' }}</mat-icon>
    <span>@if (hl.enAttente()) { {{ hl.enAttente() }} saisie(s) à envoyer. } @if (hl.refusees()) { <b>{{ hl.refusees() }} saisie(s) refusée(s) à vérifier.</b> }</span>
    <a routerLink="/synchronisation">Voir</a>
  </div>
}
@if (brouillons.perdus().length; as n) {
  <div class="bandeau attente no-print" role="status">
    <mat-icon aria-hidden="true">edit_note</mat-icon>
    <span>{{ n > 1 ? n + ' textes que vous aviez tapés n’ont pas été enregistrés.' : 'Un texte que vous aviez tapé n’a pas été enregistré.' }}</span>
    <a routerLink="/synchronisation">Retrouver</a>
  </div>
}
@if (horloge.fausse(); as h) {
  <div class="bandeau attente no-print" role="status">
    <mat-icon aria-hidden="true">schedule</mat-icon>
    <span><b>L’heure de cet appareil est fausse :</b> il affiche {{ h.affichee }}, il est {{ h.vraie }}. Réglez sa date, son heure et son fuseau
      (Bamako, GMT). Sinon les reçus et les fiches imprimés ici porteront une mauvaise heure.</span>
    <button type="button" (click)="horloge.masquer()">Masquer</button>
  </div>
}`,
  styles: [`
    .bandeau { display: flex; align-items: center; gap: .6rem; margin-bottom: .9rem; padding: .55rem 1rem; border-radius: 12px; font-size: .88rem; }
    .bandeau span { flex: 1; }
    .bandeau a, .bandeau button { font-weight: 700; color: inherit; white-space: nowrap; }
    .bandeau button { min-height: 2rem; padding: 0 .4rem; border: 0; background: none; font-size: inherit; font-family: inherit; text-decoration: underline; cursor: pointer; }
    .coupe { background: #3b2f0b; color: #fff6dc; }
    .coupe mat-icon { color: #fbbf24; }
    .envoi { background: #e8f0ff; color: #1e3a8a; }
    .envoi mat-icon { animation: tourne 1.2s linear infinite; }
    .attente { background: #fff7ed; color: #7c2d12; }
    @keyframes tourne { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .envoi mat-icon { animation: none; } }
  `],
})
export class BandeauHorsLigneComponent {
  readonly hl = inject(HorsLigneService);
  readonly horloge = inject(HorlogeService);
  readonly brouillons = inject(BrouillonsService);
}
