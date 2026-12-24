import { DatePipe } from '@angular/common';
import { booleanAttribute, Component, computed, inject, input } from '@angular/core';
import { AuthService } from '../service/auth.service';
import { coordonnees, PapierService, typeUtile } from './papier.service';

/**
 * En-tête commun à tous les papiers : logo, identité et mentions légales de la structure à gauche, titre et numéro du document à droite.
 * « impression » : invisible à l'écran, il n'apparaît que sur le papier.
 */
@Component({
  selector: 'app-entete-document',
  standalone: true,
  host: {'[class.papier-seul]': 'impression()', '[class.ticket]': 'ticket()'},
  template: `
<header>
  @if (papier.logo(); as logo) { <img [src]="logo" alt="Logo de la structure"> }
  <div class="structure">
    <strong>{{ papier.structure()?.nom }}</strong>
    @if (service() || type(); as s) { <span>{{ s }}</span> }
    @for (l of lignes(); track $index) { <small>{{ l }}</small> }
  </div>
  @if (titre()) {
    <div class="titre">
      <h1>{{ titre() }}</h1>
      @if (numero()) { <b>{{ numero() }}</b> }
      @if (precision()) { <small>{{ precision() }}</small> }
    </div>
  }
</header>`,
  styles: [`
    :host { display: block; }
    header { display: flex; align-items: center; gap: 1rem; margin-bottom: .9rem; padding-bottom: .7rem; border-bottom: 3px double var(--doc-couleur, #0f766e); color: #1d2b29; }
    img { flex: none; width: 4.2rem; height: 4.2rem; object-fit: contain; }
    .structure { display: grid; gap: .05rem; flex: 1 1 0; min-width: 0; }
    .structure strong { font-size: 1.2rem; line-height: 1.2; color: var(--doc-fonce, #0f3d36); }
    .structure span { font-size: .85rem; font-weight: 600; color: var(--doc-couleur, #0f766e); }
    small { font-size: .78rem; line-height: 1.35; color: #4d625e; }
    .titre { flex: none; display: grid; gap: .1rem; justify-items: end; max-width: 48%; text-align: right; }
    h1 { margin: 0; font-size: 1.2rem; line-height: 1.2; text-transform: uppercase; letter-spacing: .03em; color: var(--doc-fonce, #0f3d36); }
    .titre b { font-variant-numeric: tabular-nums; }
    @media screen and (max-width: 620px) { header { flex-wrap: wrap; } .titre { max-width: none; flex-basis: 100%; justify-items: start; text-align: left; } }
    :host(.ticket) header { flex-direction: column; gap: .3rem; margin-bottom: .4rem; border-bottom: 1px dashed #000; text-align: center; color: #000; }
    :host(.ticket) img { width: 2.6rem; height: 2.6rem; }
    :host(.ticket) .structure { justify-items: center; }
    :host(.ticket) .structure strong { font-size: 14px; color: #000; }
    :host(.ticket) :is(small, .structure span) { font-size: 10.5px; color: #000; }
    @media print { h1 { break-after: auto; } }
  `],
})
export class EnteteDocumentComponent {
  readonly papier = inject(PapierService);
  readonly titre = input('');
  readonly numero = input<string | null | undefined>('');
  readonly precision = input<string | null | undefined>('');
  /** Service émetteur, à la place du type de structure (« Laboratoire d'analyses médicales »…). */
  readonly service = input('');
  readonly impression = input(false, {transform: booleanAttribute});
  readonly ticket = input(false, {transform: booleanAttribute});
  readonly lignes = computed(() => coordonnees(this.papier.structure()));
  readonly type = computed(() => typeUtile(this.papier.structure()));
  constructor() { void this.papier.charger(); }
}

export interface Signataire { role: string; nom?: string | null; cachet?: boolean; }

/** Bas de page commun : signatures (avec le cachet), mention de la structure, date d'impression et auteur. */
@Component({
  selector: 'app-pied-document',
  standalone: true,
  imports: [DatePipe],
  host: {'[class.papier-seul]': 'impression()'},
  template: `
@if (signataires().length) {
  <div class="signatures">
    @for (s of signataires(); track $index) {
      <div><span>{{ s.role }}</span><strong>{{ nom(s) }}</strong>
        @if (s.cachet && papier.cachet()) { <img [src]="papier.cachet()" alt="Cachet de la structure"> }</div>
    }
  </div>
}
<footer>
  @if (papier.structure()?.piedDePage) { <p>{{ papier.structure()?.piedDePage }}</p> }
  <p>Imprimé le {{ maintenant | date:'dd/MM/yyyy à HH:mm' }}@if (auteur) { par {{ auteur }} }</p>
</footer>`,
  styles: [`
    :host { display: block; }
    .signatures { display: flex; gap: 1rem; justify-content: flex-end; margin-top: 1.1rem; break-inside: avoid; }
    .signatures div { position: relative; flex: 1 1 0; max-width: 20rem; min-height: var(--hauteur-signature, 7rem); padding: .45rem .6rem; border: 1px solid #9fb3ae; border-radius: 6px; }
    .signatures span { display: block; font-size: .74rem; color: #4d625e; }
    .signatures strong { font-size: .85rem; }
    .signatures img { position: absolute; right: .4rem; bottom: .3rem; max-width: 60% !important; max-height: 3.6rem; object-fit: contain; opacity: .9; }
    footer { margin-top: .9rem; padding-top: .35rem; border-top: 1px solid #c9d6d3; color: #4d625e; font-size: .74rem; text-align: center; }
    p { margin: 0; white-space: pre-line; }
  `],
})
export class PiedDocumentComponent {
  readonly papier = inject(PapierService);
  readonly signataires = input<Signataire[]>([]);
  readonly impression = input(false, {transform: booleanAttribute});
  readonly maintenant = new Date();
  readonly auteur: string;
  /** Le signataire officiel n'est écrit que là où la direction signe : ailleurs, chacun met son nom à la main. */
  nom(s: Signataire): string { return s.nom || (/direction|structure/i.test(s.role) ? this.papier.structure()?.responsable ?? '' : ''); }
  constructor() {
    void this.papier.charger();
    const moi = inject(AuthService).identite();
    this.auteur = [moi?.prenom, moi?.nom].filter(Boolean).join(' ');
  }
}
