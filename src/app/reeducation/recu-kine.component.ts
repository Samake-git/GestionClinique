import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DossierProgramme, ReeducationService, Recu } from '../service/reeducation.service';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';
import { PapierService } from '../shared/papier.service';

const MODES: Record<string, string> = {ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte bancaire', VIREMENT: 'Virement', CHEQUE: 'Chèque'};

/** Reçu de paiement d'un patient de kinésithérapie, à remettre au patient (format A5). */
@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, CommonModule, MatIconModule, RouterLink],
  template: `
<div class="barre-outils no-print">
  <a class="ui-button" [routerLink]="dossier ? ['/reeducation/programmes', dossier.id] : ['/reeducation']"><mat-icon aria-hidden="true">arrow_back</mat-icon> Programme</a>
  <a class="ui-button" routerLink="/reeducation" [queryParams]="{onglet: 'paiements'}"><mat-icon aria-hidden="true">point_of_sale</mat-icon> Paiements</a>
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!recu"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le reçu</button>
</div>

@if (erreur) {
  <div class="ui-etat-vide"><mat-icon aria-hidden="true">search_off</mat-icon><h3>Reçu indisponible</h3><p>{{ erreur }}</p></div>
} @else if (!dossier || !recu) {
  <div class="ui-squelette feuille" aria-hidden="true"><div style="height: 24rem"></div></div>
} @else {
  @let d = dossier;
  @let f = d.facturation;
  <article class="feuille">
    <app-entete-document service="Kinésithérapie et rééducation" />

    <div class="titre">
      <h1>Reçu de paiement</h1>
      <div class="numero"><span>Nº</span><strong>KR-{{ numero(recu.numero ?? recu.id) }}</strong></div>
    </div>
    @if (recu.annuleLe) { <p class="annule">PAIEMENT ANNULÉ le {{ recu.annuleLe | date:'dd/MM/yyyy HH:mm' }} : {{ recu.motifAnnulation }}</p> }

    <dl class="lignes">
      <div><dt>Date</dt><dd>{{ recu.datePaiement | date:'EEEE d MMMM y, HH:mm':'':'fr' }}</dd></div>
      <div><dt>Patient</dt><dd><strong>{{ d.patient.nom }}</strong> · {{ d.patient.numeroDossier ?? 'sans nº' }}</dd></div>
      <div><dt>Objet</dt><dd>Séances de kinésithérapie : {{ d.indication }}</dd></div>
      <div><dt>Mode de paiement</dt><dd>{{ mode(recu.mode) }}@if (recu.referenceExterne) { · réf. {{ recu.referenceExterne }} }</dd></div>
    </dl>

    <div class="montant">
      <span>Montant reçu</span>
      <strong>{{ fcfa(recu.montant) }}</strong>
      <em>{{ enLettres(recu.montant) }} francs CFA</em>
    </div>

    <table class="situation">
      <tr><th>Séances faites</th><td>{{ d.compteurs.realisees }} sur {{ d.compteurs.prevues }} prescrites</td></tr>
      <tr><th>{{ f.mode === 'FORFAIT' ? 'Forfait' : 'Prix d’une séance' }}</th><td>{{ fcfa(f.mode === 'FORFAIT' ? (f.forfait ?? 0) : f.tarifSeance) }}</td></tr>
      <tr><th>Total payé à ce jour</th><td>{{ fcfa(f.encaisse) }}</td></tr>
      <tr class="reste"><th>Reste à payer</th><td>{{ f.reste > 0 ? fcfa(f.reste) : 'Soldé' }}@if (f.avance > 0) { · avance {{ fcfa(f.avance) }} }</td></tr>
    </table>

    <footer class="pied">
      <p>Merci de conserver ce reçu. Il vous sera demandé en cas de réclamation ou pour votre assurance.</p>
      <div class="signature">@if (papier.cachet(); as c) { <img [src]="c" alt="Cachet de la structure"> }<span>Cachet et signature de la caisse</span></div>
    </footer>
  </article>
}
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre-outils { display: flex; gap: .5rem; justify-content: flex-end; max-width: 38rem; margin: 0 auto 1rem; }
    .feuille { max-width: 38rem; margin: 0 auto; padding: 2rem 2.2rem; border-radius: 6px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f;
      color: #1d2b29; font-size: .92rem; }
    .entete { display: flex; align-items: center; gap: 1rem; padding-bottom: .9rem; border-bottom: 2px solid #0f766e; }
    .logo { width: 3.4rem; height: 3.4rem; object-fit: contain; }
    .structure { display: grid; gap: .1rem; }
    .structure strong { font-size: 1.15rem; color: #0f3d36; }
    .structure span { color: #0f766e; font-weight: 600; }
    .structure small { color: #5d6f6b; }
    .titre { display: flex; align-items: center; justify-content: space-between; margin: 1.2rem 0 .8rem; }
    h1 { margin: 0; font-size: 1.35rem; letter-spacing: .01em; }
    .numero { display: grid; justify-items: end; }
    .numero span { font-size: .7rem; text-transform: uppercase; color: #5d6f6b; letter-spacing: .08em; }
    .numero strong { font-family: ui-monospace, monospace; font-size: 1rem; }
    .annule { margin: 0 0 .8rem; padding: .5rem .7rem; border: 2px solid #b3261e; border-radius: 8px; color: #b3261e; font-weight: 700; }
    .lignes { display: grid; gap: .45rem; margin: 0 0 1rem; }
    .lignes div { display: grid; grid-template-columns: 9.5rem 1fr; gap: .6rem; }
    .lignes dt { color: #5d6f6b; }
    .lignes dd { margin: 0; }
    .montant { display: grid; gap: .15rem; justify-items: center; margin: 1rem 0; padding: 1rem; border-radius: 12px; background: #ecf7f4;
      border: 1px dashed #0f766e; text-align: center; }
    .montant span { font-size: .75rem; text-transform: uppercase; letter-spacing: .08em; color: #0f766e; font-weight: 700; }
    .montant strong { font-size: 1.9rem; color: #0f3d36; font-variant-numeric: tabular-nums; }
    .montant em { color: #4b5f5a; font-size: .85rem; }
    .situation { width: 100%; border-collapse: collapse; margin-bottom: 1.2rem; }
    .situation th, .situation td { padding: .4rem .2rem; border-bottom: 1px solid #e3ebe9; text-align: left; font-weight: 400; }
    .situation th { color: #5d6f6b; width: 50%; }
    .situation td { text-align: right; font-variant-numeric: tabular-nums; }
    .situation .reste th, .situation .reste td { font-weight: 700; color: #0f3d36; border-bottom: 0; }
    .pied { display: grid; grid-template-columns: 1fr 12rem; gap: 1rem; align-items: end; }
    .pied p { margin: 0; color: #5d6f6b; font-size: .8rem; }
    .signature { position: relative; height: 4.5rem; border: 1px dashed #b8c7c3; border-radius: 8px; display: grid; place-items: start center; padding-top: .3rem; }
    .signature img { position: absolute; right: .4rem; bottom: .3rem; max-width: 60%; max-height: 3rem; object-fit: contain; }
    .signature span { font-size: .72rem; color: #8a9a96; }
    @media print {
      :host { padding: 0; }
      .no-print { display: none !important; }
      .feuille { box-shadow: none; max-width: none; padding: 0; font-size: .82rem; }
      .titre { margin: .6rem 0 .5rem; } .lignes { gap: .3rem; margin-bottom: .5rem; }
      .montant { margin: .6rem 0; padding: .5rem; } .montant strong { font-size: 1.5rem; }
      .situation { margin-bottom: .7rem; } .situation th, .situation td { padding: .25rem .2rem; }
      .pied { break-inside: avoid; }
    }
  `],
})
export class RecuKineComponent implements OnInit, OnDestroy {
  private readonly service = inject(ReeducationService);
  readonly papier = inject(PapierService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  dossier?: DossierProgramme;
  recu?: Recu;
  erreur = '';

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A5 portrait; margin: 10mm; }';
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const reglement = Number(this.route.snapshot.paramMap.get('reglement'));
    this.service.dossier(id).subscribe({
      next: d => {
        this.dossier = d;
        this.recu = d.facturation.paiements.find(r => r.id === reglement);
        if (!this.recu) this.erreur = 'Ce paiement n’existe pas pour ce patient.';
      },
      error: e => this.erreur = e.status === 404 ? 'Ce programme n’existe pas.' : 'Impossible de charger le reçu.',
    });
  }

  ngOnDestroy(): void { this.stylePage?.remove(); }

  numero(id: number): string { return String(id).padStart(6, '0'); }
  mode(m: string): string { return MODES[m] ?? m; }
  fcfa(n: number): string { return `${n.toLocaleString('fr-FR')} FCFA`; }
  imprimer(): void { window.print(); }

  /** Montant en toutes lettres (jusqu'aux milliards), comme sur un reçu manuscrit. */
  enLettres(n: number): string {
    const unites = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize',
      'quatorze', 'quinze', 'seize'];
    const dizaines = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
    const moinsDeCent = (x: number): string => {
      if (x <= 16) return unites[x];
      if (x < 20) return 'dix-' + unites[x - 10];
      const d = Math.floor(x / 10), u = x % 10;
      if (d === 7 || d === 9) return dizaines[d] + (d === 7 && u === 1 ? ' et ' : '-') + moinsDeCent(10 + u);
      if (u === 0) return dizaines[d] + (d === 8 ? 's' : '');
      return dizaines[d] + (u === 1 && d !== 8 ? ' et un' : '-' + unites[u]);
    };
    const moinsDeMille = (x: number): string => {
      const c = Math.floor(x / 100), r = x % 100;
      const cent = c === 0 ? '' : c === 1 ? 'cent' : unites[c] + ' cent' + (r === 0 ? 's' : '');
      return [cent, r ? moinsDeCent(r) : ''].filter(Boolean).join(' ');
    };
    if (n === 0) return 'zéro';
    const parts: string[] = [];
    const milliards = Math.floor(n / 1e9), millions = Math.floor(n / 1e6) % 1000, milliers = Math.floor(n / 1000) % 1000, reste = n % 1000;
    if (milliards) parts.push(moinsDeMille(milliards) + (milliards > 1 ? ' milliards' : ' milliard'));
    if (millions) parts.push(moinsDeMille(millions) + (millions > 1 ? ' millions' : ' million'));
    if (milliers) parts.push(milliers === 1 ? 'mille' : moinsDeMille(milliers).replace(/cents$/, 'cent') + ' mille');
    if (reste) parts.push(moinsDeMille(reste));
    const texte = parts.join(' ');
    return texte.charAt(0).toUpperCase() + texte.slice(1);
  }
}
