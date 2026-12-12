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
  template: `
<div class="barre-outils no-print">
  <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour à la caisse</a>
  <a class="ui-button" routerLink="/caisse" [queryParams]="{onglet: 'recus'}"><mat-icon aria-hidden="true">receipt</mat-icon> Reçus du jour</a>
  @if (recu && !recu.annuleLe && auth.hasPermission('CAISSE.UPDATE')) {
    <button class="ui-button" type="button" (click)="annuler()"><mat-icon aria-hidden="true">undo</mat-icon> Annuler ce reçu</button>
  }
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!recu"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le reçu</button>
</div>
@if (nouveau && recu && !recu.annuleLe) {
  <p class="bravo no-print" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>
    Paiement enregistré : {{ fcfa(recu.total) }}.@if (recu.monnaie) { Rendez {{ fcfa(recu.monnaie) }} au patient. } Imprimez le reçu et remettez-le au patient.</p>
}
@if (erreur) { <p class="erreur no-print" role="alert">{{ erreur }}</p> }

@if (recu) {
  <article class="feuille">
    <header class="entete">
      @if (logoUrl) { <img [src]="logoUrl" alt="Logo de la structure" class="logo"> }
      <div class="structure">
        <strong>{{ structure?.nom }}</strong>
        <small>{{ structure?.adresse }}@if (structure?.telephone) { · {{ structure?.telephone }} }</small>
        @if (structure?.agrement) { <small>Agrément {{ structure?.agrement }}</small> }
      </div>
    </header>

    <div class="titre">
      <h1>Reçu de caisse</h1>
      <div class="numero"><span>Nº</span><strong>{{ recu.numero }}</strong></div>
    </div>
    @if (recu.annuleLe) { <p class="annule">REÇU ANNULÉ le {{ recu.annuleLe | date:'dd/MM/yyyy HH:mm' }} : {{ recu.motifAnnulation }}</p> }

    <dl class="infos">
      <div><dt>Date</dt><dd>{{ recu.emisLe | date:'EEEE d MMMM y, HH:mm':'':'fr' }}</dd></div>
      <div><dt>Patient</dt><dd><strong>{{ recu.patient.nom }}</strong> · {{ recu.patient.numeroDossier ?? 'sans nº' }}</dd></div>
      <div><dt>Mode de paiement</dt><dd>{{ mode(recu.mode) }}@if (recu.referenceExterne) { · réf. {{ recu.referenceExterne }} }</dd></div>
    </dl>

    <table class="lignes">
      <thead><tr><th>Service</th><th>Objet</th><th class="n">Payé</th><th class="n">Reste</th></tr></thead>
      <tbody>@for (l of recu.lignes; track $index) {
        <tr><td><mat-icon aria-hidden="true">{{ icone(l.source) }}</mat-icon>{{ l.service }}</td><td>{{ l.libelle }}</td>
          <td class="n">{{ fcfa(l.montant) }}</td><td class="n">{{ l.resteApres ? fcfa(l.resteApres) : 'Soldé' }}</td></tr>
      }</tbody>
    </table>

    <div class="montant">
      <span>Total reçu</span>
      <strong>{{ fcfa(recu.total) }}</strong>
      <em>{{ lettres(recu.total) }} francs CFA</em>
      @if (recu.remis) { <small>Remis : {{ fcfa(recu.remis) }} · Rendu : {{ fcfa(recu.monnaie ?? 0) }}</small> }
    </div>

    <footer class="pied">
      <p>Caissier : {{ recu.caissier || '—' }}<br>Merci de conserver ce reçu : il vous sera demandé au laboratoire, à la pharmacie
        ou en cas de réclamation.@if (structure?.piedDePage) { <br>{{ structure?.piedDePage }} }</p>
      <div class="signature">
        @if (cachetUrl) { <img [src]="cachetUrl" alt="Cachet de la structure"> }
        <span>Cachet et signature de la caisse</span>
      </div>
    </footer>
  </article>
} @else if (!erreur) {
  <div class="ui-squelette feuille" aria-hidden="true"><div style="height: 24rem"></div></div>
}
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre-outils { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; max-width: 40rem; margin: 0 auto 1rem; }
    .bravo, .erreur { display: flex; align-items: center; gap: .5rem; max-width: 40rem; margin: 0 auto 1rem; padding: .7rem .9rem; border-radius: 10px; }
    .bravo { background: var(--accent-soft); color: #14564e; border: 1px solid #b5dcd1; font-weight: 600; }
    .erreur { background: #fff1f3; color: #842637; border: 1px solid #ebbec7; }
    .feuille { max-width: 40rem; margin: 0 auto; padding: 2rem 2.2rem; border-radius: 6px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f;
      color: #1d2b29; font-size: .9rem; }
    .entete { display: flex; align-items: center; gap: 1rem; padding-bottom: .9rem; border-bottom: 2px solid #0f766e; }
    .logo { width: 3.4rem; height: 3.4rem; object-fit: contain; }
    .structure { display: grid; gap: .1rem; }
    .structure strong { font-size: 1.15rem; color: #0f3d36; }
    .structure small { color: #5d6f6b; }
    .titre { display: flex; align-items: center; justify-content: space-between; margin: 1.1rem 0 .7rem; }
    h1 { margin: 0; font-size: 1.35rem; }
    .numero { display: grid; justify-items: end; }
    .numero span { font-size: .7rem; text-transform: uppercase; color: #5d6f6b; letter-spacing: .08em; }
    .numero strong { font-family: ui-monospace, monospace; font-size: 1rem; }
    .annule { margin: 0 0 .8rem; padding: .5rem .7rem; border: 2px solid #b3261e; border-radius: 8px; color: #b3261e; font-weight: 700; }
    .infos { display: grid; gap: .35rem; margin: 0 0 .9rem; }
    .infos div { display: grid; grid-template-columns: 9rem 1fr; gap: .6rem; }
    .infos dt { color: #5d6f6b; }
    .infos dd { margin: 0; }
    .lignes { width: 100%; border-collapse: collapse; margin-bottom: .9rem; font-size: .85rem; }
    .lignes th { text-align: left; font-size: .72rem; text-transform: uppercase; letter-spacing: .05em; color: #5d6f6b; border-bottom: 1px solid #cfdcd9; padding: .35rem .25rem; }
    .lignes td { padding: .4rem .25rem; border-bottom: 1px solid #e3ebe9; vertical-align: top; }
    .lignes td:first-child { white-space: nowrap; }
    .lignes mat-icon { font-size: 1rem; width: 1rem; height: 1rem; vertical-align: -3px; margin-right: .25rem; color: #0f766e; }
    .n { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .montant { display: grid; gap: .15rem; justify-items: center; margin: 1rem 0; padding: 1rem; border-radius: 12px; background: #ecf7f4;
      border: 1px dashed #0f766e; text-align: center; }
    .montant span { font-size: .75rem; text-transform: uppercase; letter-spacing: .08em; color: #0f766e; font-weight: 700; }
    .montant strong { font-size: 1.9rem; color: #0f3d36; font-variant-numeric: tabular-nums; }
    .montant em { color: #4b5f5a; font-size: .85rem; }
    .montant small { color: #4b5f5a; }
    .pied { display: grid; grid-template-columns: 1fr 12rem; gap: 1rem; align-items: end; }
    .pied p { margin: 0; color: #5d6f6b; font-size: .78rem; }
    .signature { position: relative; height: 5rem; border: 1px dashed #b8c7c3; border-radius: 8px; display: grid; place-items: start center; padding-top: .3rem; }
    .signature img { position: absolute; inset: .3rem; margin: auto; max-height: 4.2rem; max-width: 90%; opacity: .9; }
    .signature span { font-size: .72rem; color: #8a9a96; }
    @media print {
      :host { padding: 0; }
      .no-print { display: none !important; }
      .feuille { box-shadow: none; max-width: none; padding: 0; }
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

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A5 portrait; margin: 10mm; }';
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
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  lettres(n: number): string { return enLettres(n); }
  imprimer(): void { window.print(); }
}
