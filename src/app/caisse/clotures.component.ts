import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { CaisseCentraleService, ResumeSessions, SessionCaisse } from '../service/caisse-centrale.service';
import { CalendrierComponent } from '../shared/calendrier.component';
import { isoAujourdhui } from '../shared/calendrier.component';

/** Toutes les clôtures de caisse : écarts, clôtures à viser, procès-verbaux. Le caissier ne voit que les siennes. */
@Component({
  standalone: true,
  imports: [DatePipe, MatIconModule, RouterLink, CalendrierComponent],
  template: `
<main class="ui-page clotures">
  <header class="ui-heading">
    <div>
      <h1>Clôtures de caisse</h1>
      <p>{{ auth.isUserAdmin() ? 'Contrôlez chaque fin de caisse : billetage, écarts, explications, et visez les procès-verbaux.' : 'Vos fins de caisse et leurs procès-verbaux.' }}</p>
    </div>
    <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">point_of_sale</mat-icon> Retour à la caisse</a>
  </header>

  <div class="filtres ui-panel">
    <div class="ui-field">Du <app-calendrier mode="champ" [jour]="du" (jourChange)="du = $event; charger()" [max]="au" libelle="Début de la période" /></div>
    <div class="ui-field">Au <app-calendrier mode="champ" [jour]="au" (jourChange)="au = $event; charger()" [min]="du" [max]="aujourdhui" libelle="Fin de la période" /></div>
    <div class="raccourcis">
      <button type="button" class="puce" (click)="periode(0)">Aujourd’hui</button>
      <button type="button" class="puce" (click)="periode(7)">7 jours</button>
      <button type="button" class="puce" (click)="periode(30)">30 jours</button>
    </div>
  </div>

  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }

  @if (r(); as r) {
    <section class="kpi">
      <div class="ui-panel"><span>Sessions</span><strong>{{ r.sessions }}</strong><small>{{ r.ouvertes }} encore ouverte(s)</small></div>
      <div class="ui-panel" [class.alerte-kpi]="r.aViser > 0"><span>À viser</span><strong>{{ r.aViser }}</strong><small>clôture(s) en attente de la direction</small></div>
      <div class="ui-panel"><span>Encaissé</span><strong>{{ fcfa(r.encaisse) }}</strong><small>sur la période</small></div>
      <div class="ui-panel" [class.alerte-kpi]="r.sessionsAvecEcart > 0"><span>Écart espèces cumulé</span><strong>{{ signe(r.ecartEspeces) }}</strong>
        <small>{{ r.sessionsAvecEcart }} clôture(s) avec écart</small></div>
    </section>

    @if (!r.liste.length) {
      <div class="ui-panel vide"><mat-icon aria-hidden="true">lock_clock</mat-icon><p>Aucune session de caisse sur cette période.</p></div>
    } @else {
      <div class="ui-panel tableau data-table-scroll">
        <table>
          <thead><tr><th>Session</th><th>Caissier</th><th>Ouverture</th><th>Clôture</th><th>Encaissé</th><th>Écart</th><th>État</th><th></th></tr></thead>
          <tbody>
            @for (s of r.liste; track s.id) {
              <tr [class.ecart]="s.statut !== 'OUVERTE' && (s.ecartEspeces !== 0 || s.ecartElectronique !== 0)">
                <td>nº {{ s.numero ?? s.id }}</td>
                <td>{{ s.caissier }}</td>
                <td>{{ s.ouverteLe | date:'dd/MM HH:mm' }}</td>
                <td>{{ s.clotureLe ? (s.clotureLe | date:'dd/MM HH:mm') : '—' }}</td>
                <td class="nombre">{{ fcfa(total(s)) }}</td>
                <td class="nombre ecart-cell">{{ s.statut === 'OUVERTE' ? '—' : signe(s.ecartEspeces + s.ecartElectronique) }}</td>
                <td><span class="etat" [attr.data-statut]="s.statut">{{ libelle(s) }}</span></td>
                <td><a class="ui-button" [routerLink]="['/caisse/clotures', s.id]"><mat-icon aria-hidden="true">description</mat-icon> Procès-verbal</a></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  } @else if (!erreur()) { <p class="muted">Chargement…</p> }
</main>`,
  styles: [`
    .filtres { display: flex; flex-wrap: wrap; gap: .8rem 1rem; align-items: end; margin-bottom: 1rem; }
    .filtres .ui-field { width: 12rem; }
    .raccourcis { display: flex; gap: .35rem; }
    .puce { border: 1px solid var(--line); background: #fff; border-radius: 100px; padding: .4rem .8rem; cursor: pointer; font: inherit; font-size: .85rem; }
    .puce:hover { background: var(--accent-soft); }
    .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: .7rem; margin-bottom: 1rem; }
    @media (max-width: 860px) { .kpi { grid-template-columns: 1fr 1fr; } }
    .kpi div { display: grid; gap: .15rem; }
    .kpi span { color: var(--muted); font-size: .85rem; }
    .kpi strong { font: 700 1.5rem var(--title-font); }
    .kpi small { color: var(--muted); }
    .kpi .alerte-kpi { border-color: #fed7aa; background: #fff7ed; }
    .tableau { padding: 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: .65rem .8rem; border-bottom: 1px solid var(--line); text-align: left; }
    thead th { font-size: .78rem; text-transform: uppercase; color: var(--muted); background: var(--surface-muted); }
    .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    tr.ecart .ecart-cell { color: #b42318; font-weight: 700; }
    .etat { padding: .25rem .6rem; border-radius: 100px; font-size: .8rem; font-weight: 700; background: #e8f0ff; color: #1d4ed8; white-space: nowrap; }
    .etat[data-statut="CLOTUREE"] { background: #fff0d5; color: #754800; }
    .etat[data-statut="VISEE"] { background: #e7f7ee; color: #14532d; }
    .vide { text-align: center; color: var(--muted); }
    .vide mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; color: var(--accent); }
  `],
})
export class CloturesComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  readonly r = signal<ResumeSessions | null>(null);
  readonly erreur = signal('');
  readonly aujourdhui = isoAujourdhui();
  du = this.decaler(-7);
  au = this.aujourdhui;

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.caisse.sessions(this.du, this.au).subscribe({
      next: r => { this.r.set(r); this.erreur.set(''); },
      error: e => this.erreur.set(e.error?.detail ?? 'Impossible de charger les clôtures.'),
    });
  }

  periode(jours: number): void { this.du = this.decaler(-jours); this.au = this.aujourdhui; this.charger(); }
  private decaler(n: number): string { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

  total(s: SessionCaisse): number { return s.encaisse.especes + s.encaisse.directs + s.encaisse.mobile + s.encaisse.carte + s.encaisse.virement; }
  libelle(s: SessionCaisse): string {
    if (s.statut === 'OUVERTE') return 'Ouverte';
    if (s.statut === 'VISEE') return 'Visée';
    return 'À viser';
  }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  signe(n: number): string { return n === 0 ? '0 FCFA' : `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')} FCFA`; }
}
