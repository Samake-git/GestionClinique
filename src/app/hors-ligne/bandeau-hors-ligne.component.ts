import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { HorsLigneService } from './hors-ligne.service';

/** Bandeau toujours visible pendant une coupure, ou tant que des saisies attendent d'être envoyées. */
@Component({
  selector: 'app-bandeau-hors-ligne',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
@if (!hl.enLigne()) {
  <div class="bandeau coupe no-print" role="status" aria-live="polite">
    <mat-icon aria-hidden="true">cloud_off</mat-icon>
    <span><b>Hors connexion.</b> Vous voyez les dernières données consultées. Vaccins, prises de traitement, constantes et transmissions
      sont gardés et partiront seuls au retour du réseau. Les encaissements attendent la connexion.</span>
    @if (hl.enAttente()) { <a routerLink="/synchronisation">{{ hl.enAttente() }} en attente</a> }
  </div>
} @else if (hl.synchronisation()) {
  <div class="bandeau envoi no-print" role="status"><mat-icon aria-hidden="true">sync</mat-icon><span>Envoi des saisies faites hors connexion…</span></div>
} @else if (hl.enAttente() || hl.refusees()) {
  <div class="bandeau attente no-print" role="status">
    <mat-icon aria-hidden="true">{{ hl.refusees() ? 'sync_problem' : 'cloud_upload' }}</mat-icon>
    <span>@if (hl.enAttente()) { {{ hl.enAttente() }} saisie(s) à envoyer. } @if (hl.refusees()) { <b>{{ hl.refusees() }} saisie(s) refusée(s) à vérifier.</b> }</span>
    <a routerLink="/synchronisation">Voir</a>
  </div>
}`,
  styles: [`
    .bandeau { display: flex; align-items: center; gap: .6rem; padding: .55rem 1rem; font-size: .88rem; }
    .bandeau span { flex: 1; }
    .bandeau a { font-weight: 700; color: inherit; white-space: nowrap; }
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
}
