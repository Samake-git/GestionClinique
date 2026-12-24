import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MODES_REGLEMENT, RecuCaisse, titreLigne } from '../service/caisse-centrale.service';
import { enLettres } from '../shared/en-lettres';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';
import { PosteRecu } from './poste-recu';

/** Le papier remis au patient, en feuille A5 ou en ticket 80 mm. Sert au reçu seul et à l'impression de tous les reçus d'un patient. */
@Component({
  selector: 'app-feuille-recu',
  standalone: true,
  imports: [DatePipe, EnteteDocumentComponent],
  template: `
<article class="feuille" [class.ticket]="poste.format() === 'TICKET'">
  <app-entete-document [ticket]="poste.format() === 'TICKET'" />

  <div class="titre">
    <h1>Reçu de paiement</h1>
    <div class="numero"><span>Reçu nº</span><strong>{{ recu().numero }}</strong></div>
  </div>
  @if (recu().annuleLe) { <p class="annule">REÇU ANNULÉ le {{ recu().annuleLe | date:'dd/MM/yyyy HH:mm' }} : {{ recu().motifAnnulation }}</p> }

  <dl class="infos">
    <div><dt>Date</dt><dd>{{ recu().emisLe | date:'dd/MM/yyyy à HH:mm' }}</dd></div>
    <div><dt>Patient</dt><dd><strong>{{ recu().patient.nom }}</strong></dd></div>
    <div><dt>Nº de dossier</dt><dd>{{ recu().patient.numeroDossier ?? '—' }}</dd></div>
    @if (recu().patient.telephone) { <div><dt>Téléphone</dt><dd>{{ recu().patient.telephone }}</dd></div> }
    <div><dt>Payé par</dt><dd>{{ recu().modeLibelle || mode(recu().mode) }}@if (recu().referenceExterne) { · réf. {{ recu().referenceExterne }} }</dd></div>
  </dl>

  <!-- Seulement ce que le patient avait à payer ce jour-là : ce qui était déjà réglé est sur ses reçus précédents. -->
  <table class="lignes">
    <thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">P.U.</th><th class="n">Montant</th></tr></thead>
    @for (l of recu().lignes; track $index) {
      <tbody class="groupe">
        <tr class="entete-ligne"><td colspan="4"><span class="service">{{ l.service }}</span>{{ titre(l) }}</td></tr>
        @for (d of l.details; track $index) {
          <tr class="element"><td>{{ d.libelle }}</td><td class="n">{{ d.quantite ?? '' }}</td>
            <td class="n">{{ d.prixUnitaire !== null ? nombre(d.prixUnitaire) : '' }}</td><td class="n">{{ nombre(d.montant) }}</td></tr>
        }
        @if (l.assurance) { <tr class="calcul"><td colspan="3">Pris en charge par l’assurance</td><td class="n">− {{ nombre(l.assurance) }}</td></tr> }
        @if (l.avance) { <tr class="calcul"><td colspan="3">Avance sur les séances à venir</td><td class="n">{{ nombre(l.avance) }}</td></tr> }
        @if (!l.details.length || l.resteApres || (l.assurance && recu().lignes.length > 1)) {
          <tr class="paye"><td colspan="3">Payé
            @if (l.resteApres) { <small class="reste">Reste à payer : {{ fcfa(l.resteApres) }}</small> }</td>
            <td class="n">{{ fcfa(l.montant) }}</td></tr>
        }
      </tbody>
    }
    <tfoot><tr class="total"><th colspan="3">Total payé</th><td class="n">{{ fcfa(recu().total) }}</td></tr></tfoot>
  </table>
  <p class="lettres">Arrêté le présent reçu à la somme de <strong>{{ lettres(recu().total) }} francs CFA</strong>.</p>
  @if (reste()) { <p class="reste-global">Reste à payer après ce reçu : <strong>{{ fcfa(reste()) }}</strong></p> }
  @else { <p class="solde">Soldé : rien n’est plus dû pour ces prestations.</p> }

  <footer class="pied">
    <div class="mentions">
      <p>Caissier : <strong>{{ recu().caissier || '—' }}</strong></p>
      <p>Conservez ce reçu : il vous sera demandé au laboratoire, à la pharmacie ou en cas de réclamation.</p>
      @if (poste.structure()?.piedDePage) { <p>{{ poste.structure()?.piedDePage }}</p> }
    </div>
    <div class="signature">
      @if (poste.cachet(); as cachet) { <img [src]="cachet" alt="Cachet de la structure"> }
      <span>Cachet et signature</span>
    </div>
  </footer>
  <p class="merci">Merci de votre confiance. Prompt rétablissement !</p>
</article>
`,
  styles: [`
    :host { display: block; }
    .feuille { max-width: 42rem; margin: 0 auto; padding: 1.8rem 2rem; border-radius: 6px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f;
      color: #1d2b29; font-size: .92rem; line-height: 1.4; }
    .titre { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; margin: 1rem 0 .8rem; }
    h1 { margin: 0; font-size: 1.3rem; text-transform: uppercase; letter-spacing: .06em; color: #0f3d36; }
    .numero { display: grid; justify-items: end; padding: .3rem .6rem; border: 1px solid #0f766e; border-radius: 6px; }
    .numero span { font-size: .65rem; text-transform: uppercase; color: #4d625e; letter-spacing: .08em; }
    .numero strong { font-family: ui-monospace, monospace; font-size: 1rem; }
    .annule { margin: 0 0 .8rem; padding: .5rem .7rem; border: 2px solid #b3261e; border-radius: 8px; color: #b3261e; font-weight: 700; text-align: center; }
    .infos { display: grid; grid-template-columns: 1fr 1fr; gap: .25rem 1.2rem; margin: 0 0 1rem; padding: .7rem .8rem; background: #f4f8f7; border-radius: 8px; }
    .infos div { display: grid; gap: 0; }
    .infos dt { color: #5d6f6b; font-size: .72rem; text-transform: uppercase; letter-spacing: .05em; }
    .infos dd { margin: 0; }
    .lignes { width: 100%; border-collapse: collapse; margin-bottom: .6rem; }
    .lignes thead th { text-align: left; font-size: .72rem; text-transform: uppercase; letter-spacing: .05em; color: #fff; background: #0f766e; padding: .4rem .5rem; }
    .lignes td { padding: .5rem; border-bottom: 1px solid #dde7e5; vertical-align: top; }
    .lignes .entete-ligne td { padding-bottom: .2rem; border-bottom: 0; font-weight: 600; }
    .lignes .element td { padding: .12rem .5rem .12rem 1rem; border-bottom: 1px dotted #dde7e5; font-size: .85rem; }
    .lignes .element td.n { padding-right: .5rem; }
    .lignes .calcul td { padding: .1rem .5rem .1rem 1rem; border-bottom: 0; font-size: .78rem; color: #4d625e; }
    .lignes .paye td { font-weight: 700; }
    .lignes .paye td:first-child { font-weight: 500; font-size: .8rem; color: #4d625e; }
    .service { display: block; font-size: .7rem; text-transform: uppercase; letter-spacing: .05em; color: #0f766e; font-weight: 700; }
    .reste { display: block; color: #8a5a00; font-size: .78rem; }
    .n { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
    tfoot th { text-align: left; padding: .45rem .5rem; font-weight: 600; }
    tfoot td { padding: .45rem .5rem; }
    .lignes tfoot td { border-bottom: 0; }
    tfoot .total th, tfoot .total td { font-size: 1.15rem; font-weight: 800; color: #0f3d36; border-top: 2px solid #0f3d36; }
    .lettres { margin: .4rem 0; font-size: .85rem; }
    .reste-global { margin: .2rem 0; color: #8a5a00; }
    .solde { margin: .2rem 0; color: #0f766e; font-weight: 600; font-size: .85rem; }
    .pied { display: grid; grid-template-columns: 1fr 11rem; gap: 1rem; align-items: end; margin-top: 1rem; }
    .mentions p { margin: 0 0 .2rem; color: #4d625e; font-size: .78rem; }
    .signature { position: relative; height: 5.2rem; border: 1px dashed #9fb3ae; border-radius: 8px; display: grid; place-items: start center; padding-top: .2rem; }
    .signature img { position: absolute; inset: 1.2rem .3rem .2rem; margin: auto; max-height: 3.7rem; max-width: 90%; opacity: .9; }
    .signature span { font-size: .7rem; color: #7c8e8a; }
    .merci { margin: 1rem 0 0; text-align: center; font-style: italic; color: #4d625e; font-size: .8rem; }

    /* Ticket de caisse 80 mm : une colonne, texte serré, noir pur pour les imprimantes thermiques. */
    .feuille.ticket { max-width: 80mm; padding: 4mm; font-size: 11.5px; color: #000; box-shadow: 0 6px 24px #0f2b2a1f; }
    .ticket .mentions p, .ticket .merci { color: #000; font-size: 10.5px; }
    .ticket .titre { flex-direction: column; align-items: center; gap: .2rem; margin: .5rem 0; }
    .ticket h1 { font-size: 13px; color: #000; }
    .ticket .numero { justify-items: center; border-color: #000; }
    .ticket .infos { grid-template-columns: 1fr; background: none; padding: 0; border-bottom: 1px dashed #000; padding-bottom: .4rem; }
    .ticket .infos div { grid-template-columns: 6.5em 1fr; gap: .3rem; }
    .ticket .infos dt { font-size: 10px; color: #000; }
    .ticket .lignes thead th { background: none; color: #000; border-bottom: 1px solid #000; padding: .2rem 0; }
    .ticket .lignes td { padding: .25rem 0; border-bottom: 1px dotted #000; }
    .ticket .lignes .element td, .ticket .lignes .calcul td { padding: .08rem 0 .08rem .4rem; font-size: 10.5px; color: #000; }
    .ticket .lignes .paye td:first-child { font-size: 10.5px; color: #000; }
    .ticket .service { color: #000; }
    .ticket tfoot th, .ticket tfoot td { padding: .2rem 0; }
    .ticket tfoot .total th, .ticket tfoot .total td { font-size: 14px; color: #000; border-top: 1px solid #000; }
    .ticket .pied { grid-template-columns: 1fr; }
    .ticket .signature { height: 5rem; border-color: #000; }
    .ticket .reste, .ticket .reste-global, .ticket .solde { color: #000; }
    .ticket .lettres, .ticket .reste-global, .ticket .solde { font-size: 10.5px; }

    @media print {
      .feuille { box-shadow: none; max-width: none; padding: 0; border-radius: 0; }
      .feuille.ticket { width: 72mm; max-width: 72mm; padding: 0; box-shadow: none; }
      .groupe, .pied { break-inside: avoid; }
      .infos, .lignes thead th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `],
})
export class FeuilleRecuComponent {
  readonly poste = inject(PosteRecu);
  readonly recu = input.required<RecuCaisse>();
  readonly reste = computed(() => this.recu().lignes.reduce((s, l) => s + (l.resteApres ?? 0), 0));
  readonly titre = titreLigne;

  mode(m: string): string { return MODES_REGLEMENT.find(x => x.cle === m)?.libelle ?? m; }
  nombre(n: number): string { return (n ?? 0).toLocaleString('fr-FR'); }
  fcfa(n: number): string { return `${this.nombre(n)} FCFA`; }
  lettres(n: number): string { return enLettres(n); }
}
