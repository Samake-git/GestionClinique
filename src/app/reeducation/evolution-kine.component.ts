import { DecimalPipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Evolution, LigneCif, LigneMesure } from '../service/reeducation.service';

/**
 * Progrès du patient d'un bilan à l'autre : chiffres clés (Barthel, douleur, objectifs), tableau des mesures comparées
 * (avec la tendance selon le sens de chaque échelle) et profil CIF en « haltères » (départ → actuel, de 0 à 4).
 */
@Component({
  selector: 'app-evolution-kine',
  standalone: true,
  imports: [DecimalPipe, MatIconModule],
  template: `
    @let e = evolution;
    <div class="chiffres">
      @if (!masquerVides || e.barthelActuel !== null) {
      <article>
        <span>Autonomie (Barthel)</span>
        @if (e.barthelActuel !== null) {
          <strong>{{ e.barthelActuel }}<small>/100</small></strong>
          @if (e.barthelInitial !== null && e.barthelInitial !== e.barthelActuel) {
            <em [class.mieux]="e.barthelActuel > e.barthelInitial" [class.moins]="e.barthelActuel < e.barthelInitial">
              {{ e.barthelActuel > e.barthelInitial ? '+' : '' }}{{ e.barthelActuel - e.barthelInitial }} depuis le départ ({{ e.barthelInitial }})</em>
          } @else { <em>{{ lectureBarthel(e.barthelActuel) }}</em> }
        } @else { <strong class="vide">—</strong><em>Indice non coté</em> }
      </article>
      }
      @if (!masquerVides || e.douleurActuelle !== null) {
      <article>
        <span>Douleur</span>
        @if (e.douleurActuelle !== null) {
          <strong>{{ e.douleurActuelle }}<small>/10</small></strong>
          @if (e.douleurInitiale !== null && e.douleurInitiale !== e.douleurActuelle) {
            <em [class.mieux]="e.douleurActuelle < e.douleurInitiale" [class.moins]="e.douleurActuelle > e.douleurInitiale">
              {{ e.douleurActuelle < e.douleurInitiale ? '−' : '+' }}{{ abs(e.douleurActuelle - e.douleurInitiale) }} point(s) (départ {{ e.douleurInitiale }})</em>
          } @else { <em>Mesurée au bilan</em> }
        } @else { <strong class="vide">—</strong><em>Non mesurée</em> }
      </article>
      }
      @if (!masquerVides || e.objectifs.total) {
      <article>
        <span>Objectifs</span>
        @if (e.objectifs.total) {
          <strong>{{ e.objectifs.atteints }}<small>/{{ e.objectifs.total }} atteints</small></strong>
          <em>@if (e.objectifs.scoreT !== null) { Score GAS T = {{ e.objectifs.scoreT }} · } {{ e.objectifs.total - e.objectifs.evalues }} en cours</em>
        } @else { <strong class="vide">—</strong><em>Aucun objectif fixé</em> }
      </article>
      }
      <article>
        <span>Mesures</span>
        <strong>{{ e.progres }}<small> en progrès</small></strong>
        <em [class.moins]="e.reculs > 0">{{ e.reculs ? e.reculs + ' en recul' : 'Aucun recul' }} · {{ e.mesures.length }} suivie(s)</em>
      </article>
    </div>

    @if (e.mesures.length) {
      <table class="mesures">
        <thead><tr><th>Mesure</th><th>Départ</th><th>Actuel</th><th>Évolution</th><th class="ecran">Suivi</th></tr></thead>
        <tbody>
          @for (m of e.mesures; track m.code; let i = $index) {
            @if (i === 0 || e.mesures[i - 1].groupe !== m.groupe) { <tr class="groupe"><th colspan="5">{{ m.groupeLibelle }}</th></tr> }
            <tr [attr.data-tendance]="m.tendance">
              <td>{{ m.libelle }}@if (m.lecture) { <small>{{ m.lecture }}</small> }</td>
              <td class="n">{{ m.initiale | number:'1.0-1':'fr' }}{{ u(m.unite) }}</td>
              <td class="n"><b>{{ m.actuelle | number:'1.0-1':'fr' }}{{ u(m.unite) }}</b>
                @if (m.aRisque) { <i class="risque" title="Valeur à risque">!</i> }
                @if (m.pourcentNormale !== null) { <small>{{ m.pourcentNormale }} % de la normale</small> }</td>
              <td class="tendance">
                @switch (m.tendance) {
                  @case ('PROGRES') { <mat-icon aria-hidden="true">trending_up</mat-icon> Progrès ({{ signe(m.ecart) }}) }
                  @case ('RECUL') { <mat-icon aria-hidden="true">trending_down</mat-icon> Recul ({{ signe(m.ecart) }}) }
                  @case ('STABLE') { <mat-icon aria-hidden="true">trending_flat</mat-icon> Stable }
                  @default { <span class="un">Une seule mesure</span> }
                }
              </td>
              <td class="ecran">@if (m.points.length > 1) {
                <svg viewBox="0 0 90 26" class="mini" aria-hidden="true"><polyline [attr.points]="trace(m)" /></svg> }</td>
            </tr>
          }
        </tbody>
      </table>
    }

    @if (e.cif.length) {
      <section class="cif">
        <h4>Profil de fonctionnement (CIF)</h4>
        <p class="legende"><span class="o"></span> au départ <span class="p"></span> actuellement · 0 aucun problème → 4 problème total</p>
        <ul>
          @for (c of e.cif; track c.code) {
            <li [attr.data-tendance]="c.tendance">
              <span class="code">{{ c.code }}</span>
              <span class="lib">{{ c.libelle }}@if (c.facilitateur !== null) { <small>{{ c.facilitateur ? 'facilitateur' : 'obstacle' }}</small> }</span>
              <svg viewBox="0 0 120 16" class="haltere" role="img" [attr.aria-label]="c.libelle + ' : ' + c.initial + ' au départ, ' + c.actuel + ' actuellement'">
                @for (q of [0, 1, 2, 3, 4]; track q) { <line [attr.x1]="x(q)" [attr.x2]="x(q)" y1="3" y2="13" class="g" /> }
                @if (c.initial !== c.actuel) { <line [attr.x1]="x(c.initial)" [attr.x2]="x(c.actuel)" y1="8" y2="8" class="lien" /> }
                <circle [attr.cx]="x(c.initial)" cy="8" r="4.5" class="depart" />
                <circle [attr.cx]="x(c.actuel)" cy="8" r="4.5" class="actuel" [attr.data-q]="c.actuel" />
              </svg>
            </li>
          }
        </ul>
      </section>
    }

    @if (!e.mesures.length && !e.cif.length) {
      <p class="rien">Les progrès apparaîtront ici dès le bilan initial, puis se compareront à chaque nouveau bilan.</p>
    }
  `,
  styles: `
    :host { display: grid; gap: 1rem; }
    .chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: .6rem; }
    .chiffres article { display: grid; gap: .15rem; padding: .8rem 1rem; border-radius: 14px; background: linear-gradient(160deg, #e9f6f8, #f7fbfb); }
    .chiffres span { color: #4c7480; font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
    .chiffres strong { font: 800 1.7rem/1.15 var(--title-font); color: #0e4f60; font-variant-numeric: tabular-nums; }
    .chiffres strong small { font-size: .85rem; font-weight: 600; color: #4c7480; }
    .chiffres strong.vide { color: #9fb3b8; }
    .chiffres em { color: var(--muted); font-style: normal; font-size: .8rem; }
    em.mieux { color: #15803d; font-weight: 700; }
    em.moins { color: #b45309; font-weight: 700; }
    .mesures { width: 100%; border-collapse: collapse; font-size: .88rem; }
    .mesures th { padding: .4rem .5rem; color: var(--muted); font-size: .72rem; text-transform: uppercase; letter-spacing: .03em; text-align: left; }
    .mesures tr.groupe th { padding-top: .8rem; color: #0e7490; border-bottom: 1px solid #cfe7ec; }
    .mesures td { padding: .45rem .5rem; border-top: 1px solid var(--line); vertical-align: middle; }
    .mesures td small { display: block; color: var(--muted); font-size: .74rem; }
    .n { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .risque { display: inline-grid; place-items: center; width: 1rem; height: 1rem; margin-left: .25rem; border-radius: 50%; background: #ea580c; color: #fff; font-family: inherit; font-style: normal; font-weight: 800; font-size: .7rem; line-height: 1; }
    .tendance { white-space: nowrap; font-weight: 700; font-size: .82rem; }
    .tendance mat-icon { vertical-align: middle; font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    tr[data-tendance=PROGRES] .tendance { color: #15803d; }
    tr[data-tendance=RECUL] .tendance { color: #c2410c; }
    tr[data-tendance=STABLE] .tendance { color: #64748b; }
    .un { color: var(--muted); font-weight: 400; }
    .mini { width: 90px; height: 26px; }
    .mini polyline { fill: none; stroke: #0e7490; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .cif h4 { margin: 0 0 .2rem; font: 700 1rem/1.3 var(--title-font); }
    .legende { margin: 0 0 .5rem; color: var(--muted); font-size: .78rem; }
    .legende span { display: inline-block; width: .7rem; height: .7rem; margin: 0 .2rem 0 .5rem; border-radius: 50%; vertical-align: -1px; }
    .legende .o { border: 2px solid #94a3b8; background: #fff; }
    .legende .p { background: #0e7490; }
    .cif ul { display: grid; gap: .25rem; margin: 0; padding: 0; list-style: none; }
    .cif li { display: grid; grid-template-columns: 3rem minmax(0, 1fr) 13rem; gap: .6rem; align-items: center; padding: .3rem .5rem; border-radius: 8px; }
    .cif li:nth-child(odd) { background: #f7fafa; }
    .cif .code { font: 700 .78rem/1 ui-monospace, monospace; color: #0e7490; }
    .cif .lib { font-size: .85rem; }
    .cif .lib small { margin-left: .35rem; color: var(--muted); }
    .haltere { width: 13rem; height: 18px; }
    .haltere .g { stroke: #dfe7e8; stroke-width: 1; }
    .haltere .lien { stroke: #94a3b8; stroke-width: 2.5; }
    li[data-tendance=PROGRES] .lien { stroke: #22c55e; }
    li[data-tendance=RECUL] .lien { stroke: #f97316; }
    .haltere .depart { fill: #fff; stroke: #94a3b8; stroke-width: 2; }
    .haltere .actuel { fill: #0e7490; }
    .haltere .actuel[data-q="0"] { fill: #16a34a; } .haltere .actuel[data-q="1"] { fill: #65a30d; } .haltere .actuel[data-q="2"] { fill: #ca8a04; }
    .haltere .actuel[data-q="3"] { fill: #ea580c; } .haltere .actuel[data-q="4"] { fill: #b91c1c; }
    .rien { margin: 0; color: var(--muted); }
    @media print { .ecran { display: none; } .chiffres article { border: 1px solid #cfe7ec; } }
  `,
})
export class EvolutionKineComponent {
  @Input({required: true}) evolution!: Evolution;
  /** Sur le compte rendu, les chiffres non mesurés ne sont pas affichés. */
  @Input() masquerVides = false;

  abs(v: number): number { return Math.abs(v); }
  x(q: number): number { return 8 + q * 26; }

  /** Unité collée pour « /100 » et « ° », séparée sinon (« 18,5 s »). */
  u(unite: string): string { return !unite ? '' : unite.startsWith('/') || unite === '°' ? unite : ' ' + unite; }

  signe(v: number): string {
    const arrondi = Math.round(v * 10) / 10;
    return (arrondi > 0 ? '+' : arrondi < 0 ? '−' : '') + String(Math.abs(arrondi)).replace('.', ',');
  }

  lectureBarthel(score: number): string {
    return score >= 100 ? 'Indépendant' : score >= 91 ? 'Dépendance légère' : score >= 61 ? 'Dépendance modérée'
      : score >= 21 ? 'Dépendance sévère' : 'Dépendance totale';
  }

  /** Petite courbe des valeurs successives, normalisée sur la hauteur. */
  trace(m: LigneMesure): string {
    const v = m.points.map(p => p.valeur);
    const min = Math.min(...v), max = Math.max(...v), etendue = max - min || 1;
    return v.map((y, i) => `${(4 + i * 82 / (v.length - 1)).toFixed(1)},${(22 - (y - min) / etendue * 18).toFixed(1)}`).join(' ');
  }

  cif(c: LigneCif): LigneCif { return c; }
}
