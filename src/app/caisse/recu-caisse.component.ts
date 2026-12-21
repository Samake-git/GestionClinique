import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { CaisseCentraleService, ICONES_SOURCE, MODES_REGLEMENT, RecuCaisse } from '../service/caisse-centrale.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { enLettres } from '../shared/en-lettres';

/** Reçu unique d'un passage à la caisse (format A5), avec le détail par service. */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  host: {class: 'report-page'},
  template: `
<div class="barre-outils no-print">
  <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour à la caisse</a>
  <a class="ui-button" routerLink="/caisse" [queryParams]="{onglet: 'recus'}"><mat-icon aria-hidden="true">receipt</mat-icon> Reçus du jour</a>
  @if (recu && !recu.annuleLe && auth.hasPermission('CAISSE.UPDATE')) {
    <button class="ui-button" type="button" (click)="annuler()"><mat-icon aria-hidden="true">undo</mat-icon> Annuler ce reçu</button>
  }
  <div class="format" role="radiogroup" aria-label="Format d’impression">
    <button type="button" role="radio" [attr.aria-checked]="format === 'A5'" [class.actif]="format === 'A5'" (click)="choisirFormat('A5')">
      <mat-icon aria-hidden="true">description</mat-icon>Feuille A5</button>
    <button type="button" role="radio" [attr.aria-checked]="format === 'TICKET'" [class.actif]="format === 'TICKET'" (click)="choisirFormat('TICKET')">
      <mat-icon aria-hidden="true">receipt_long</mat-icon>Ticket 80 mm</button>
  </div>
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!recu"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le reçu</button>
</div>
@if (nouveau && recu && !recu.annuleLe) {
  <div class="bravo no-print" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>
    <span>Paiement enregistré : <strong>{{ fcfa(recu.total) }}</strong>.@if (recu.monnaie) { Rendez <strong>{{ fcfa(recu.monnaie) }}</strong> au patient. }
      Imprimez le reçu et remettez-le au patient.</span>
    <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">skip_next</mat-icon> Patient suivant</a>
    @if (auth.hasPermission('ACCUEIL.CREATE')) {
      <a class="ui-button" routerLink="/tickets"><mat-icon aria-hidden="true">add</mat-icon> Nouveau ticket</a>
    }
  </div>
}
@if (erreur) { <p class="erreur no-print" role="alert">{{ erreur }}</p> }

@if (recu) {
  <article class="feuille" [class.ticket]="format === 'TICKET'">
    <header class="entete">
      @if (logoUrl) { <img [src]="logoUrl" alt="Logo de la structure" class="logo"> }
      <div class="structure">
        <strong>{{ structure?.nom }}</strong>
        @if (structure?.adresse) { <small>{{ structure?.adresse }}</small> }
        @if (structure?.telephone) { <small>Tél. {{ structure?.telephone }}</small> }
        @if (structure?.agrement) { <small>Agrément {{ structure?.agrement }}</small> }
      </div>
    </header>

    <div class="titre">
      <h1>Reçu de paiement</h1>
      <div class="numero"><span>Reçu nº</span><strong>{{ recu.numero }}</strong></div>
    </div>
    @if (recu.annuleLe) { <p class="annule">REÇU ANNULÉ le {{ recu.annuleLe | date:'dd/MM/yyyy HH:mm' }} : {{ recu.motifAnnulation }}</p> }

    <dl class="infos">
      <div><dt>Date</dt><dd>{{ recu.emisLe | date:'dd/MM/yyyy à HH:mm' }}</dd></div>
      <div><dt>Patient</dt><dd><strong>{{ recu.patient.nom }}</strong></dd></div>
      <div><dt>Nº de dossier</dt><dd>{{ recu.patient.numeroDossier ?? '—' }}</dd></div>
      @if (recu.patient.telephone) { <div><dt>Téléphone</dt><dd>{{ recu.patient.telephone }}</dd></div> }
      <div><dt>Payé par</dt><dd>{{ recu.modeLibelle || mode(recu.mode) }}@if (recu.referenceExterne) { · réf. {{ recu.referenceExterne }} }</dd></div>
    </dl>

    <table class="lignes">
      <thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">P.U.</th><th class="n">Montant</th></tr></thead>
      @for (l of recu.lignes; track $index) {
        <tbody class="groupe">
          <tr class="entete-ligne"><td colspan="4"><span class="service">{{ l.service }}</span>{{ l.libelle }}</td></tr>
          @for (d of l.details; track $index) {
            <tr class="element"><td>{{ d.libelle }}</td><td class="n">{{ d.quantite ?? '' }}</td>
              <td class="n">{{ d.prixUnitaire !== null ? nombre(d.prixUnitaire) : '' }}</td><td class="n">{{ nombre(d.montant) }}</td></tr>
          }
          @if (l.details.length && (l.partAssureur || l.dejaPaye || l.resteApres || l.totalPrestation !== l.montant)) {
            <tr class="calcul"><td colspan="3">Montant de la prestation</td><td class="n">{{ nombre(l.totalPrestation) }}</td></tr>
            @if (l.partAssureur) { <tr class="calcul"><td colspan="3">Pris en charge par l’assurance</td><td class="n">− {{ nombre(l.partAssureur) }}</td></tr> }
            @if (l.dejaPaye) { <tr class="calcul"><td colspan="3">Déjà payé avant ce reçu</td><td class="n">− {{ nombre(l.dejaPaye) }}</td></tr> }
          }
          <tr class="paye"><td colspan="3">{{ l.details.length ? 'Payé sur ce reçu' : '' }}
            @if (l.resteApres) { <small class="reste">Reste à payer : {{ fcfa(l.resteApres) }}</small> }</td>
            <td class="n">{{ fcfa(l.montant) }}</td></tr>
        </tbody>
      }
      <tfoot>
        <tr class="total"><th colspan="3">Total payé</th><td class="n">{{ fcfa(recu.total) }}</td></tr>
        @if (recu.remis) {
          <tr class="petit"><th colspan="3">Somme remise</th><td class="n">{{ fcfa(recu.remis) }}</td></tr>
          <tr class="petit"><th colspan="3">Monnaie rendue</th><td class="n">{{ fcfa(recu.monnaie ?? 0) }}</td></tr>
        }
      </tfoot>
    </table>
    <p class="lettres">Arrêté le présent reçu à la somme de <strong>{{ lettres(recu.total) }} francs CFA</strong>.</p>
    @if (resteTotal(recu)) { <p class="reste-global">Reste à payer après ce reçu : <strong>{{ fcfa(resteTotal(recu)) }}</strong></p> }
    @else { <p class="solde">Soldé : rien n’est plus dû pour ces prestations.</p> }

    <footer class="pied">
      <div class="mentions">
        <p>Caissier : <strong>{{ recu.caissier || '—' }}</strong></p>
        <p>Conservez ce reçu : il vous sera demandé au laboratoire, à la pharmacie ou en cas de réclamation.</p>
        @if (structure?.piedDePage) { <p>{{ structure?.piedDePage }}</p> }
      </div>
      <div class="signature">
        @if (cachetUrl) { <img [src]="cachetUrl" alt="Cachet de la structure"> }
        <span>Cachet et signature</span>
      </div>
    </footer>
    <p class="merci">Merci de votre confiance. Prompt rétablissement !</p>
  </article>
} @else if (!erreur) {
  <div class="ui-squelette feuille" aria-hidden="true"><div style="height: 24rem"></div></div>
}
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre-outils { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; align-items: center; max-width: 42rem; margin: 0 auto 1rem; }
    .format { display: inline-flex; border: 1px solid var(--control-line); border-radius: 9px; overflow: hidden; }
    .format button { display: inline-flex; align-items: center; gap: .3rem; min-height: 42px; padding: .4rem .7rem; border: 0; background: #fff;
      font: inherit; font-weight: 600; color: var(--ink); cursor: pointer; }
    .format button + button { border-left: 1px solid var(--control-line); }
    .format button.actif { background: var(--accent-soft); color: #0b5a4f; }
    .bravo, .erreur { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; max-width: 42rem; margin: 0 auto 1rem; padding: .7rem .9rem; border-radius: 10px; }
    .bravo { background: var(--accent-soft); color: #14564e; border: 1px solid #b5dcd1; }
    .bravo span { flex: 1 1 16rem; }
    .erreur { background: #fff1f3; color: #842637; border: 1px solid #ebbec7; }

    .feuille { max-width: 42rem; margin: 0 auto; padding: 1.8rem 2rem; border-radius: 6px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f;
      color: #1d2b29; font-size: .92rem; line-height: 1.4; }
    .entete { display: flex; align-items: center; gap: 1rem; padding-bottom: .8rem; border-bottom: 3px double #0f766e; }
    .logo { width: 3.6rem; height: 3.6rem; object-fit: contain; }
    .structure { display: grid; gap: .05rem; }
    .structure strong { font-size: 1.25rem; color: #0f3d36; letter-spacing: -.01em; }
    .structure small { color: #4d625e; font-size: .8rem; }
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
    tfoot .total th, tfoot .total td { font-size: 1.15rem; font-weight: 800; color: #0f3d36; border-top: 2px solid #0f3d36; }
    tfoot .petit th, tfoot .petit td { font-size: .82rem; color: #4d625e; padding-top: .1rem; padding-bottom: .1rem; }
    .lettres { margin: .4rem 0; font-size: .85rem; }
    .reste-global { margin: .2rem 0; color: #8a5a00; }
    .solde { margin: .2rem 0; color: #0f766e; font-weight: 600; font-size: .85rem; }
    .pied { display: grid; grid-template-columns: 1fr 11rem; gap: 1rem; align-items: end; margin-top: 1rem; }
    .mentions p { margin: 0 0 .2rem; color: #4d625e; font-size: .78rem; }
    .signature { position: relative; height: 5.2rem; border: 1px dashed #9fb3ae; border-radius: 8px; display: grid; place-items: end center; padding-bottom: .3rem; }
    .signature img { position: absolute; inset: .3rem; margin: auto; max-height: 4.2rem; max-width: 90%; opacity: .9; }
    .signature span { font-size: .7rem; color: #7c8e8a; }
    .merci { margin: 1rem 0 0; text-align: center; font-style: italic; color: #4d625e; font-size: .8rem; }

    /* Ticket de caisse 80 mm : une colonne, texte serré, noir pur pour les imprimantes thermiques. */
    .feuille.ticket { max-width: 80mm; padding: 4mm; font-size: 11.5px; color: #000; box-shadow: 0 6px 24px #0f2b2a1f; }
    .ticket .entete { flex-direction: column; text-align: center; gap: .3rem; border-bottom: 1px dashed #000; }
    .ticket .logo { width: 2.6rem; height: 2.6rem; }
    .ticket .structure { justify-items: center; }
    .ticket .structure strong { font-size: 14px; color: #000; }
    .ticket .structure small, .ticket .mentions p, .ticket .merci { color: #000; font-size: 10.5px; }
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
    .ticket .signature { height: 3.6rem; border-color: #000; }
    .ticket .reste, .ticket .reste-global, .ticket .solde { color: #000; }
    .ticket .lettres, .ticket .reste-global, .ticket .solde { font-size: 10.5px; }

    @media print {
      :host { padding: 0; }
      .no-print { display: none !important; }
      .feuille { box-shadow: none; max-width: none; padding: 0; border-radius: 0; }
      .feuille.ticket { width: 72mm; max-width: 72mm; padding: 0; }
      .infos, .lignes thead th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `],
})
export class RecuCaisseComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly structures = inject(StructureService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  recu?: RecuCaisse;
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  erreur = '';
  readonly nouveau = !!this.route.snapshot.queryParamMap.get('nouveau');
  /** Format retenu par ce poste de caisse (feuille A5 ou imprimante thermique 80 mm). */
  format: 'A5' | 'TICKET' = (typeof localStorage !== 'undefined' && localStorage.getItem('keneyaso.recu.format') === 'TICKET') ? 'TICKET' : 'A5';

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.appliquerFormat();
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.caisse.recu(id).subscribe({
      next: r => this.recu = r,
      error: e => this.erreur = e.status === 404 ? 'Ce reçu n’existe pas.' : 'Impossible de charger le reçu.',
    });
    this.structures.lire().subscribe({next: s => {
      this.structure = s;
      if (s.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (s.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
  }

  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
    this.stylePage?.remove();
  }

  annuler(): void {
    const recu = this.recu;
    if (!recu) return;
    this.confirmations.motif({
      titre: `Annuler le reçu ${recu.numero} ?`, danger: true, bouton: 'Annuler le reçu', icone: 'undo',
      texte: `${this.fcfa(recu.total)} seront retirés de la caisse et la dette reviendra dans la file. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation',
    }).subscribe(motif => {
      if (!motif) return;
      this.caisse.annuler(recu.id, motif).subscribe({
        next: r => this.recu = r,
        error: e => this.erreur = e.error?.detail ?? 'L’annulation a échoué.',
      });
    });
  }

  icone(source: keyof typeof ICONES_SOURCE): string { return ICONES_SOURCE[source]; }
  mode(m: string): string { return MODES_REGLEMENT.find(x => x.cle === m)?.libelle ?? m; }
  nombre(n: number): string { return (n ?? 0).toLocaleString('fr-FR'); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  lettres(n: number): string { return enLettres(n); }
  imprimer(): void { window.print(); }

  choisirFormat(format: 'A5' | 'TICKET'): void {
    this.format = format;
    if (typeof localStorage !== 'undefined') localStorage.setItem('keneyaso.recu.format', format);
    this.appliquerFormat();
  }

  private appliquerFormat(): void {
    if (this.stylePage) this.stylePage.textContent = this.format === 'TICKET'
      ? '@page { size: 80mm auto; margin: 3mm; }' : '@page { size: A5 portrait; margin: 10mm; }';
  }

  resteTotal(recu: RecuCaisse): number { return recu.lignes.reduce((s, l) => s + (l.resteApres ?? 0), 0); }
}
