import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { CaisseCentraleService, SessionCaisse } from '../service/caisse-centrale.service';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { ModaleComponent } from '../shared/modale.component';
import { SignatureComponent } from '../shared/signature.component';

type Etape = 'especes' | 'electronique' | 'ecarts' | 'signature';
const ETAPES: {cle: Etape; libelle: string}[] = [
  {cle: 'especes', libelle: 'Billets et pièces'}, {cle: 'electronique', libelle: 'Paiements électroniques'},
  {cle: 'ecarts', libelle: 'Contrôle des écarts'}, {cle: 'signature', libelle: 'Signature'},
];

/**
 * Clôture de caisse en quatre étapes, selon les règles de contrôle interne :
 *  1. comptage « à l'aveugle » des billets et pièces (le montant attendu n'est montré qu'après) ;
 *  2. déclaration des paiements électroniques d'après les relevés (SMS des opérateurs, tickets du terminal, avis) ;
 *  3. comparaison avec ce que le logiciel attend, explication obligatoire de tout écart, fond laissé pour demain ;
 *  4. signature du caissier. Le procès-verbal est ensuite visé par la direction.
 */
@Component({
  selector: 'app-cloture-caisse',
  standalone: true,
  imports: [ModaleComponent, FormsModule, MatIconModule, SignatureComponent, DatePipe],
  template: `
<app-modale [ouverte]="!!session()" [titre]="termine() ? 'Caisse clôturée' : 'Clôturer ma caisse'"
            [sousTitre]="sousTitre()" [icone]="termine() ? 'task_alt' : 'lock_clock'" largeur="58rem" [occupee]="envoi()" (fermee)="fermer()">
  @if (termine(); as s) {
    <div class="fin" [class.ecart]="s.ecartEspeces !== 0 || s.ecartElectronique !== 0">
      <mat-icon aria-hidden="true">{{ s.ecartEspeces === 0 && s.ecartElectronique === 0 ? 'verified' : 'report' }}</mat-icon>
      <div>
        <strong>{{ s.ecartEspeces === 0 && s.ecartElectronique === 0 ? 'Caisse juste : aucun écart.' : 'Clôture enregistrée avec un écart de ' + signe(s.ecartEspeces + s.ecartElectronique) + '.' }}</strong>
        <p>À remettre à la direction : <b>{{ fcfa(s.versement) }}</b> en espèces. Fond laissé dans le tiroir : {{ fcfa(s.fondLaisse) }}.</p>
        <p>La direction doit maintenant viser cette clôture. Les reçus de cette session ne peuvent plus être annulés que par elle.</p>
      </div>
    </div>
  } @else if (bloquee()) {
    <p class="alerte" role="alert"><mat-icon aria-hidden="true">cloud_off</mat-icon>
      <span>@if (hl.paiementsEnAttente()) { {{ hl.paiementsEnAttente() }} paiement(s) reçu(s) pendant la coupure ne sont pas encore envoyés. }
        La caisse se clôture une fois le réseau revenu et tout envoyé : sinon les totaux seraient faux.</span></p>
  } @else if (session(); as s) {
    <ol class="etapes" aria-label="Étapes de la clôture">
      @for (e of etapes; track e.cle; let i = $index) {
        <li [class.fait]="rang() > i" [class.actuelle]="rang() === i"><span>{{ rang() > i ? '✓' : i + 1 }}</span>{{ e.libelle }}</li>
      }
    </ol>

    @if (erreur()) { <p class="alerte" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }

    @switch (etape()) {
      @case ('especes') {
        <p class="consigne"><mat-icon aria-hidden="true">visibility_off</mat-icon>Comptez tout ce qui est dans le tiroir, fond de caisse compris.
          Le montant attendu ne s’affiche qu’après le comptage : c’est la règle du comptage à l’aveugle.</p>
        <div class="billetage">
          <div class="colonne">
            <h3><mat-icon aria-hidden="true">payments</mat-icon>Billets</h3>
            @for (c of billets(); track c.cle) {
              <div class="coupure">
                <span class="valeur billet">{{ nombre(c.valeur) }}</span>
                <div class="compteur">
                  <button type="button" (click)="ajuster(c.cle, -1)" [attr.aria-label]="'Un billet de ' + c.valeur + ' en moins'">−</button>
                  <input type="number" min="0" step="1" inputmode="numeric" [ngModel]="quantites()[c.cle] || null" (ngModelChange)="fixer(c.cle, $event)"
                         [attr.aria-label]="'Nombre de billets de ' + c.valeur" placeholder="0">
                  <button type="button" (click)="ajuster(c.cle, 1)" [attr.aria-label]="'Un billet de ' + c.valeur + ' en plus'">+</button>
                </div>
                <span class="sous-total">{{ fcfa((quantites()[c.cle] || 0) * c.valeur) }}</span>
              </div>
            }
          </div>
          <div class="colonne">
            <h3><mat-icon aria-hidden="true">toll</mat-icon>Pièces</h3>
            @for (c of pieces(); track c.cle) {
              <div class="coupure">
                <span class="valeur piece">{{ nombre(c.valeur) }}</span>
                <div class="compteur">
                  <button type="button" (click)="ajuster(c.cle, -1)" [attr.aria-label]="'Une pièce de ' + c.valeur + ' en moins'">−</button>
                  <input type="number" min="0" step="1" inputmode="numeric" [ngModel]="quantites()[c.cle] || null" (ngModelChange)="fixer(c.cle, $event)"
                         [attr.aria-label]="'Nombre de pièces de ' + c.valeur" placeholder="0">
                  <button type="button" (click)="ajuster(c.cle, 1)" [attr.aria-label]="'Une pièce de ' + c.valeur + ' en plus'">+</button>
                </div>
                <span class="sous-total">{{ fcfa((quantites()[c.cle] || 0) * c.valeur) }}</span>
              </div>
            }
          </div>
        </div>
        <div class="total-compte"><span>Total compté dans le tiroir</span><strong>{{ fcfa(especes()) }}</strong>
          <small>{{ nbBillets() }} billet(s) · {{ nbPieces() }} pièce(s)</small></div>
      }
      @case ('electronique') {
        <p class="consigne"><mat-icon aria-hidden="true">receipt_long</mat-icon>Additionnez les paiements reçus d’après vos relevés :
          SMS de confirmation des opérateurs, tickets du terminal de carte, avis de virement. Saisissez 0 s’il n’y en a pas.</p>
        <div class="declarations">
          <label class="ui-field"><span><mat-icon aria-hidden="true">smartphone</mat-icon>Mobile Money (Orange, Moov, Wave…)</span>
            <input type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="mobile" placeholder="0"></label>
          <label class="ui-field"><span><mat-icon aria-hidden="true">credit_card</mat-icon>Carte bancaire (total des tickets du terminal)</span>
            <input type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="carte" placeholder="0"></label>
          <label class="ui-field"><span><mat-icon aria-hidden="true">account_balance</mat-icon>Virements et chèques</span>
            <input type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="virement" placeholder="0"></label>
        </div>
      }
      @case ('ecarts') {
        <table class="controle">
          <thead><tr><th></th><th>Attendu</th><th>Compté / déclaré</th><th>Écart</th></tr></thead>
          <tbody>
            <tr [class.ko]="ecartEspeces() !== 0"><th>Espèces <small>fond {{ fcfa(s.fondInitial) }} + encaissé {{ fcfa(s.encaisse.especes + s.encaisse.directs) }}@if (s.encaisse.sorties) { − sorties {{ fcfa(s.encaisse.sorties) }} }</small></th>
              <td>{{ fcfa(s.attenduEspeces) }}</td><td>{{ fcfa(especes()) }}</td><td class="ecart">{{ signe(ecartEspeces()) }}</td></tr>
            <tr [class.ko]="num(mobile) !== s.encaisse.mobile"><th>Mobile Money</th><td>{{ fcfa(s.encaisse.mobile) }}</td><td>{{ fcfa(num(mobile)) }}</td><td class="ecart">{{ signe(num(mobile) - s.encaisse.mobile) }}</td></tr>
            <tr [class.ko]="num(carte) !== s.encaisse.carte"><th>Carte</th><td>{{ fcfa(s.encaisse.carte) }}</td><td>{{ fcfa(num(carte)) }}</td><td class="ecart">{{ signe(num(carte) - s.encaisse.carte) }}</td></tr>
            <tr [class.ko]="num(virement) !== s.encaisse.virement"><th>Virement</th><td>{{ fcfa(s.encaisse.virement) }}</td><td>{{ fcfa(num(virement)) }}</td><td class="ecart">{{ signe(num(virement) - s.encaisse.virement) }}</td></tr>
          </tbody>
        </table>
        @if (aEcart()) {
          <div class="verdict ko"><mat-icon aria-hidden="true">report</mat-icon>
            <div><strong>{{ ecartEspeces() < 0 ? 'Il manque ' + fcfa(-ecartEspeces()) + ' en espèces.' : ecartEspeces() > 0 ? 'Il y a ' + fcfa(ecartEspeces()) + ' de trop en espèces.' : 'Les paiements électroniques ne correspondent pas.' }}</strong>
              <p>Recomptez d’abord (bouton « Précédent »). Si l’écart demeure, expliquez-le : il sera signalé à la direction.</p></div></div>
          <label class="ui-field">Explication de l’écart <small>(obligatoire)</small>
            <textarea rows="3" [(ngModel)]="justification" maxlength="1000" placeholder="Ex. Monnaie rendue en trop au patient KY-2026-00012, erreur de saisie du mode…"></textarea></label>
        } @else {
          <div class="verdict ok"><mat-icon aria-hidden="true">verified</mat-icon><div><strong>Caisse juste : aucun écart.</strong>
            <p>{{ s.encaisse.recus }} reçu(s) dans cette session@if (s.encaisse.annules) { , {{ s.encaisse.annules }} annulé(s) }.</p></div></div>
          <label class="ui-field">Remarque <small>(facultatif)</small>
            <textarea rows="2" [(ngModel)]="justification" maxlength="1000"></textarea></label>
        }
        <div class="fond">
          <label class="ui-field">Fond laissé dans le tiroir pour la prochaine session
            <input type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="fondLaisse"></label>
          <div class="versement"><span>À remettre à la direction</span><strong>{{ fcfa(versement()) }}</strong></div>
        </div>
      }
      @case ('signature') {
        <div class="recap">
          <div><span>Espèces comptées</span><b>{{ fcfa(especes()) }}</b></div>
          <div><span>Électronique déclaré</span><b>{{ fcfa(num(mobile) + num(carte) + num(virement)) }}</b></div>
          <div [class.ko]="aEcart()"><span>Écart total</span><b>{{ signe(ecartTotal()) }}</b></div>
          <div><span>Versement</span><b>{{ fcfa(versement()) }}</b></div>
        </div>
        <p class="consigne"><mat-icon aria-hidden="true">draw</mat-icon>En signant, je certifie l’exactitude de ce comptage. Après la clôture, les reçus de
          cette session ne pourront plus être annulés que par la direction.</p>
        <app-signature libelle="Signature du caissier" (signee)="signature = $event" />
        <p class="petit">Session ouverte le {{ s.ouverteLe | date:'dd/MM/yyyy à HH:mm' }} par {{ s.caissier }}.</p>
      }
    }
  }
  <ng-container actions>
    @if (termine(); as s) {
      <button class="ui-button" type="button" (click)="imprimer(s.id)"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le procès-verbal</button>
      <button class="ui-button primary" type="button" (click)="fermer()"><mat-icon aria-hidden="true">check</mat-icon> Terminé</button>
    } @else if (bloquee()) {
      <button class="ui-button" type="button" (click)="fermer()">Fermer</button>
    } @else {
      @if (rang() > 0) { <button class="ui-button" type="button" (click)="precedent()" [disabled]="envoi()"><mat-icon aria-hidden="true">arrow_back</mat-icon> Précédent</button> }
      <span class="espace"></span>
      @if (etape() !== 'signature') {
        <button class="ui-button primary" type="button" (click)="suivant()">Suivant <mat-icon aria-hidden="true">arrow_forward</mat-icon></button>
      } @else {
        <button class="ui-button primary" type="button" (click)="cloturer()" [disabled]="envoi() || !signature">
          <mat-icon aria-hidden="true">lock</mat-icon>{{ envoi() ? 'Clôture…' : 'Clôturer la caisse' }}</button>
      }
    }
  </ng-container>
</app-modale>`,
  styles: [`
    .etapes { display: grid; grid-template-columns: repeat(4, 1fr); gap: .4rem; list-style: none; padding: 0; margin: 0 0 1rem; counter-reset: e; }
    .etapes li { display: flex; align-items: center; gap: .45rem; padding: .5rem .6rem; border-radius: 10px; background: #f1f5f4; color: var(--muted); font-size: .84rem; font-weight: 600; }
    .etapes li span { display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: #dfe8e6; flex: none; font-size: .8rem; }
    .etapes li.actuelle { background: var(--accent-soft); color: #14564e; box-shadow: inset 0 0 0 1.5px var(--accent); }
    .etapes li.actuelle span { background: var(--accent); color: #fff; }
    .etapes li.fait span { background: #16a34a; color: #fff; }
    @media (max-width: 640px) { .etapes { grid-template-columns: 1fr 1fr; } }
    .consigne { display: flex; gap: .5rem; align-items: flex-start; background: #f6f9f8; border-radius: 10px; padding: .65rem .8rem; color: var(--muted); margin: 0 0 1rem; font-size: .9rem; }
    .consigne mat-icon { color: var(--accent); flex: none; }
    .billetage { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    @media (max-width: 720px) { .billetage { grid-template-columns: 1fr; } }
    .colonne h3 { display: flex; gap: .4rem; align-items: center; margin: 0 0 .5rem; font-size: 1rem; }
    .coupure { display: grid; grid-template-columns: 5.2rem auto 1fr; gap: .6rem; align-items: center; padding: .3rem 0; border-bottom: 1px dashed var(--line); }
    .valeur { display: grid; place-items: center; height: 2.2rem; border-radius: 6px; font-weight: 800; font-size: .9rem; }
    .valeur.billet { background: linear-gradient(135deg, #e8f3ee, #d3e9df); border: 1px solid #9fcbb8; color: #14564e; }
    .valeur.piece { width: 2.4rem; height: 2.4rem; border-radius: 50%; justify-self: center; background: radial-gradient(circle at 35% 35%, #fff6d8, #e5c56c);
      border: 1px solid #c9a646; color: #6b5212; font-size: .78rem; }
    .compteur { display: flex; align-items: center; border: 1px solid var(--control-line); border-radius: 8px; overflow: hidden; }
    .compteur button { width: 2.1rem; height: 2.3rem; border: 0; background: #f1f5f4; cursor: pointer; font-size: 1.1rem; font-weight: 700; color: var(--ink); }
    .compteur button:hover { background: #e2ecea; }
    .compteur input { width: 3.6rem; height: 2.3rem; border: 0; text-align: center; font: inherit; font-weight: 700; -moz-appearance: textfield; }
    .compteur input::-webkit-inner-spin-button { -webkit-appearance: none; }
    .sous-total { text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
    .total-compte { display: flex; align-items: baseline; gap: .8rem; flex-wrap: wrap; margin-top: 1rem; padding: .9rem 1rem; border-radius: 12px; background: #0f2e2d; color: #fff; }
    .total-compte span { opacity: .8; }
    .total-compte strong { font: 700 1.6rem var(--title-font); margin-left: auto; }
    .total-compte small { width: 100%; text-align: right; opacity: .7; }
    .declarations { display: grid; gap: .8rem; max-width: 34rem; }
    .declarations span { display: flex; gap: .4rem; align-items: center; }
    .declarations input, .fond input, textarea { min-height: 42px; padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .controle { width: 100%; border-collapse: collapse; margin-bottom: .9rem; }
    .controle th, .controle td { padding: .55rem .6rem; border-bottom: 1px solid var(--line); text-align: right; font-variant-numeric: tabular-nums; }
    .controle thead th { font-size: .78rem; text-transform: uppercase; color: var(--muted); }
    .controle tbody th { text-align: left; font-weight: 600; }
    .controle tbody th small { display: block; font-weight: 400; color: var(--muted); font-size: .78rem; }
    .controle .ecart { font-weight: 700; color: #146c43; }
    .controle tr.ko .ecart { color: #b42318; }
    .controle tr.ko { background: #fff5f5; }
    .verdict { display: flex; gap: .6rem; padding: .8rem 1rem; border-radius: 12px; margin-bottom: .8rem; }
    .verdict p { margin: .2rem 0 0; }
    .verdict.ok { background: #e7f7ee; border: 1px solid #b6e3c8; color: #14532d; }
    .verdict.ko { background: #fff1f0; border: 1px solid #f5c2bd; color: #7a1c14; }
    .verdict mat-icon { flex: none; }
    .fond { display: grid; grid-template-columns: 1fr auto; gap: 1rem; align-items: end; margin-top: .9rem; }
    .versement { display: grid; text-align: right; padding: .5rem .9rem; border-radius: 10px; background: var(--accent-soft); }
    .versement span { font-size: .8rem; color: var(--muted); }
    .versement strong { font: 700 1.25rem var(--title-font); color: #14564e; }
    .recap { display: grid; grid-template-columns: repeat(4, 1fr); gap: .5rem; margin-bottom: .9rem; }
    @media (max-width: 640px) { .recap { grid-template-columns: 1fr 1fr; } }
    .recap div { display: grid; padding: .6rem .7rem; border-radius: 10px; background: #f6f9f8; border: 1px solid var(--line); }
    .recap div.ko { background: #fff1f0; border-color: #f5c2bd; }
    .recap span { font-size: .78rem; color: var(--muted); }
    .recap b { font-size: 1.05rem; }
    .petit { color: var(--muted); font-size: .82rem; margin: .5rem 0 0; }
    .alerte { display: flex; gap: .45rem; align-items: center; color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; margin: 0 0 .8rem; }
    .fin { display: flex; gap: .8rem; padding: 1rem 1.1rem; border-radius: 14px; background: #e7f7ee; border: 1px solid #b6e3c8; color: #14532d; }
    .fin.ecart { background: #fff7ed; border-color: #fed7aa; color: #7c2d12; }
    .fin mat-icon { font-size: 2rem; width: 2rem; height: 2rem; flex: none; }
    .fin p { margin: .35rem 0 0; }
    .espace { flex: 1; }
  `],
})
export class ClotureCaisseComponent {
  readonly hl = inject(HorsLigneService);
  /** Des paiements en espèces attendent encore sur ce poste : clôturer maintenant fausserait les totaux. */
  readonly bloquee = computed(() => !this.hl.enLigne() || this.hl.paiementsEnAttente() > 0);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly router = inject(Router);
  readonly session = input<SessionCaisse | null>(null);
  readonly coupures = input<Record<string, number>>({});
  readonly fermee = output<void>();
  readonly cloturee = output<SessionCaisse>();

  readonly etapes = ETAPES;
  readonly etape = signal<Etape>('especes');
  readonly rang = computed(() => ETAPES.findIndex(e => e.cle === this.etape()));
  readonly quantites = signal<Record<string, number>>({});
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly termine = signal<SessionCaisse | null>(null);
  mobile: number | null = null;
  carte: number | null = null;
  virement: number | null = null;
  justification = '';
  fondLaisse: number | null = null;
  signature = '';
  private readonly version = signal(0);

  readonly billets = computed(() => Object.entries(this.coupures()).filter(([k]) => k.startsWith('B')).map(([cle, valeur]) => ({cle, valeur})));
  readonly pieces = computed(() => Object.entries(this.coupures()).filter(([k]) => k.startsWith('P')).map(([cle, valeur]) => ({cle, valeur})));
  readonly especes = computed(() => Object.entries(this.quantites()).reduce((t, [k, n]) => t + (this.coupures()[k] ?? 0) * (n || 0), 0));
  readonly nbBillets = computed(() => Object.entries(this.quantites()).filter(([k]) => k.startsWith('B')).reduce((t, [, n]) => t + (n || 0), 0));
  readonly nbPieces = computed(() => Object.entries(this.quantites()).filter(([k]) => k.startsWith('P')).reduce((t, [, n]) => t + (n || 0), 0));
  readonly ecartEspeces = computed(() => this.especes() - (this.session()?.attenduEspeces ?? 0));

  constructor() {
    effect(() => {
      const s = this.session();
      if (!s) return;
      this.etape.set('especes');
      this.quantites.set({});
      this.mobile = this.carte = this.virement = null;
      this.justification = '';
      this.fondLaisse = s.fondInitial;
      this.signature = '';
      this.erreur.set('');
      this.termine.set(null);
    });
  }

  sousTitre(): string {
    const s = this.termine() ?? this.session();
    if (!s) return '';
    return `${s.caissier} · ouverte le ${new Date(s.ouverteLe).toLocaleString('fr-FR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'})}`;
  }

  num(v: number | null | undefined): number { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  ecartElectronique(): number {
    const s = this.session();
    return s ? (this.num(this.mobile) - s.encaisse.mobile) + (this.num(this.carte) - s.encaisse.carte) + (this.num(this.virement) - s.encaisse.virement) : 0;
  }
  ecartTotal(): number { return this.ecartEspeces() + this.ecartElectronique(); }
  aEcart(): boolean {
    const s = this.session();
    return !!s && (this.ecartEspeces() !== 0 || this.num(this.mobile) !== s.encaisse.mobile || this.num(this.carte) !== s.encaisse.carte
      || this.num(this.virement) !== s.encaisse.virement);
  }
  versement(): number { return Math.max(0, this.especes() - this.num(this.fondLaisse)); }

  fixer(cle: string, v: unknown): void {
    const n = Math.max(0, Math.min(100000, Math.floor(Number(v) || 0)));
    this.quantites.update(q => ({...q, [cle]: n}));
  }
  ajuster(cle: string, d: number): void { this.fixer(cle, (this.quantites()[cle] || 0) + d); }

  suivant(): void {
    this.erreur.set('');
    if (this.etape() === 'especes') {
      if (this.especes() === 0 && !confirm('Aucun billet ni pièce compté. Le tiroir est-il vraiment vide ?')) return;
      this.etape.set('electronique');
    } else if (this.etape() === 'electronique') {
      this.etape.set('ecarts');
    } else if (this.etape() === 'ecarts') {
      if (this.aEcart() && this.justification.trim().length < 10) { this.erreur.set('Expliquez l’écart (10 caractères au moins) avant de continuer.'); return; }
      if (this.num(this.fondLaisse) > this.especes()) { this.erreur.set('Le fond laissé dépasse les espèces comptées.'); return; }
      this.etape.set('signature');
    }
  }
  precedent(): void { this.erreur.set(''); const i = this.rang(); if (i > 0) this.etape.set(ETAPES[i - 1].cle); }

  cloturer(): void {
    const s = this.session();
    if (!s || !this.signature || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.caisse.cloturerSession(s.id, {
      billetage: this.quantites(), mobileDeclare: this.num(this.mobile), carteDeclare: this.num(this.carte), virementDeclare: this.num(this.virement),
      justification: this.justification.trim(), fondLaisse: this.num(this.fondLaisse), signature: this.signature,
    }).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => { this.termine.set(r); this.cloturee.emit(r); },
      error: e => this.erreur.set(e.error?.detail ?? 'La clôture a échoué. Réessayez.'),
    });
  }

  imprimer(id: number): void { void this.router.navigate(['/caisse/clotures', id], {queryParams: {imprimer: 1}}); }
  fermer(): void { if (!this.envoi()) this.fermee.emit(); }

  nombre(n: number): string { return n.toLocaleString('fr-FR'); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  signe(n: number): string { return n === 0 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')} FCFA`; }
}
