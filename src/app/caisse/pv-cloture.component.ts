import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { AuthService } from '../service/auth.service';
import { CaisseCentraleService, MODES_REGLEMENT, SessionCaisse } from '../service/caisse-centrale.service';

const COUPURES: [string, number][] = [['B10000', 10000], ['B5000', 5000], ['B2000', 2000], ['B1000', 1000], ['B500', 500],
  ['P500', 500], ['P250', 250], ['P200', 200], ['P100', 100], ['P50', 50], ['P25', 25], ['P10', 10], ['P5', 5]];

/** Procès-verbal de clôture de caisse, imprimable (A4), avec le visa de la direction. */
@Component({
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, RouterLink, EnteteDocumentComponent, PiedDocumentComponent],
  host: {class: 'report-page'},
  template: `
<main class="ui-page pv">
  <div class="barre no-print">
    <a class="ui-button" routerLink="/caisse/clotures"><mat-icon aria-hidden="true">arrow_back</mat-icon> Toutes les clôtures</a>
    <span class="espace"></span>
    <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!s()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
  </div>
  @if (erreur()) { <p class="alerte no-print" role="alert">{{ erreur() }}</p> }

  @if (s(); as s) {
    @if (auth.isUserAdmin() && s.statut === 'CLOTUREE') {
      <section class="visa no-print">
        <h2><mat-icon aria-hidden="true">approval</mat-icon> Viser cette clôture</h2>
        @if (s.ecartEspeces !== 0 || s.ecartElectronique !== 0) {
          <p class="attention">Écart de {{ signe(s.ecartEspeces + s.ecartElectronique) }}. Indiquez la suite donnée (retenue, recomptage, erreur de saisie corrigée…).</p>
        }
        <textarea rows="2" [(ngModel)]="commentaire" maxlength="1000" placeholder="Commentaire de la direction"></textarea>
        <button class="ui-button primary" type="button" (click)="viser()" [disabled]="envoi()"><mat-icon aria-hidden="true">verified</mat-icon> Viser la clôture</button>
      </section>
    }

    <article class="feuille">
      <app-entete-document service="Caisse" />
      <header class="entete">
        <div><h1>Procès-verbal de clôture de caisse</h1><p>Session nº {{ s.numero ?? s.id }} · {{ s.caissier }}</p></div>
        <span class="statut" [attr.data-statut]="s.statut">{{ libelleStatut(s.statut) }}</span>
      </header>
      <dl class="periode">
        <div><dt>Ouverture</dt><dd>{{ s.ouverteLe | date:'dd/MM/yyyy à HH:mm' }}@if (s.ouvertureAutomatique) { <small>&ngsp;(au premier encaissement)</small> }</dd></div>
        <div><dt>Clôture</dt><dd>{{ s.clotureLe ? (s.clotureLe | date:'dd/MM/yyyy à HH:mm') : 'en cours' }}</dd></div>
        <div><dt>Reçus</dt><dd>{{ s.encaisse.recus }} valides@if (s.encaisse.annules) { · {{ s.encaisse.annules }} annulé(s) }</dd></div>
      </dl>

      <div class="deux">
        <section>
          <h2>Billetage</h2>
          <table>
            <thead><tr><th>Coupure</th><th>Nombre</th><th>Montant</th></tr></thead>
            <tbody>
              @for (c of coupures; track c[0]) {
                @if (s.billetage[c[0]]) { <tr><td>{{ c[0].startsWith('B') ? 'Billet' : 'Pièce' }} de {{ n(c[1]) }}</td><td>{{ s.billetage[c[0]] }}</td><td>{{ fcfa(s.billetage[c[0]] * c[1]) }}</td></tr> }
              }
              <tr class="total"><td colspan="2">Espèces comptées</td><td>{{ fcfa(s.especesComptees) }}</td></tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2>Rapprochement</h2>
          <table>
            <thead><tr><th></th><th>Attendu</th><th>Constaté</th><th>Écart</th></tr></thead>
            <tbody>
              <tr [class.ko]="s.ecartEspeces !== 0"><td>Espèces</td><td>{{ fcfa(s.attenduEspeces) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : fcfa(s.especesComptees) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : signe(s.ecartEspeces) }}</td></tr>
              <tr [class.ko]="s.mobileDeclare !== s.encaisse.mobile"><td>Mobile Money</td><td>{{ fcfa(s.encaisse.mobile) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : fcfa(s.mobileDeclare) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : signe(s.mobileDeclare - s.encaisse.mobile) }}</td></tr>
              <tr [class.ko]="s.carteDeclare !== s.encaisse.carte"><td>Carte</td><td>{{ fcfa(s.encaisse.carte) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : fcfa(s.carteDeclare) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : signe(s.carteDeclare - s.encaisse.carte) }}</td></tr>
              <tr [class.ko]="s.virementDeclare !== s.encaisse.virement"><td>Virement</td><td>{{ fcfa(s.encaisse.virement) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : fcfa(s.virementDeclare) }}</td><td>{{ s.statut === 'OUVERTE' ? '—' : signe(s.virementDeclare - s.encaisse.virement) }}</td></tr>
            </tbody>
          </table>
          <p class="detail">Espèces attendues = fond initial {{ fcfa(s.fondInitial) }} + encaissé {{ fcfa(s.encaisse.especes + s.encaisse.directs) }}@if (s.encaisse.directs) { (dont {{ fcfa(s.encaisse.directs) }} réglés directement sur une facture) }@if (s.encaisse.sorties) { − dépenses payées {{ fcfa(s.encaisse.sorties) }} }.</p>
          <div class="chiffres">
            <div><span>Total encaissé</span><b>{{ fcfa(s.encaisse.especes + s.encaisse.directs + s.encaisse.mobile + s.encaisse.carte + s.encaisse.virement) }}</b></div>
            <div><span>Fond laissé</span><b>{{ fcfa(s.fondLaisse) }}</b></div>
            <div class="fort"><span>Versement à la direction</span><b>{{ fcfa(s.versement) }}</b></div>
          </div>
        </section>
      </div>

      @if (s.justification) { <section class="bloc"><h2>Explication du caissier</h2><p>{{ s.justification }}</p></section> }

      @if (s.recus.length) {
        <section class="bloc">
          <h2>Reçus de la session</h2>
          <table class="recus">
            <thead><tr><th>Reçu</th><th>Heure</th><th>Patient</th><th>Mode</th><th>Montant</th></tr></thead>
            <tbody>
              @for (r of s.recus; track r.id) {
                <tr [class.annule]="r.annuleLe"><td>{{ r.numero }}</td><td>{{ r.emisLe | date:'HH:mm' }}</td><td>{{ r.patient.nom }}</td>
                  <td>{{ r.modeLibelle || mode(r.mode) }}</td><td>{{ r.annuleLe ? 'Annulé' : fcfa(r.total) }}</td></tr>
              }
            </tbody>
          </table>
        </section>
      }

      <footer class="signatures">
        <div><span>Le caissier</span>@if (s.signatureCaissier) { <img [src]="s.signatureCaissier" alt="Signature du caissier"> }<b>{{ s.caissier }}</b></div>
        <div><span>La direction</span>
          @if (s.viseLe) { <p class="vise">Visé le {{ s.viseLe | date:'dd/MM/yyyy à HH:mm' }}</p>@if (s.commentaireVisa) { <p class="comm">« {{ s.commentaireVisa }} »</p> }<b>{{ s.viseParNom }}</b> }
          @else { <p class="attente">En attente de visa</p> }</div>
      </footer>
      <app-pied-document />
    </article>
  } @else if (!erreur()) { <p class="muted">Chargement…</p> }
</main>`,
  styles: [`
    .pv { max-width: 900px; }
    .barre { display: flex; gap: .6rem; margin-bottom: 1rem; }
    .espace { flex: 1; }
    .alerte { color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; }
    .visa { display: grid; gap: .6rem; padding: 1rem; border-radius: 14px; border: 1px solid #fed7aa; background: #fff7ed; margin-bottom: 1rem; }
    .visa h2 { display: flex; gap: .4rem; align-items: center; margin: 0; font-size: 1.05rem; }
    .visa .attention { margin: 0; color: #7c2d12; }
    .visa textarea { padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .visa button { justify-self: start; }
    .feuille { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 1.6rem 1.8rem; box-shadow: var(--panel-shadow); }
    .entete { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
    .entete h1 { margin: 0; font: 700 1.35rem var(--title-font); }
    .entete p { margin: .2rem 0 0; color: var(--muted); }
    .statut { padding: .3rem .7rem; border-radius: 100px; font-weight: 700; font-size: .82rem; background: #fff0d5; color: #754800; }
    .statut[data-statut="VISEE"] { background: #e7f7ee; color: #14532d; }
    .statut[data-statut="OUVERTE"] { background: #e8f0ff; color: #1d4ed8; }
    .periode { display: grid; grid-template-columns: repeat(3, 1fr); gap: .6rem; margin: 1rem 0; }
    .periode dt { font-size: .75rem; text-transform: uppercase; color: var(--muted); font-weight: 700; }
    .periode dd { margin: .15rem 0 0; font-weight: 600; }
    .periode small { color: var(--muted); font-weight: 400; }
    .deux { display: grid; grid-template-columns: 1fr 1.3fr; gap: 1.2rem; }
    @media (max-width: 760px) { .deux { grid-template-columns: 1fr; } }
    h2 { font-size: .95rem; margin: 0 0 .5rem; text-transform: uppercase; letter-spacing: .03em; color: #0f2e2d; }
    table { width: 100%; border-collapse: collapse; font-size: .88rem; }
    th, td { padding: .35rem .45rem; border-bottom: 1px solid var(--line); text-align: right; font-variant-numeric: tabular-nums; }
    th:first-child, td:first-child { text-align: left; }
    .recus :is(th, td):nth-child(-n+4) { text-align: left; }
    thead th { font-size: .72rem; text-transform: uppercase; color: var(--muted); }
    tr.total td { font-weight: 800; border-top: 2px solid #0f2e2d; }
    tr.ko td { color: #b42318; font-weight: 700; }
    tr.annule td { color: #5f6d6a; text-decoration: line-through; }
    .detail { font-size: .8rem; color: var(--muted); margin: .4rem 0; }
    .chiffres { display: grid; grid-template-columns: repeat(3, 1fr); gap: .4rem; margin-top: .5rem; }
    .chiffres div { display: grid; padding: .45rem .55rem; border-radius: 8px; background: #f6f9f8; border: 1px solid var(--line); }
    .chiffres span { font-size: .72rem; color: var(--muted); }
    .chiffres .fort { background: #0f2e2d; color: #fff; }
    .chiffres .fort span { color: #cfe3df; }
    .bloc { margin-top: 1.1rem; }
    .bloc p { margin: 0; white-space: pre-line; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-top: 1.6rem; }
    .signatures div { display: grid; align-content: start; gap: .3rem; min-height: 7rem; padding-top: .5rem; border-top: 1px solid #0f2e2d; }
    .signatures span { font-size: .75rem; text-transform: uppercase; color: var(--muted); font-weight: 700; }
    .signatures img { max-height: 5rem; max-width: 100%; object-fit: contain; justify-self: start; }
    .vise { color: #14532d; font-weight: 700; margin: 0; }
    .comm { margin: 0; font-style: italic; color: var(--muted); }
    .attente { color: #754800; margin: 0; }
    @media print {
      .feuille { border: 0; box-shadow: none; padding: 0; }
      .pv { max-width: none; }
      .chiffres .fort { background: none; color: #0f2e2d; border: 2px solid #0f2e2d; }
      .chiffres .fort span { color: #4d625e; }
      table { font-size: 9.5pt; }
    }
  `],
})
export class PvClotureComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly route = inject(ActivatedRoute);
  readonly s = signal<SessionCaisse | null>(null);
  readonly erreur = signal('');
  readonly envoi = signal(false);
  readonly coupures = COUPURES;
  commentaire = '';
  private stylePage?: HTMLStyleElement;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.caisse.session(id).subscribe({
      next: s => {
        this.s.set(s);
        if (this.route.snapshot.queryParamMap.get('imprimer')) setTimeout(() => this.imprimer(), 400);
      },
      error: e => this.erreur.set(e.error?.detail ?? 'Procès-verbal introuvable.'),
    });
  }

  imprimer(): void {
    this.stylePage ??= document.head.appendChild(document.createElement('style'));
    this.stylePage.textContent = '@page { size: A4 portrait; margin: 12mm; }';
    window.print();
  }

  viser(): void {
    const s = this.s();
    if (!s || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.caisse.viserSession(s.id, this.commentaire.trim()).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => this.s.set(r),
      error: e => this.erreur.set(e.error?.detail ?? 'Visa impossible.'),
    });
  }

  libelleStatut(st: string): string { return st === 'VISEE' ? 'Visée par la direction' : st === 'CLOTUREE' ? 'Clôturée · à viser' : 'Caisse ouverte'; }
  mode(m: string): string { return MODES_REGLEMENT.find(x => x.cle === m)?.libelle ?? m; }
  n(v: number): string { return v.toLocaleString('fr-FR'); }
  fcfa(v: number): string { return `${(v ?? 0).toLocaleString('fr-FR')} FCFA`; }
  signe(v: number): string { return v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('fr-FR')} FCFA`; }
}
