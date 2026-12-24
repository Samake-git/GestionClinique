import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NumeroPipe } from '../hors-ligne/numero.pipe';
import { CaisseCentraleService, MODES_REGLEMENT, RecuCaisse, RecusPatient, resumeRecu } from '../service/caisse-centrale.service';
import { enLettres } from '../shared/en-lettres';
import { messageErreur } from '../shared/message-erreur';
import { FeuilleRecuComponent } from './feuille-recu.component';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';
import { PosteRecu } from './poste-recu';

type Periode = 'tout' | 'jour' | 'mois' | 'annee';

/** Tous les reçus d'un patient : un relevé qui tient sur une feuille, ou chaque reçu l'un après l'autre. Ce qu'on voit est ce qui s'imprime. */
@Component({
  standalone: true,
  imports: [DatePipe, MatIconModule, RouterLink, FeuilleRecuComponent, NumeroPipe, EnteteDocumentComponent],
  providers: [PosteRecu],
  host: {class: 'report-page'},
  template: `
<div class="barre no-print">
  <a class="ui-button" routerLink="/caisse" [queryParams]="{onglet: 'patients'}"><mat-icon aria-hidden="true">arrow_back</mat-icon> Autre patient</a>
  <div class="choix" role="radiogroup" aria-label="Que voulez-vous imprimer ?">
    <button type="button" role="radio" [attr.aria-checked]="releve()" [class.actif]="releve()" (click)="releve.set(true)"><mat-icon aria-hidden="true">list_alt</mat-icon>Tout sur une feuille</button>
    <button type="button" role="radio" [attr.aria-checked]="!releve()" [class.actif]="!releve()" (click)="releve.set(false)"><mat-icon aria-hidden="true">receipt</mat-icon>Chaque reçu</button>
  </div>
  <div class="choix" role="radiogroup" aria-label="Papier">
    <button type="button" role="radio" [attr.aria-checked]="poste.format() === 'A5'" [class.actif]="poste.format() === 'A5'" (click)="poste.choisir('A5')">
      <mat-icon aria-hidden="true">description</mat-icon>Feuille {{ releve() ? 'A4' : 'A5' }}</button>
    <button type="button" role="radio" [attr.aria-checked]="poste.format() === 'TICKET'" [class.actif]="poste.format() === 'TICKET'" (click)="poste.choisir('TICKET')">
      <mat-icon aria-hidden="true">receipt_long</mat-icon>Ticket 80 mm</button>
  </div>
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!aImprimer()"><mat-icon aria-hidden="true">print</mat-icon> {{ libelleImpression() }}</button>
</div>
<div class="periodes no-print" role="group" aria-label="Période">
  @for (p of periodes; track p.cle) {
    <button type="button" class="puce" [class.actif]="periode() === p.cle" [attr.aria-pressed]="periode() === p.cle" (click)="periode.set(p.cle)">{{ p.libelle }}</button>
  }
</div>
@if (erreur()) { <p class="ui-alerte no-print" role="alert">{{ erreur() }}</p> }

@if (tous(); as t) {
  @if (releve()) {
    <article class="releve" [class.ticket]="poste.format() === 'TICKET'">
      <app-entete-document [ticket]="poste.format() === 'TICKET'" />
      <h1>Relevé des paiements</h1>
      <p class="patient"><b>{{ t.patient.nom }}</b>@if (t.patient.numeroDossier) { · Dossier {{ t.patient.numeroDossier }} }@if (t.patient.telephone) { · {{ t.patient.telephone }} }<br>
        {{ phrasePeriode() }} · imprimé le {{ maintenant | date:'dd/MM/yyyy à HH:mm' }}</p>
      @if (nombre()) {
        <table>
          <thead><tr><th scope="col">Date</th><th scope="col" class="numero">Reçu</th><th scope="col">Ce qui a été payé</th><th scope="col" class="n">Montant</th></tr></thead>
          <tbody>
            @for (r of valables(); track r.id) {
              <tr><td class="date">{{ r.emisLe | date:'dd/MM/yyyy HH:mm' }}</td><td class="numero">@if (r.gardee) { {{ r.id | numero }} } @else { <a [routerLink]="['/caisse/recus', r.id]">{{ r.numero }}</a> }</td>
                <td>{{ resume(r) }}<small>{{ r.modeLibelle || mode(r) }}</small></td><td class="n">{{ fcfa(r.total) }}</td></tr>
            }
            @for (a of autres(); track $index) {
              <tr><td class="date">{{ a.le | date:'dd/MM/yyyy HH:mm' }}</td><td class="numero">—</td><td>{{ a.service }} · {{ a.libelle }}<small>{{ a.modeLibelle }}, sans reçu de caisse</small></td><td class="n">{{ fcfa(a.montant) }}</td></tr>
            }
          </tbody>
          <tfoot><tr><th scope="row" colspan="3">Total payé ({{ nombre() }} paiement{{ nombre() > 1 ? 's' : '' }})</th><td class="n">{{ fcfa(total()) }}</td></tr></tfoot>
        </table>
        <p>Arrêté le présent relevé à la somme de <b>{{ lettres(total()) }} francs CFA</b>.</p>
      } @else { <p class="vide">Aucun paiement sur cette période.</p> }
      @if (t.totalDu) { <p class="du">Reste à payer aujourd’hui : <b>{{ fcfa(t.totalDu) }}</b></p> }
      <footer><span>Cachet et signature</span>@if (poste.cachet(); as cachet) { <img [src]="cachet" alt="Cachet de la structure"> }</footer>
    </article>
  } @else {
    <div class="recus">
      @for (r of definitifs(); track r.id) { <app-feuille-recu [recu]="r" /> }
      @empty { <p class="vide">Aucun reçu sur cette période.</p> }
    </div>
    @if (autres().length) { <p class="note no-print">{{ autres().length }} paiement(s) fait(s) sans passer par la caisse centrale n’ont pas de reçu ici : ils sont dans « Tout sur une feuille ».</p> }
  }
  @if (annules()) { <p class="note no-print">{{ annules() }} reçu(s) annulé(s) ne sont ni comptés ni imprimés.</p> }
} @else if (!erreur()) { <div class="ui-squelette" aria-hidden="true"><div style="height: 24rem"></div></div> }
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre, .periodes, .note, .ui-alerte, .ui-squelette { max-width: 52rem; margin: 0 auto 1rem; }
    .barre, .periodes { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
    .barre .primary { margin-left: auto; }
    .choix { display: inline-flex; border: 1px solid var(--control-line); border-radius: 9px; overflow: hidden; }
    .choix button { display: inline-flex; align-items: center; gap: .3rem; min-height: 42px; padding: .4rem .7rem; border: 0; background: #fff; font: inherit; font-weight: 600; color: var(--ink); cursor: pointer; }
    .choix button + button { border-left: 1px solid var(--control-line); }
    .choix button.actif { background: var(--accent-soft); color: #0b5a4f; }
    .puce { min-height: 38px; padding: .35rem .9rem; border: 1px solid var(--line); border-radius: 999px; background: #fff; color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
    .puce.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .note { color: var(--muted); font-size: .88rem; }
    .recus { display: grid; gap: 1.2rem; }
    .vide { text-align: center; padding: 1.5rem; color: var(--muted); }
    .releve { max-width: 52rem; margin: 0 auto 1rem; padding: 1.8rem 2rem; border-radius: 6px; background: #fff; color: #1d2b29; box-shadow: 0 10px 40px #0f2b2a1f; font-size: .92rem; line-height: 1.4; }
    small { display: block; color: #4d625e; font-size: .8rem; }
    h1 { margin: 1rem 0 .6rem; font-size: 1.3rem; text-transform: uppercase; letter-spacing: .06em; color: #0f3d36; }
    .patient { margin: 0 0 1rem; padding: .7rem .8rem; border-radius: 8px; background: #f4f8f7; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    thead th { padding: .4rem .5rem; background: #0f766e; color: #fff; text-align: left; font-size: .72rem; text-transform: uppercase; letter-spacing: .05em; }
    thead .n { text-align: right; }
    td { padding: .5rem; border-bottom: 1px solid #dde7e5; vertical-align: top; overflow-wrap: anywhere; }
    tr { break-inside: avoid; }
    .date, .numero, .n { white-space: nowrap; overflow-wrap: normal; }
    .numero a { color: var(--accent); }
    .n { text-align: right; font-variant-numeric: tabular-nums; }
    tfoot { display: table-row-group; }
    tfoot th, tfoot td { padding: .6rem .5rem; border-top: 2px solid #0f3d36; border-bottom: 0; text-align: left; font-size: 1.1rem; font-weight: 800; color: #0f3d36; }
    tfoot .n { text-align: right; }
    .du { color: #8a5a00; }
    footer { position: relative; display: grid; place-items: start center; width: 13rem; height: 5.6rem; margin: 1rem 0 0 auto; padding-top: .2rem; border: 1px dashed #9fb3ae; border-radius: 8px; font-size: .7rem; color: #7c8e8a; }
    footer img { position: absolute; inset: 1.2rem .3rem .2rem; margin: auto; max-height: 4rem; max-width: 90%; opacity: .9; }

    .releve.ticket { max-width: 80mm; padding: 4mm; font-size: 11px; color: #000; }
    .ticket h1 { margin: .5rem 0; font-size: 13px; text-align: center; color: #000; }
    .ticket .patient { padding: 0 0 .4rem; background: none; border-bottom: 1px dashed #000; border-radius: 0; }
    .ticket small { font-size: 10px; color: #000; }
    .ticket thead { display: none; }
    /* Sur 80 mm : la date et le montant sur une ligne, ce qui a été payé dessous. */
    .ticket tbody tr { display: grid; grid-template-columns: 1fr auto; padding: .3rem 0; border-bottom: 1px dotted #000; }
    .ticket td { padding: 0; border: 0; }
    .ticket .numero { display: none; }
    .ticket tbody td:nth-child(3) { grid-column: 1 / -1; grid-row: 2; }
    .ticket tfoot tr { display: flex; justify-content: space-between; }
    .ticket tfoot th, .ticket tfoot td { padding: .3rem 0; border: 0; font-size: 13px; color: #000; }
    .ticket .du { color: #000; }
    .ticket footer { width: auto; height: 5rem; margin: .6rem 0 0; border-color: #000; color: #000; }
    @media (max-width: 620px) {
      .barre .primary { margin-left: 0; }
      .releve:not(.ticket) { padding: 1rem; }
    }
    /* Au téléphone comme sur le ticket : la date et le montant sur une ligne, ce qui a été payé dessous. */
    @media screen and (max-width: 620px) {
      thead, .numero { display: none; }
      tbody tr { display: grid; grid-template-columns: 1fr auto; gap: .1rem .6rem; padding: .55rem 0; border-bottom: 1px solid #dde7e5; }
      tbody td { padding: 0; border: 0; }
      tbody td:nth-child(3) { grid-column: 1 / -1; grid-row: 2; }
      tfoot tr { display: flex; justify-content: space-between; }
    }

    @media print {
      :host { padding: 0; }
      .no-print { display: none !important; }
      .releve { max-width: none; margin: 0; padding: 0; box-shadow: none; }
      .releve.ticket { width: 72mm; max-width: 72mm; padding: 0; }
      .numero a { color: inherit; text-decoration: none; }
      .patient, thead th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .recus { display: block; }
      .recus app-feuille-recu + app-feuille-recu { break-before: page; }
    }
  `],
})
export class RecusPatientComponent {
  readonly poste = inject(PosteRecu);
  private readonly caisse = inject(CaisseCentraleService);
  readonly tous = signal<RecusPatient | null>(null);
  readonly erreur = signal('');
  readonly releve = signal(true);
  readonly periode = signal<Periode>('tout');
  readonly periodes: {cle: Periode; libelle: string}[] = [{cle: 'tout', libelle: 'Depuis le début'}, {cle: 'jour', libelle: 'Aujourd’hui'}, {cle: 'mois', libelle: 'Ce mois'}, {cle: 'annee', libelle: 'Cette année'}];
  readonly maintenant = new Date();
  readonly resume = resumeRecu;

  readonly valables = computed(() => (this.tous()?.recus ?? []).filter(r => !r.annuleLe && this.dans(r.emisLe)));
  /** Un paiement encore gardé sur ce poste n'a que son reçu provisoire : il s'imprime à part, le jour même. */
  readonly definitifs = computed(() => this.valables().filter(r => !r.gardee));
  readonly autres = computed(() => (this.tous()?.autres ?? []).filter(a => this.dans(a.le)));
  readonly annules = computed(() => (this.tous()?.recus ?? []).filter(r => r.annuleLe).length);
  readonly nombre = computed(() => this.valables().length + this.autres().length);
  readonly total = computed(() => this.valables().reduce((s, r) => s + r.total, 0) + this.autres().reduce((s, a) => s + a.montant, 0));
  readonly aImprimer = computed(() => this.releve() ? this.nombre() : this.definitifs().length);
  readonly libelleImpression = computed(() => this.releve() ? 'Imprimer le relevé'
    : this.definitifs().length > 1 ? `Imprimer les ${this.definitifs().length} reçus` : 'Imprimer le reçu');

  constructor() {
    effect(() => this.poste.papier(this.releve() ? 'A4' : 'A5'));
    this.caisse.recusDuPatient(Number(inject(ActivatedRoute).snapshot.paramMap.get('id'))).subscribe({
      next: t => this.tous.set(t),
      error: e => this.erreur.set(e.status === 0 ? 'Hors connexion : les reçus de ce patient n’ont pas encore été reçus sur ce poste. Réessayez au retour du réseau.'
        : messageErreur(e, 'Les reçus de ce patient ne s’affichent pas. Réessayez.')),
    });
  }

  phrasePeriode(): string {
    const d = this.maintenant;
    return {tout: 'Tous les paiements', jour: `Paiements du ${d.toLocaleDateString('fr-FR')}`, mois: `Paiements de ${d.toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'})}`,
      annee: `Paiements de l’année ${d.getFullYear()}`}[this.periode()];
  }
  mode(r: RecuCaisse): string { return MODES_REGLEMENT.find(m => m.cle === r.mode)?.libelle ?? r.mode; }
  lettres(n: number): string { return enLettres(n); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  imprimer(): void { window.print(); }

  private dans(date: string): boolean {
    const d = new Date(date), m = this.maintenant, p = this.periode();
    return p === 'tout' || (d.getFullYear() === m.getFullYear() && (p === 'annee' || (d.getMonth() === m.getMonth() && (p === 'mois' || d.getDate() === m.getDate()))));
  }
}
