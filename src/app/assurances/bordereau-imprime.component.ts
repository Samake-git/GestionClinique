import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, OnDestroy } from '@angular/core';
import { DetailBordereau, libellesQualites, libellesTypes, LigneBordereau, SourcePriseEnCharge } from '../service/assurance.service';
import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { enLettres } from '../shared/en-lettres';
import { PapierService } from '../shared/papier.service';

const NATURES: Record<SourcePriseEnCharge, {nom: string; document: string}> = {
  FACTURE: {nom: 'Consultations, actes et analyses', document: 'Facture'},
  ORDONNANCE: {nom: 'Médicaments et pharmacie', document: 'Ordonnance'},
  SEJOUR: {nom: 'Hospitalisations', document: 'Séjour'},
};

/** Bordereau de facturation remis à l'organisme payeur : A4 paysage, visible seulement sur le papier. */
@Component({
  selector: 'app-bordereau-imprime',
  standalone: true,
  imports: [DatePipe, DecimalPipe, EnteteDocumentComponent, PiedDocumentComponent],
  host: {class: 'papier-seul'},
  template: `
@let b = detail().resume;
@let o = detail().destinataire;
@let s = papier.structure();
<app-entete-document titre="Bordereau de facturation" [numero]="'Nº ' + b.numero" [precision]="'Tiers payant · ' + (b.envoyeLe ? 'envoyé le ' + jour(b.envoyeLe) : 'établi le ' + jour(b.creeLe))" />
@if (b.statut === 'EN_PREPARATION') { <p class="projet">PROJET : bordereau en préparation, pas encore envoyé à l’organisme.</p> }

<section class="parties">
  <div><h2>Adressé à</h2><strong>{{ b.organisme }}</strong>
    @if (o) { <span>{{ types[o.type] }}</span> }
    @if (detail().adresseOrganisme) { <span>{{ detail().adresseOrganisme }}</span> }
    @if (o?.telephone || o?.email) { <span>{{ o?.telephone ? 'Tél. ' + o?.telephone : '' }}{{ o?.telephone && o?.email ? ' · ' : '' }}{{ o?.email }}</span> }</div>
  <div><h2>Références</h2>
    <dl><dt>Période des soins</dt><dd>du {{ jour(b.debut) }} au {{ jour(b.fin) }}</dd>
      <dt>Convention</dt><dd>{{ conventions() || '—' }}</dd>
      <dt>Nombre de dossiers</dt><dd>{{ detail().lignes.length }}</dd>
      <dt>Nombre de patients</dt><dd>{{ patients() }}</dd></dl></div>
  <div><h2>Règlement</h2>
    <dl><dt>Délai convenu</dt><dd>{{ o ? o.delaiPaiementJours + ' jours' : '—' }}</dd>
      <dt>À payer avant le</dt><dd>{{ b.echeance ? jour(b.echeance) : 'fixé à l’envoi' }}</dd>
      <dt>Compte à créditer</dt><dd>{{ s?.compteBancaire || '………………………………' }}</dd>
      <dt>Référence à rappeler</dt><dd>{{ b.numero }}</dd></dl></div>
</section>

<h2>Récapitulatif par nature de soins</h2>
<table class="recap">
  <thead><tr><th>Nature</th><th class="n">Dossiers</th><th class="n">Montant total</th><th class="n">Part du patient</th><th class="n">Part de l’organisme</th></tr></thead>
  <tbody>
    @for (r of recap(); track r.nom) {
      <tr><td>{{ r.nom }}</td><td class="n">{{ r.nombre }}</td><td class="n">{{ r.total | number:'1.0-0':'fr' }}</td><td class="n">{{ r.total - r.organisme | number:'1.0-0':'fr' }}</td><td class="n">{{ r.organisme | number:'1.0-0':'fr' }}</td></tr>
    }
    <tr class="total"><td>Total</td><td class="n">{{ detail().lignes.length }}</td><td class="n">{{ total() | number:'1.0-0':'fr' }}</td><td class="n">{{ total() - b.montant | number:'1.0-0':'fr' }}</td><td class="n">{{ b.montant | number:'1.0-0':'fr' }}</td></tr>
  </tbody>
</table>

<h2>Détail des dossiers <small>montants en FCFA</small></h2>
<table class="detail">
  <thead><tr><th class="n">Nº</th><th>Date</th><th>Patient</th><th>Nº d’assuré</th><th>Qualité</th><th>Nº de bon</th><th>Pièce</th><th class="n">Total</th><th class="n">Taux</th>
    <th class="n">Part patient</th><th class="n">Part organisme</th>@if (b.rejete) { <th class="n">Rejeté</th> }</tr></thead>
  <tbody>
    @for (l of detail().lignes; track l.id; let i = $index) {
      <tr><td class="n">{{ i + 1 }}</td><td class="serre">{{ l.date | date:'dd/MM/yyyy' }}</td><td>{{ l.patient }}</td><td>{{ l.numeroAssure }}</td>
        <td>{{ l.qualite ? qualites[l.qualite] : '—' }}@if (l.assurePrincipal) { <small>assuré : {{ l.assurePrincipal }}</small> }</td>
        <td>{{ l.numeroBon || '—' }}</td><td>{{ natures[l.source].document }} nº {{ l.sourceNumero ?? l.sourceId }}</td>
        <td class="n">{{ l.montantDocument | number:'1.0-0':'fr' }}</td><td class="n">{{ l.taux }} %</td>
        <td class="n">{{ l.montantDocument - l.montantAssureur | number:'1.0-0':'fr' }}</td><td class="n"><b>{{ l.montantAssureur | number:'1.0-0':'fr' }}</b></td>
        @if (b.rejete) { <td class="n">{{ l.montantRejete ? (l.montantRejete | number:'1.0-0':'fr') : '' }}@if (l.motifRejet) { <small>{{ l.motifRejet }}</small> }</td> }</tr>
    }
    <tr class="total"><td colspan="7">Total</td><td class="n">{{ total() | number:'1.0-0':'fr' }}</td><td></td><td class="n">{{ total() - b.montant | number:'1.0-0':'fr' }}</td>
      <td class="n">{{ b.montant | number:'1.0-0':'fr' }}</td>@if (b.rejete) { <td class="n">{{ b.rejete | number:'1.0-0':'fr' }}</td> }</tr>
  </tbody>
</table>

<section class="fin">
  <p class="arrete">Arrêté le présent bordereau à la somme de <b>{{ lettres(b.montant) }} francs CFA ({{ b.montant | number:'1.0-0':'fr' }} FCFA)</b> à la charge de {{ b.organisme }}.
    @if (b.rejete || b.recu) { <br>@if (b.rejete) { Rejeté : <b>{{ b.rejete | number:'1.0-0':'fr' }} FCFA</b>. } @if (b.recu) { Déjà reçu : <b>{{ b.recu | number:'1.0-0':'fr' }} FCFA</b>. } Reste dû : <b>{{ b.reste | number:'1.0-0':'fr' }} FCFA</b>. }</p>
  <p>Nous certifions que les soins ci-dessus ont été donnés aux personnes citées et que la part des patients a été calculée selon la convention.</p>
  <p class="pieces">Pièces jointes : &nbsp;☐ Bons ou feuilles de soins ……&nbsp; ☐ Factures ……&nbsp; ☐ Ordonnances ……&nbsp; ☐ Résultats d’analyses ……&nbsp; ☐ Comptes rendus d’hospitalisation ……</p>
  <app-pied-document [signataires]="[{role: 'Pour la structure de santé, date, nom, signature et cachet', cachet: true}, {role: 'Reçu par l’organisme, date, nom, signature et cachet'}]" />
</section>`,
  styles: [`
    :host { color: #1d2b29; font-size: 9.5pt; line-height: 1.35; }
    h2 { margin: .8rem 0 .3rem; font-size: 10pt; text-transform: uppercase; letter-spacing: .03em; color: #0f3d36; }
    h2 small { display: inline; text-transform: none; letter-spacing: 0; font-weight: 400; }
    small { display: block; font-size: 7.5pt; color: #4d625e; }
    .projet { margin: 0 0 .6rem; padding: .3rem .6rem; border: 1.5px dashed #b45309; color: #7a4a00; font-weight: 700; text-align: center; }
    .parties { display: grid; grid-template-columns: 1fr 1fr 1.15fr; gap: .8rem; }
    .parties > div { padding: .5rem .7rem; border: 1px solid #9fb3ae; border-radius: 6px; }
    .parties h2 { margin: 0 0 .2rem; font-size: 8pt; color: #0f766e; }
    .parties strong, .parties span { display: block; }
    .parties strong { font-size: 11pt; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: .1rem .7rem; margin: 0; }
    dt { color: #4d625e; } dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: .25rem .4rem; border: 1px solid #b9c9c5; text-align: left; vertical-align: top; }
    thead th { background: #e3efec; font-size: 8pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap !important; }
    .serre { white-space: nowrap !important; }
    .detail { font-size: 8.8pt; }
    .total td { font-weight: 800; border-top: 2px solid #0f3d36; background: #f2f7f6; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .fin { break-inside: avoid; }
    .fin p { margin: .5rem 0; }
    .arrete { font-size: 10.5pt; }
  `],
})
export class BordereauImprimeComponent implements OnDestroy {
  private readonly page = inject(DOCUMENT).createElement('style');
  readonly papier = inject(PapierService);
  readonly detail = input.required<DetailBordereau>();
  readonly types = libellesTypes;
  readonly qualites = libellesQualites;
  readonly natures = NATURES;
  readonly lettres = enLettres;
  readonly total = computed(() => somme(this.detail().lignes, l => l.montantDocument));
  readonly patients = computed(() => new Set(this.detail().lignes.map(l => `${l.patient}|${l.numeroAssure}`)).size);
  readonly conventions = computed(() => [...new Set(this.detail().lignes.map(l => l.convention).filter(Boolean))].join(', '));
  readonly recap = computed(() => (Object.keys(NATURES) as SourcePriseEnCharge[]).map(source => {
    const lignes = this.detail().lignes.filter(l => l.source === source);
    return {nom: NATURES[source].nom, nombre: lignes.length, total: somme(lignes, l => l.montantDocument), organisme: somme(lignes, l => l.montantAssureur)};
  }).filter(r => r.nombre));

  constructor() {
    this.page.textContent = '@page { size: A4 landscape; margin: 10mm 10mm 12mm; }';
    inject(DOCUMENT).head.appendChild(this.page);
  }
  ngOnDestroy(): void { this.page.remove(); }

  jour(iso: string): string { return iso.slice(0, 10).split('-').reverse().join('/'); }
}

function somme(lignes: LigneBordereau[], valeur: (l: LigneBordereau) => number): number { return lignes.reduce((t, l) => t + valeur(l), 0); }
