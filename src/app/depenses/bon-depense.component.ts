import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Depense, DepensesService, LIBELLES_SERVICE, MODES_DEPENSE, STATUTS_DEPENSE } from '../service/depenses.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { enLettres } from '../shared/en-lettres';

/** Bon de dépense (pièce de caisse, A5) : à signer par le demandeur, la direction et le bénéficiaire, à classer avec la facture. */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  template: `
<div class="barre-outils no-print">
  <a class="ui-button" routerLink="/depenses" [queryParams]="{onglet: 'liste'}"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour aux dépenses</a>
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!depense"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le bon</button>
</div>
@if (erreur) { <p class="erreur no-print" role="alert">{{ erreur }}</p> }

@if (depense; as d) {
  <article class="feuille">
    <header class="entete">
      @if (logoUrl) { <img [src]="logoUrl" alt="Logo de la structure" class="logo"> }
      <div class="structure">
        <strong>{{ structure?.nom }}</strong>
        <small>{{ structure?.adresse }}@if (structure?.telephone) { · {{ structure?.telephone }} }</small>
      </div>
    </header>

    <div class="titre">
      <h1>Bon de dépense</h1>
      <div class="numero"><span>Nº</span><strong>{{ d.numero }}</strong></div>
    </div>
    @if (d.statut === 'ANNULEE' || d.statut === 'REJETEE') {
      <p class="annule">{{ statuts[d.statut].libelle | uppercase }} : {{ d.motifAnnulation || d.motifRejet }}</p>
    } @else if (d.statut !== 'PAYEE') {
      <p class="attente">{{ statuts[d.statut].libelle }} — pas encore payée</p>
    }

    <dl class="infos">
      <div><dt>Date</dt><dd>{{ d.dateDepense | date:'EEEE d MMMM y':'':'fr' }}</dd></div>
      <div><dt>Objet</dt><dd><strong>{{ d.libelle }}</strong></dd></div>
      <div><dt>Catégorie</dt><dd>{{ d.categorie }}@if (d.compte) { · compte {{ d.compte }} }</dd></div>
      <div><dt>Service</dt><dd>{{ service(d.service) }}</dd></div>
      <div><dt>Bénéficiaire</dt><dd>{{ d.fournisseur || d.beneficiaire || '—' }}</dd></div>
      @if (d.pieceReference) { <div><dt>Facture nº</dt><dd>{{ d.pieceReference }}</dd></div> }
      @if (d.payeLe) {
        <div><dt>Payée le</dt><dd>{{ d.payeLe | date:'dd/MM/yyyy HH:mm' }} · {{ mode(d.modePaiement) }}@if (d.referencePaiement) { · réf. {{ d.referencePaiement }} }</dd></div>
      }
      @if (d.note) { <div><dt>Note</dt><dd>{{ d.note }}</dd></div> }
    </dl>

    <div class="montant">
      <span>Montant</span>
      <strong>{{ fcfa(d.montant) }}</strong>
      <em>{{ lettres(d.montant) }} francs CFA</em>
    </div>

    <div class="signatures">
      <div><span>Demandé par</span><strong>{{ d.demandeurNom || '—' }}</strong><i></i></div>
      <div><span>Validé par</span><strong>{{ d.validationOffice ? 'D’office (petite dépense)' : (d.valideParNom || '—') }}</strong>
        @if (cachetUrl && d.valideLe && d.statut !== 'REJETEE') { <img [src]="cachetUrl" alt="Cachet de la structure"> } <i></i></div>
      <div><span>Payé par</span><strong>{{ d.payeParNom || '—' }}</strong><i></i></div>
      <div><span>Reçu par le bénéficiaire</span><strong>&nbsp;</strong><i></i></div>
    </div>
    <p class="pied">Bon édité le {{ maintenant | date:'dd/MM/yyyy HH:mm' }}. À agrafer avec la facture du fournisseur et à classer.</p>
  </article>
}
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre-outils { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; max-width: 40rem; margin: 0 auto 1rem; }
    .erreur { max-width: 40rem; margin: 0 auto 1rem; padding: .7rem .9rem; border-radius: 10px; background: #fff1f3; color: #842637; border: 1px solid #ebbec7; }
    .feuille { max-width: 40rem; margin: 0 auto; padding: 2rem 2.2rem; border-radius: 6px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f;
      color: #1d2b29; font-size: .9rem; }
    .entete { display: flex; align-items: center; gap: 1rem; padding-bottom: .9rem; border-bottom: 2px solid #b45309; }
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
    .attente { margin: 0 0 .8rem; padding: .5rem .7rem; border: 1px dashed #b7791f; border-radius: 8px; color: #7a4a00; font-weight: 600; }
    .infos { display: grid; gap: .35rem; margin: 0 0 .9rem; }
    .infos div { display: grid; grid-template-columns: 8rem 1fr; gap: .6rem; }
    .infos dt { color: #5d6f6b; }
    .infos dd { margin: 0; }
    .montant { display: grid; gap: .15rem; justify-items: center; margin: 1rem 0; padding: 1rem; border-radius: 12px; background: #fff7ed;
      border: 1px dashed #b45309; text-align: center; }
    .montant span { font-size: .75rem; text-transform: uppercase; letter-spacing: .08em; color: #b45309; font-weight: 700; }
    .montant strong { font-size: 1.9rem; color: #7c2d12; font-variant-numeric: tabular-nums; }
    .montant em { color: #4b5f5a; font-size: .85rem; }
    .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: .7rem; }
    .signatures div { position: relative; display: grid; gap: .15rem; padding: .5rem .6rem; border: 1px dashed #b8c7c3; border-radius: 8px; min-height: 5.2rem; }
    .signatures span { font-size: .7rem; color: #8a9a96; text-transform: uppercase; letter-spacing: .05em; }
    .signatures strong { font-size: .84rem; }
    .signatures img { position: absolute; right: .4rem; bottom: .3rem; max-height: 3.6rem; max-width: 45%; opacity: .9; }
    .pied { margin: .9rem 0 0; color: #5d6f6b; font-size: .74rem; }
    @media print {
      :host { padding: 0; }
      .no-print { display: none !important; }
      .feuille { box-shadow: none; max-width: none; padding: 0; }
    }
  `],
})
export class BonDepenseComponent implements OnInit, OnDestroy {
  private readonly api = inject(DepensesService);
  private readonly route = inject(ActivatedRoute);
  private readonly structures = inject(StructureService);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  readonly statuts = STATUTS_DEPENSE;
  readonly maintenant = new Date();
  depense?: Depense;
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  erreur = '';

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A5 portrait; margin: 10mm; }';
    this.document.head.appendChild(this.stylePage);
    this.api.detail(Number(this.route.snapshot.paramMap.get('id'))).subscribe({
      next: d => this.depense = d,
      error: e => this.erreur = e.status === 404 ? 'Cette dépense n’existe pas.' : 'Impossible de charger la dépense.',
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

  imprimer(): void { window.print(); }
  fcfa(n: number): string { return `${Math.round(n).toLocaleString('fr-FR')} FCFA`; }
  lettres(n: number): string { return enLettres(n); }
  service(cle: string): string { return LIBELLES_SERVICE[cle] ?? cle; }
  mode(cle: string | null): string { return MODES_DEPENSE.find(m => m.cle === cle)?.libelle ?? ''; }
}
