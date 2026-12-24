import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { ParPortions } from '../shared/par-portions';
import { RelanceModaleComponent } from './relance-modale.component';
import {
  Filtre, LIBELLES_RESULTAT, LigneSuivi, Suivi, TableauMois, VaccinationService, VaccinPlanifie,
} from './vaccination.service';

type Onglet = 'suivi' | 'mois' | 'calendrier';
const FILTRES: {cle: Filtre; libelle: string; icone: string; aide: string}[] = [
  {cle: 'RETARD', libelle: 'En retard', icone: 'running_with_errors', aide: 'Dose attendue depuis plus de 4 semaines'},
  {cle: 'A_FAIRE', libelle: 'À vacciner maintenant', icone: 'vaccines', aide: 'Toutes les doses dues aujourd’hui, retards compris'},
  {cle: 'SEMAINE', libelle: 'Attendus cette semaine', icone: 'event_upcoming', aide: 'Doses prévues dans les 7 prochains jours'},
  {cle: 'PERDUS', libelle: 'Perdus de vue', icone: 'person_search', aide: 'Plus de 3 mois de retard : visite ou relais'},
  {cle: 'TOUS', libelle: 'Tous les enfants', icone: 'child_care', aide: 'Enfants de moins de 5 ans'},
  {cle: 'SORTIS', libelle: 'Sortis du suivi', icone: 'logout', aide: 'Déménagés ou décédés'},
];

/** Vaccination (PEV) : enfants à relancer, chiffres du mois pour le district, calendrier de la structure. */
@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, PiedDocumentComponent, DatePipe, FormsModule, MatIconModule, RouterLink, RelanceModaleComponent],
  template: `
<main class="ui-page vaccination">
  <header class="ui-heading no-print">
    <div>
      <h1>Vaccination des enfants</h1>
      <p>Calendrier du PEV, carnet de chaque enfant, enfants en retard à relancer et chiffres du mois pour le district.</p>
    </div>
  </header>

  <nav class="ui-onglets" role="tablist" aria-label="Rubriques de la vaccination">
    <button type="button" role="tab" [class.actif]="onglet() === 'suivi'" (click)="changer('suivi')"><mat-icon aria-hidden="true">campaign</mat-icon> Enfants à suivre</button>
    <button type="button" role="tab" [class.actif]="onglet() === 'mois'" (click)="changer('mois')"><mat-icon aria-hidden="true">insights</mat-icon> Chiffres du mois</button>
    <button type="button" role="tab" [class.actif]="onglet() === 'calendrier'" (click)="changer('calendrier')"><mat-icon aria-hidden="true">calendar_month</mat-icon> Calendrier vaccinal</button>
  </nav>
  @if (erreur()) { <p class="ui-alerte alerte" role="alert">{{ erreur() }}</p> }
  @if (message()) { <p class="succes" role="status">{{ message() }}</p> }

  @switch (onglet()) {
    @case ('suivi') {
      @if (suivi(); as s) {
        <section class="filtres-kpi" aria-label="Filtres">
          @for (f of filtres; track f.cle) {
            <button type="button" class="kpi" [class.actif]="filtre() === f.cle" [attr.data-cle]="f.cle" (click)="filtrer(f.cle)" [title]="f.aide">
              <mat-icon aria-hidden="true">{{ f.icone }}</mat-icon><span>{{ f.libelle }}</span><strong>{{ compte(s, f.cle) }}</strong>
            </button>
          }
        </section>
        <div class="barre-recherche">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input type="search" [(ngModel)]="recherche" (ngModelChange)="rechercher()" placeholder="Nom, nº de dossier, téléphone, nom du parent…" aria-label="Rechercher un enfant">
          <span class="muted">{{ s.complets }} enfant(s) complètement vacciné(s) sur {{ s.enfants }} suivis</span>
        </div>
        @if (!s.lignes.length) {
          <div class="ui-panel vide"><mat-icon aria-hidden="true">verified</mat-icon>
            <p>{{ filtre() === 'RETARD' ? 'Aucun enfant en retard. Bravo à l’équipe !' : 'Aucun enfant dans cette liste.' }}</p></div>
        } @else {
          <app-entete-document impression service="Service de vaccination" titre="Enfants à relancer" [numero]="libelleFiltre()" [precision]="combien(s)" />
          <div class="ui-panel liste data-table-scroll">
            <table>
              <thead><tr><th>Enfant</th><th>Âge</th><th>{{ filtre() === 'SEMAINE' ? 'Doses prévues' : 'Doses à rattraper' }}</th><th>Retard</th><th>Parent / téléphone</th><th>Dernière relance</th><th class="no-print"></th></tr></thead>
              <tbody>
                @for (l of portion.de(s.lignes); track l.enfant.id) {
                  <tr [class.grave]="l.retardJours > 90">
                    <td><a [routerLink]="['/vaccination/carnet', l.enfant.id]" class="nom">{{ l.enfant.nom }}</a><small>{{ l.enfant.dossier }}</small></td>
                    <td>{{ l.enfant.age }}</td>
                    <td><div class="puces">@for (d of l.doses; track d) { <span class="puce-dose">{{ d }}</span> } @empty { <span class="muted">—</span> }</div></td>
                    <td class="retard">{{ l.retardJours ? l.retardJours + ' j' : (l.prevueLe ? (l.prevueLe | date:'dd/MM') : '—') }}</td>
                    <td>{{ l.enfant.contact || '—' }}<small>{{ l.enfant.telephone || l.enfant.contactTelephone || 'pas de numéro' }}</small></td>
                    <td>@if (l.derniereRelance; as r) { {{ r.le | date:'dd/MM' }} · {{ libResultat[r.resultat] }}@if (r.rendezVous) { <small>RDV {{ r.rendezVous | date:'dd/MM' }}</small> } } @else { <span class="muted">jamais</span> }</td>
                    <td class="actions no-print">
                      @if (peutCreer()) { <button type="button" class="ui-button" (click)="relancer(l)"><mat-icon aria-hidden="true">campaign</mat-icon> Relancer</button> }
                      <a class="ui-button primary" [routerLink]="['/vaccination/carnet', l.enfant.id]"><mat-icon aria-hidden="true">menu_book</mat-icon> Carnet</a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (portion.reste(s.lignes); as reste) {
            <button type="button" class="ui-button no-print" (click)="portion.suite()"><mat-icon aria-hidden="true">expand_more</mat-icon> Afficher la suite ({{ reste }})</button>
          }
          @if ((s.trouves ?? 0) > s.lignes.length) { <p class="muted">{{ combien(s) }}. Pour en trouver un autre, tapez son nom ou son téléphone.</p> }
          <app-pied-document impression [signataires]="[{role: 'Agent de relance / relais communautaire'}, {role: 'Responsable de la vaccination', cachet: true}]" />
          <p class="no-print aide"><mat-icon aria-hidden="true">print</mat-icon> Imprimez cette liste pour l’agent de relance ou le relais communautaire.
            <button class="ui-button imprimable" type="button" (click)="imprimer()">Imprimer la liste</button></p>
        }
      } @else if (!erreur()) { <p class="muted">Chargement…</p> }
    }

    @case ('mois') {
      <div class="mois-barre">
        <label class="ui-field">Mois <input type="month" [(ngModel)]="mois" (ngModelChange)="chargerMois()" [max]="moisCourant"></label>
        <button class="ui-button imprimable no-print" type="button" (click)="imprimer()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
      </div>
      @if (tableau(); as t) {
        <app-entete-document impression service="Service de vaccination" titre="Rapport de vaccination" [numero]="libelleMois()" />
        <section class="indic">
          <div class="ui-panel"><span>Doses administrées</span><strong>{{ t.totalDoses }}</strong><small>{{ t.enfantsVaccines }} enfant(s)</small></div>
          <div class="ui-panel"><span>Complètement vaccinés</span><strong>{{ t.completementVaccines }}</strong><small>toutes les doses jusqu’à 9 mois</small></div>
          <div class="ui-panel" [class.alerte-kpi]="(t.abandonPenta1Penta3 ?? 0) > 10"><span>Abandon Penta 1 → 3</span><strong>{{ t.abandonPenta1Penta3 == null ? '—' : t.abandonPenta1Penta3 + ' %' }}</strong><small>objectif : moins de 10 %</small></div>
          <div class="ui-panel" [class.alerte-kpi]="(t.abandonPenta1RR1 ?? 0) > 10"><span>Abandon Penta 1 → RR 1</span><strong>{{ t.abandonPenta1RR1 == null ? '—' : t.abandonPenta1RR1 + ' %' }}</strong><small>objectif : moins de 10 %</small></div>
          <div class="ui-panel" [class.alerte-kpi]="t.mapi > 0"><span>MAPI notifiées</span><strong>{{ t.mapi }}</strong><small>manifestations après vaccination</small></div>
          <div class="ui-panel" [class.alerte-kpi]="t.enRetard > 0"><span>En retard aujourd’hui</span><strong>{{ t.enRetard }}</strong><small>dont {{ t.perdus }} perdu(s) de vue</small></div>
        </section>
        <div class="ui-panel liste data-table-scroll">
          <table class="chiffres">
            <thead><tr><th>Antigène</th><th>0-11 mois</th><th>12-23 mois</th><th>24 mois et +</th><th>Total</th></tr></thead>
            <tbody>
              @for (l of t.doses; track l.code) {
                <tr [class.zero]="!l.total"><td>{{ l.libelle }}</td><td>{{ l.moins12Mois }}</td><td>{{ l.de12a23Mois }}</td><td>{{ l.plus24Mois }}</td><td><b>{{ l.total }}</b></td></tr>
              }
            </tbody>
          </table>
        </div>
        <p class="aide">Doses faites dans la structure (poste fixe, stratégie avancée, équipe mobile), y compris les vaccins de naissance notés en salle d’accouchement.
          Les doses recopiées d’un carnet ne sont pas comptées. {{ t.dosesAvancee }} dose(s) en stratégie avancée ou mobile.</p>
        <app-pied-document impression [signataires]="[{role: 'Responsable de la vaccination'}, {role: 'La direction', cachet: true}]" />
      }
    }

    @case ('calendrier') {
      <p class="aide">Calendrier du Programme élargi de vaccination du Mali. @if (auth.isUserAdmin()) { Activez un vaccin introduit dans votre district
        (paludisme R21, hépatite B de naissance) ou adaptez un âge : les doses déjà faites ne changent pas. }</p>
      <div class="ui-panel liste data-table-scroll">
        <table>
          <thead><tr><th>Âge</th><th>Vaccin</th><th>Protège contre</th><th>Voie · site</th><th>Délai après la dose précédente</th><th>Actif</th></tr></thead>
          <tbody>
            @for (v of calendrier(); track v.id) {
              <tr [class.inactif]="!v.actif">
                <td><b>{{ age(v.ageJours) }}</b>@if (v.ageMaxJours) { <small>jusqu’à {{ age(v.ageMaxJours) }}</small> }</td>
                <td>{{ v.libelle }}@if (v.remarque) { <small>{{ v.remarque }}</small> }</td>
                <td>{{ v.maladies }}</td>
                <td>{{ v.voie }}<small>{{ v.site }}</small></td>
                <td>{{ v.intervalleMinJours ? v.intervalleMinJours + ' jours' : '—' }}</td>
                <td>@if (auth.isUserAdmin()) {
                    <label class="interrupteur"><input type="checkbox" [checked]="v.actif" (change)="basculer(v)"><span></span></label>
                  } @else { {{ v.actif ? 'Oui' : 'Non' }} }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  }
</main>
<app-relance-vaccination [enfant]="relanceDe()?.enfant ?? null" [doses]="relanceDe()?.doses ?? []" (fermee)="relanceDe.set(null)" (faite)="relanceFaite($event)" />`,
  styles: [`
    @media print { .ui-heading, .ui-onglets, .filtres-kpi, .barre-recherche, .mois-barre, .succes { display: none !important; }
      .liste { border: 0; padding: 0; } app-pied-document { --hauteur-signature: 5.4rem; } .liste th, .liste td { padding: .13rem .4rem; font-size: 8.8pt; } .indic > .ui-panel { padding: .4rem .6rem; } }
    .indic > .ui-panel { margin-top: 0; }
    .filtres-kpi { display: grid; grid-template-columns: repeat(6, 1fr); gap: .5rem; margin-bottom: .8rem; }
    @media (max-width: 1100px) { .filtres-kpi { grid-template-columns: repeat(3, 1fr); } }
    .kpi { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: .5rem; text-align: left; padding: .7rem .8rem;
      border: 1px solid var(--line); border-radius: 12px; background: #fff; cursor: pointer; font: inherit; }
    .kpi mat-icon { grid-row: span 2; color: var(--accent); align-self: center; }
    .kpi span { font-size: .82rem; color: var(--muted); }
    .kpi strong { font: 700 1.4rem var(--title-font); }
    .kpi.actif { border-color: var(--accent); box-shadow: inset 0 0 0 1.5px var(--accent); background: var(--accent-soft); }
    .kpi[data-cle="RETARD"] mat-icon, .kpi[data-cle="PERDUS"] mat-icon { color: #b42318; }
    .barre-recherche { display: flex; align-items: center; gap: .5rem; padding: .3rem .8rem; border: 1px solid var(--control-line); border-radius: 12px; background: #fff; margin-bottom: .8rem; }
    .barre-recherche input { flex: 1; border: 0; min-height: 40px; font: inherit; outline: none; }
    .barre-recherche mat-icon { flex: none; }
    @media (max-width: 640px) { .barre-recherche { flex-wrap: wrap; } .barre-recherche input { min-width: 0; } .barre-recherche .muted { flex-basis: 100%; padding-bottom: .3rem; } }
    .liste { padding: 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: .6rem .75rem; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
    thead th { font-size: .76rem; text-transform: uppercase; color: var(--muted); background: var(--surface-muted); }
    td small { display: block; color: var(--muted); font-size: .8rem; }
    .nom { font-weight: 700; color: var(--ink); }
    .puces { display: flex; flex-wrap: wrap; gap: .25rem; }
    .puce-dose { padding: .15rem .5rem; border-radius: 100px; background: #fff1f0; color: #8f1d2c; font-size: .8rem; font-weight: 600; white-space: nowrap; }
    .retard { font-weight: 700; color: #b45309; white-space: nowrap; }
    tr.grave .retard { color: #b42318; }
    .actions { display: flex; gap: .35rem; justify-content: flex-end; flex-wrap: wrap; }
    .vide { text-align: center; color: var(--muted); }
    .vide mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; color: #16a34a; }
    .aide { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; color: var(--muted); font-size: .88rem; }
    .alerte { color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; }
    .succes { color: #14532d; background: #e7f7ee; border-radius: 10px; padding: .6rem .8rem; }
    .mois-barre { display: flex; align-items: end; gap: 1rem; margin-bottom: 1rem; }
    .mois-barre input { min-height: 42px; padding: .4rem .6rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .indic { display: grid; grid-template-columns: repeat(6, 1fr); gap: .6rem; margin-bottom: 1rem; }
    @media (max-width: 1100px) { .indic { grid-template-columns: repeat(3, 1fr); } }
    .indic div { display: grid; gap: .1rem; }
    .indic span { font-size: .82rem; color: var(--muted); }
    .indic strong { font: 700 1.5rem var(--title-font); }
    .indic small { color: var(--muted); font-size: .78rem; }
    .indic .alerte-kpi { border-color: #fed7aa; background: #fff7ed; }
    .chiffres td:not(:first-child), .chiffres th:not(:first-child) { text-align: right; font-variant-numeric: tabular-nums; }
    tr.zero td { color: #98a2a0; }
    tr.inactif td { color: #98a2a0; }
    .interrupteur { position: relative; display: inline-block; width: 2.6rem; height: 1.4rem; }
    .interrupteur input { opacity: 0; width: 0; height: 0; }
    .interrupteur span { position: absolute; inset: 0; border-radius: 100px; background: #cbd5d3; cursor: pointer; transition: .2s; }
    .interrupteur span::before { content: ''; position: absolute; width: 1rem; height: 1rem; left: .2rem; top: .2rem; border-radius: 50%; background: #fff; transition: .2s; }
    .interrupteur input:checked + span { background: var(--accent); }
    .interrupteur input:checked + span::before { transform: translateX(1.2rem); }
    .interrupteur input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 2px; }
  `],
})
export class VaccinationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(VaccinationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly filtres = FILTRES;
  readonly libResultat = LIBELLES_RESULTAT;
  readonly onglet = signal<Onglet>('suivi');
  readonly filtre = signal<Filtre>('RETARD');
  readonly suivi = signal<Suivi | null>(null);
  readonly portion = new ParPortions();
  readonly tableau = signal<TableauMois | null>(null);
  readonly calendrier = signal<VaccinPlanifie[]>([]);
  readonly erreur = signal('');
  readonly message = signal('');
  readonly relanceDe = signal<LigneSuivi | null>(null);
  readonly moisCourant = new Date().toISOString().slice(0, 7);
  mois = this.moisCourant;
  recherche = '';
  private minuterie?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(p => {
      const o = p.get('onglet');
      this.onglet.set(o === 'mois' || o === 'calendrier' ? o : 'suivi');
      const f = p.get('filtre') as Filtre | null;
      if (f && FILTRES.some(x => x.cle === f)) this.filtre.set(f);
      this.portion.debut();
      this.charger();
    });
  }

  peutCreer(): boolean { return this.auth.isUserAdmin() || this.auth.hasPermission('VACCINATION.CREATE'); }

  /** Au-delà de 500 enfants, la liste montre les plus en retard et le dit. */
  combien(s: Suivi): string { return (s.trouves ?? 0) > s.lignes.length ? `${s.lignes.length} enfants affichés sur ${s.trouves}` : `${s.lignes.length} enfant(s)`; }

  changer(o: Onglet): void { void this.router.navigate([], {queryParams: {onglet: o === 'suivi' ? null : o}, queryParamsHandling: 'merge'}); }
  libelleFiltre(): string { return FILTRES.find(f => f.cle === this.filtre())?.libelle ?? ''; }
  libelleMois(): string { return new Date(this.mois + '-15').toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'}); }
  filtrer(f: Filtre): void { void this.router.navigate([], {queryParams: {filtre: f === 'RETARD' ? null : f}, queryParamsHandling: 'merge'}); }

  charger(): void {
    this.erreur.set('');
    if (this.onglet() === 'suivi') this.chargerSuivi();
    else if (this.onglet() === 'mois') this.chargerMois();
    else this.api.calendrier().subscribe({next: c => this.calendrier.set(c), error: e => this.erreur.set(e.error?.detail ?? 'Calendrier indisponible.')});
  }

  chargerSuivi(): void {
    this.api.suivi(this.filtre(), this.recherche.trim()).subscribe({
      next: s => this.suivi.set(s), error: e => this.erreur.set(e.error?.detail ?? 'Impossible de charger les enfants.'),
    });
  }
  rechercher(): void { clearTimeout(this.minuterie); this.minuterie = setTimeout(() => { this.portion.debut(); this.chargerSuivi(); }, 300); }

  chargerMois(): void {
    this.api.tableau(this.mois).subscribe({next: t => this.tableau.set(t), error: e => this.erreur.set(e.error?.detail ?? 'Chiffres indisponibles.')});
  }

  compte(s: Suivi, f: Filtre): number {
    return {RETARD: s.enRetard, A_FAIRE: s.aFaire, SEMAINE: s.semaine, PERDUS: s.perdus, TOUS: s.enfants, SORTIS: s.sortis}[f];
  }

  relancer(l: LigneSuivi): void { this.relanceDe.set(l); }
  relanceFaite(c: unknown = true): void {
    this.relanceDe.set(null);
    this.message.set(c ? 'Relance enregistrée.' : 'Relance gardée hors connexion : elle partira au retour du réseau.');
    if (c) this.chargerSuivi();
  }

  basculer(v: VaccinPlanifie): void {
    this.api.regler(v.id, {actif: !v.actif}).subscribe({
      next: r => this.calendrier.update(l => l.map(x => x.id === r.id ? r : x)),
      error: e => this.erreur.set(e.error?.detail ?? 'Modification impossible.'),
    });
  }

  age(jours: number): string {
    if (jours === 0) return 'Naissance';
    if (jours < 120 && jours % 7 === 0) return `${jours / 7} semaines`;
    const mois = Math.round(jours / 30.44);
    return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
  }

  imprimer(): void { window.print(); }
}
