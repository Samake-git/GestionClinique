import { ApiAbonnement } from './api-abonnement.service';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, ViewEncapsulation } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import {
  fcfa, FactureDetail, LIBELLES_MOYEN, LIBELLES_NATURE, LIBELLES_STATUT_FACTURE, LIBELLES_STATUT_PAIEMENT, messageErreur, Paiement, Recu,
} from './abonnement.models';

/** Facture ou reçu d'abonnement, prêt à imprimer ou à enregistrer en PDF depuis le navigateur. */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  encapsulation: ViewEncapsulation.None,
  template: `
    <main class="document-abonnement">
      <nav class="actions-document">
        <a class="ui-button" [routerLink]="retour"><mat-icon aria-hidden="true">arrow_back</mat-icon>Retour</a>
        @if (facture) { <button type="button" class="ui-button primary" (click)="imprimer()"><mat-icon aria-hidden="true">print</mat-icon>Imprimer ou PDF</button> }
      </nav>
      @if (erreur) { <p class="notice-document" role="alert">{{ erreur }}</p> }
      @if (!facture && !erreur) { <p role="status">Chargement…</p> }
      @if (facture; as f) {
        <article class="feuille" [attr.aria-label]="recu ? 'Reçu ' + recu.recuNumero : 'Facture ' + f.resume.numero">
          <header class="entete">
            <div>
              <img src="assets/logo.svg" alt="" class="logo-doc">
              <strong>{{ f.emetteur.nom }}</strong>
              @if (f.emetteur.adresse) { <span>{{ f.emetteur.adresse }}</span> }
              @if (f.emetteur.telephone) { <span>{{ f.emetteur.telephone }}</span> }
              @if (f.emetteur.email) { <span>{{ f.emetteur.email }}</span> }
              @if (f.emetteur.identifiant) { <span>{{ f.emetteur.identifiant }}</span> }
            </div>
            <div class="titre-doc">
              <h1>{{ recu ? 'Reçu de paiement' : 'Facture' }}</h1>
              <strong>{{ recu ? recu.recuNumero : f.resume.numero }}</strong>
              @if (recu) { <span>Facture {{ f.resume.numero }}</span> <span>Payé le {{ recu.confirmeLe | date:'dd/MM/yyyy à HH:mm' }}</span> }
              @else { <span>Émise le {{ date(f.resume.dateEmission) }}</span> <span>À régler avant le {{ date(f.resume.dateEcheance) }}</span> }
              @if (!recu) { <span class="tampon" [attr.data-statut]="f.resume.statut">{{ statuts[f.resume.statut] }}</span> }
            </div>
          </header>

          <section class="client">
            <span>{{ recu ? 'Reçu de' : 'Facturé à' }}</span>
            <strong>{{ f.client.nom }}</strong>
            @if (f.client.adresse) { <span>{{ f.client.adresse }}</span> }
            @if (f.client.telephone || f.client.email) { <span>{{ f.client.telephone }} {{ f.client.telephone && f.client.email ? '·' : '' }} {{ f.client.email }}</span> }
            @if (f.client.identifiant) { <span>Agrément {{ f.client.identifiant }}</span> }
          </section>

          @if (recu; as p) {
            <section class="recu-montant">
              <span>Montant reçu</span>
              <strong>{{ fcfa(p.montant) }}</strong>
              <dl>
                <dt>Moyen</dt><dd>{{ moyens[p.moyen] }}{{ p.telephone ? ' (' + p.telephone + ')' : '' }}</dd>
                @if (p.referenceOperateur) { <dt>Référence</dt><dd>{{ p.referenceOperateur }}</dd> }
                <dt>Objet</dt><dd>{{ natures[f.resume.nature] }} — période du {{ date(f.resume.periodeDebut) }} au {{ date(f.resume.periodeFin) }}</dd>
                @if (p.effet) { <dt>Effet</dt><dd>{{ p.effet }}</dd> }
              </dl>
              @if (p.anomalie) { <p class="notice-document">{{ p.anomalie }}</p> }
            </section>
          } @else {
            <p class="objet">{{ f.resume.nature === 'CONSOMMATION' ? 'Consommation au-delà des unités incluses' : natures[f.resume.nature] + ' de l’abonnement' }} — période du {{ date(f.resume.periodeDebut) }} au {{ date(f.resume.periodeFin) }}</p>
            <table>
              <thead><tr><th scope="col">Désignation</th><th scope="col">{{ f.resume.nature === 'CONSOMMATION' ? 'Prix unitaire' : 'Tarif mensuel' }}</th><th scope="col">Quantité</th><th scope="col" class="num">Montant</th></tr></thead>
              <tbody>
                @for (l of f.lignes; track $index) {
                  <tr><td>{{ l.designation }}</td><td>{{ fcfa(l.tarifMensuel) }}</td><td>{{ l.quantite }}</td><td class="num">{{ fcfa(l.montant) }}</td></tr>
                }
              </tbody>
              <tfoot>
                @if (f.tauxTva) {
                  <tr><th colspan="3" scope="row">Total hors taxes</th><td class="num">{{ fcfa(f.montantHt) }}</td></tr>
                  <tr><th colspan="3" scope="row">TVA {{ f.tauxTva }} %</th><td class="num">{{ fcfa(f.montantTva) }}</td></tr>
                }
                <tr class="total"><th colspan="3" scope="row">Total à payer</th><td class="num">{{ fcfa(f.montantTtc) }}</td></tr>
              </tfoot>
            </table>
            @if (f.resume.statut === 'ANNULEE') { <p class="notice-document">Facture annulée : {{ f.motifAnnulation }}</p> }
            @if (f.paiements.length) {
              <h2>Paiements</h2>
              <ul class="paiements">
                @for (p of f.paiements; track p.id) {
                  <li>
                    <span>{{ p.initieLe | date:'dd/MM/yyyy HH:mm' }} · {{ moyens[p.moyen] }} · {{ fcfa(p.montant) }} · {{ statutsPaiement[p.statut] }}</span>
                    @if (p.statut === 'REUSSI' && source === 'structure') { <a class="lien-recu" [routerLink]="['/abonnement/recus', p.id]">Reçu {{ p.recuNumero }}</a> }
                    @else if (p.recuNumero) { <span>Reçu {{ p.recuNumero }}</span> }
                  </li>
                }
              </ul>
            }
          }
          <footer>Document émis par {{ f.emetteur.nom }} pour l’abonnement de la structure aux services Keneyaso.</footer>
        </article>
      }
    </main>
  `,
  styles: [`
    .document-abonnement { display: grid; gap: 1rem; padding: clamp(1rem, 2.5vw, 2rem); max-width: 900px; margin: auto; }
    .actions-document { display: flex; justify-content: space-between; gap: .6rem; }
    .feuille { background: #fff; color: #182b2c; border: 1px solid var(--line); border-radius: 12px; padding: clamp(1.2rem, 4vw, 2.6rem); display: grid; gap: 1.4rem; box-shadow: var(--panel-shadow); }
    .entete { display: flex; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; }
    .entete > div, .client { display: grid; gap: .15rem; }
    .entete span, .client span { color: #4b6264; font-size: .9rem; }
    .logo-doc { width: 2.6rem; height: 2.6rem; margin-bottom: .3rem; }
    .titre-doc { text-align: right; justify-items: end; }
    .titre-doc h1 { margin: 0; font: 700 1.8rem/1.1 var(--title-font); }
    .tampon { margin-top: .4rem; padding: .25rem .7rem; border: 2px solid; border-radius: 6px; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; font-size: .8rem !important; }
    .tampon[data-statut='PAYEE'] { color: #12805f !important; }
    .tampon[data-statut='EMISE'] { color: #a26400 !important; }
    .tampon[data-statut='ANNULEE'] { color: #a3283a !important; }
    .client { padding: 1rem; background: #f6f9f8; border-radius: 10px; }
    .client > span:first-child { text-transform: uppercase; font-size: .75rem; font-weight: 800; letter-spacing: .08em; }
    .objet { margin: 0; font-weight: 650; }
    .feuille table { width: 100%; border-collapse: collapse; }
    .feuille th, .feuille td { padding: .65rem .5rem; border-bottom: 1px solid #dfe8e6; text-align: left; }
    .feuille thead th { font-size: .78rem; text-transform: uppercase; letter-spacing: .05em; color: #4b6264; }
    .feuille .num { text-align: right; white-space: nowrap; }
    .feuille tfoot th { text-align: right; font-weight: 600; }
    .feuille tfoot .total th, .feuille tfoot .total td { font-size: 1.15rem; font-weight: 800; border-bottom: 0; }
    .feuille h2 { margin: 0; font: 700 1rem/1.2 var(--title-font); }
    .paiements { margin: 0; padding-left: 1.1rem; display: grid; gap: .3rem; }
    .paiements li { display: flex; flex-wrap: wrap; gap: .6rem; }
    .recu-montant { display: grid; gap: .3rem; }
    .recu-montant > span { color: #4b6264; font-weight: 700; }
    .recu-montant > strong { font: 800 2.2rem/1.1 var(--title-font); color: #0b5c52; }
    .recu-montant dl { display: grid; grid-template-columns: max-content 1fr; gap: .4rem 1rem; margin: .8rem 0 0; }
    .recu-montant dt { color: #4b6264; }
    .recu-montant dd { margin: 0; font-weight: 600; }
    .notice-document { padding: .7rem 1rem; border-radius: 8px; background: #fde7ea; color: #8d2232; margin: 0; }
    .feuille footer { color: #6a7f7d; font-size: .8rem; border-top: 1px solid #dfe8e6; padding-top: .8rem; }
    @media print {
      .app-bar, .app-nav, .actions-document, .skip-link { display: none !important; }
      .app-layout, .workspace-content, .mat-drawer-content { margin: 0 !important; padding: 0 !important; overflow: visible !important; }
      .document-abonnement { padding: 0; max-width: none; }
      .feuille { border: 0; box-shadow: none; padding: 0; }
    }
  `],
})
export class DocumentAbonnementComponent implements OnInit {
  private readonly http = inject(ApiAbonnement);
  private readonly route = inject(ActivatedRoute);
  readonly fcfa = fcfa;
  readonly natures = LIBELLES_NATURE;
  readonly statuts = LIBELLES_STATUT_FACTURE;
  readonly statutsPaiement = LIBELLES_STATUT_PAIEMENT;
  readonly moyens = LIBELLES_MOYEN;
  readonly source: 'structure' | 'plateforme' = this.route.snapshot.data['source'] ?? 'structure';
  readonly retour = this.source === 'plateforme' ? '/plateforme/facturation' : '/abonnement';
  facture?: FactureDetail;
  recu?: Paiement;
  erreur = '';

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const estRecu = this.route.snapshot.data['document'] === 'recu';
    const requete: Observable<{facture: FactureDetail; recu?: Paiement}> = estRecu
      ? this.http.get<Recu>(`/api/abonnement/paiements/${id}/recu`).pipe(map(r => ({facture: r.facture, recu: r.paiement})))
      : this.http.get<FactureDetail>(this.source === 'plateforme' ? `/api/plateforme/abonnements/factures/${id}` : `/api/abonnement/factures/${id}`)
        .pipe(map(facture => ({facture})));
    requete.subscribe({
      next: ({facture, recu}) => { this.facture = facture; this.recu = recu; },
      error: erreur => this.erreur = messageErreur(erreur, 'Document introuvable.'),
    });
  }

  date(valeur: string | null | undefined): string {
    if (!valeur) return '—';
    const [a, m, j] = valeur.slice(0, 10).split('-');
    return `${j}/${m}/${a}`;
  }

  imprimer(): void { window.print(); }
}
