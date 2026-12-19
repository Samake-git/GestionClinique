import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ModaleComponent } from '../shared/modale.component';
import { RelanceModaleComponent } from './relance-modale.component';
import {
  Carnet, EntreeCarnet, LIBELLES_MOYEN, LIBELLES_RESULTAT, LIBELLES_STRATEGIE, Strategie, VaccinationService,
} from './vaccination.service';

const STATUTS: Record<string, {libelle: string; icone: string}> = {
  FAIT: {libelle: 'Fait', icone: 'check_circle'},
  A_FAIRE: {libelle: 'À faire', icone: 'vaccines'},
  EN_RETARD: {libelle: 'En retard', icone: 'running_with_errors'},
  A_VENIR: {libelle: 'À venir', icone: 'schedule'},
  HORS_DELAI: {libelle: 'Hors délai', icone: 'block'},
};

/** Carnet de vaccination d'un enfant : chaque dose du calendrier avec son état, enregistrement des doses, relances, carte imprimable. */
@Component({
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, RouterLink, CalendrierComponent, ModaleComponent, RelanceModaleComponent],
  host: {class: 'report-page'},
  template: `
<main class="ui-page carnet">
  <div class="barre no-print">
    <a class="ui-button" routerLink="/vaccination"><mat-icon aria-hidden="true">arrow_back</mat-icon> Enfants à suivre</a>
    <span class="espace"></span>
    @if (c(); as c) {
      @if (peutCreer() && (c.enRetard || c.aFaire)) {
        <button class="ui-button" type="button" (click)="relanceOuverte.set(true)"><mat-icon aria-hidden="true">campaign</mat-icon> Relancer la famille</button>
      }
      <button class="ui-button imprimable" type="button" (click)="imprimer()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer la carte</button>
    }
  </div>
  @if (erreur()) { <p class="alerte" role="alert">{{ erreur() }}</p> }
  @if (message()) { <p class="succes" role="status">{{ message() }}</p> }

  @if (c(); as c) {
    <section class="identite ui-panel">
      <div class="avatar" aria-hidden="true"><mat-icon>child_care</mat-icon></div>
      <div class="qui">
        <h1>{{ c.enfant.nom }}</h1>
        <p>{{ c.enfant.dossier }} · {{ c.enfant.sexe === 'Femme' ? 'Fille' : c.enfant.sexe === 'Homme' ? 'Garçon' : '' }} ·
          @if (c.enfant.naissance) { né(e) le {{ c.enfant.naissance | date:'dd/MM/yyyy' }}@if (c.enfant.naissanceEstimee) { (estimée) } · {{ c.enfant.age }} }
          @else { <b class="rouge">date de naissance inconnue</b> }</p>
        @if (auth.hasPermission('MATERNITE.READ')) {
          <a class="lien-naissance no-print" [routerLink]="['/maternite/naissance', id]">Dossier de naissance (si né ici)</a>
        }
        <p class="muted">{{ c.enfant.contact || 'Parent non renseigné' }}@if (c.enfant.telephone || c.enfant.contactTelephone) { · {{ c.enfant.telephone || c.enfant.contactTelephone }} } @if (c.enfant.adresse) { · {{ c.enfant.adresse }} }</p>
      </div>
      <div class="etat" [class.ok]="c.completementVaccine" [class.ko]="c.enRetard > 0">
        @if (c.completementVaccine) { <mat-icon aria-hidden="true">verified</mat-icon><span>Complètement vacciné</span> }
        @else if (c.enRetard) { <mat-icon aria-hidden="true">running_with_errors</mat-icon><span>{{ c.enRetard }} dose(s) en retard</span> }
        @else if (c.aFaire) { <mat-icon aria-hidden="true">vaccines</mat-icon><span>{{ c.aFaire }} dose(s) à faire</span> }
        @else { <mat-icon aria-hidden="true">event_available</mat-icon><span>À jour</span> }
        @if (c.prochainRendezVous) { <small>Prochaine visite : {{ c.prochainRendezVous | date:'dd/MM/yyyy' }}</small> }
      </div>
    </section>

    @if (!c.enfant.naissance) {
      <p class="alerte">Renseignez la date de naissance dans la fiche du patient pour calculer son calendrier.
        <a [routerLink]="['/patient']" [queryParams]="{recherche: c.enfant.dossier}">Ouvrir la fiche</a></p>
    }

    @if (peutCreer() && c.aDonnerAujourdhui.length) {
      <section class="aujourdhui no-print">
        <div><strong>À donner aujourd’hui</strong><span>{{ libelles(c.aDonnerAujourdhui) }}</span></div>
        <button class="ui-button primary" type="button" (click)="ouvrirSaisie(premiere(c))"><mat-icon aria-hidden="true">vaccines</mat-icon> Vacciner</button>
      </section>
    }

    <section class="frise">
      @for (g of groupes(); track g.age) {
        <div class="etape">
          <div class="age"><b>{{ g.libelle }}</b>@if (g.date) { <small>{{ g.date | date:'dd/MM/yyyy' }}</small> }</div>
          <div class="doses">
            @for (e of g.entrees; track e.code) {
              <button type="button" class="dose" [attr.data-statut]="e.statut" (click)="choisir(e)" [disabled]="!cliquable(e)"
                      [title]="e.maladies ?? ''">
                <mat-icon aria-hidden="true">{{ statut(e.statut).icone }}</mat-icon>
                <span class="nom-dose">{{ e.libelle }}</span>
                <span class="detail">
                  @if (e.faite; as f) {
                    {{ f.le | date:'dd/MM/yyyy' }}@if (f.salleNaissance) { · salle de naissance } @else if (f.externe) { · fait ailleurs } @else if (f.lot) { · lot {{ f.lot }} }
                  } @else if (e.statut === 'EN_RETARD') { prévue le {{ e.prevueLe | date:'dd/MM' }} · {{ e.retardJours }} j de retard }
                  @else if (e.statut === 'HORS_DELAI') { âge limite dépassé }
                  @else { {{ statut(e.statut).libelle }} · {{ e.prevueLe | date:'dd/MM/yyyy' }} }
                </span>
                @if (e.faite?.mapi) { <span class="mapi">MAPI</span> }
              </button>
            }
          </div>
        </div>
      }
    </section>

    @if (c.relances.length) {
      <section class="ui-panel bloc">
        <h2>Relances</h2>
        <ul class="relances">
          @for (r of c.relances; track r.id) {
            <li><b>{{ r.le | date:'dd/MM/yyyy' }}</b> · {{ libMoyen[r.moyen] }} · {{ libResultat[r.resultat] }}@if (r.rendezVous) { · RDV le {{ r.rendezVous | date:'dd/MM' }} }
              @if (r.note) { <small>{{ r.note }}</small> }<small>par {{ r.auteur }}</small></li>
          }
        </ul>
      </section>
    }
    @if (c.annulees.length) {
      <details class="bloc no-print"><summary>{{ c.annulees.length }} saisie(s) annulée(s)</summary>
        <ul class="relances">@for (a of c.annulees; track a.id) { <li>{{ a.le | date:'dd/MM/yyyy' }} · lot {{ a.lot || '—' }} · {{ a.motifAnnulation }}</li> }</ul>
      </details>
    }
  } @else if (!erreur()) { <p class="muted">Chargement…</p> }
</main>

<app-modale [ouverte]="!!saisie()" [titre]="saisie()?.faite ? saisie()!.libelle : 'Vacciner : ' + (saisie()?.libelle ?? '')"
            [sousTitre]="saisie()?.maladies ?? ''" icone="vaccines" largeur="40rem" [occupee]="envoi()" (fermee)="saisie.set(null)">
  @if (saisie(); as e) {
    @if (e.faite; as f) {
      <dl class="fiche-dose">
        <div><dt>Date</dt><dd>{{ f.le | date:'dd/MM/yyyy' }}</dd></div>
        <div><dt>Lot</dt><dd>{{ f.lot || '—' }}@if (f.peremption) { (exp. {{ f.peremption | date:'MM/yyyy' }}) }</dd></div>
        <div><dt>Site</dt><dd>{{ f.site || '—' }}</dd></div>
        <div><dt>Lieu</dt><dd>{{ f.salleNaissance ? 'Salle de naissance' : f.externe ? (f.lieuExterne || 'Ailleurs') : libStrategie(f.strategie) }}</dd></div>
        <div><dt>Par</dt><dd>{{ f.auteur || '—' }}</dd></div>
        @if (f.mapi) { <div class="large"><dt>MAPI</dt><dd class="rouge">{{ f.mapi }}</dd></div> }
        @if (f.observation) { <div class="large"><dt>Observation</dt><dd>{{ f.observation }}</dd></div> }
      </dl>
      @if (f.id && peutAnnuler()) {
        <label class="ui-field">Annuler cette saisie (erreur) : motif
          <input type="text" [(ngModel)]="motifAnnulation" maxlength="300" placeholder="Ex. Saisie sur le mauvais enfant"></label>
      }
    } @else {
      @if (e.statut === 'A_VENIR') { <p class="info">Prévue le {{ e.prevueLe | date:'dd/MM/yyyy' }} ({{ e.ageLibelle }}). Ne vaccinez pas avant, sauf si vous recopiez un carnet.</p> }
      @if (e.remarque) { <p class="info">{{ e.remarque }}</p> }
      <label class="case"><input type="checkbox" [(ngModel)]="externe"> Fait ailleurs : je recopie le carnet de l’enfant</label>
      <div class="grille">
        <div class="ui-field">Date <app-calendrier mode="champ" [(jour)]="le" [max]="aujourdhui" [min]="c()?.enfant?.naissance" libelle="Date de vaccination" /></div>
        @if (!externe) {
          <label class="ui-field">Stratégie
            <select [(ngModel)]="strategie">@for (s of strategies; track s) { <option [value]="s">{{ libStrategie(s) }}</option> }</select></label>
          <label class="ui-field">Numéro de lot <small>(obligatoire)</small><input type="text" [(ngModel)]="lot" maxlength="40" autocomplete="off"></label>
          <div class="ui-field">Péremption du flacon <app-calendrier mode="champ" [(jour)]="peremption" libelle="Date de péremption" [effacable]="true" /></div>
          <label class="ui-field">Site d’injection<input type="text" [(ngModel)]="site" maxlength="60"></label>
        } @else {
          <label class="ui-field large">Lieu (centre, campagne…)<input type="text" [(ngModel)]="lieuExterne" maxlength="120"></label>
          <label class="ui-field">Numéro de lot <small>(si noté)</small><input type="text" [(ngModel)]="lot" maxlength="40"></label>
        }
      </div>
      <label class="ui-field">Observation<input type="text" [(ngModel)]="observation" maxlength="500"></label>
      <label class="ui-field">Manifestation après vaccination (MAPI)<input type="text" [(ngModel)]="mapi" maxlength="500" placeholder="Laisser vide s’il n’y en a pas"></label>
    }
    @if (erreurSaisie()) { <p class="alerte" role="alert">{{ erreurSaisie() }}</p> }
  }
  <ng-container actions>
    <button class="ui-button" type="button" (click)="saisie.set(null)">Fermer</button>
    @if (saisie(); as e) {
      @if (e.faite) {
        @if (e.faite.id && peutAnnuler()) { <button class="ui-button danger" type="button" (click)="annuler(e)" [disabled]="envoi() || motifAnnulation.trim().length < 5">Annuler la saisie</button> }
      } @else {
        <button class="ui-button primary" type="button" (click)="enregistrer(e)" [disabled]="envoi()"><mat-icon aria-hidden="true">check</mat-icon> {{ externe ? 'Recopier la dose' : 'Enregistrer la dose' }}</button>
      }
    }
  </ng-container>
</app-modale>
<app-relance-vaccination [enfant]="relanceOuverte() ? c()?.enfant ?? null : null" [doses]="libellesListe(c()?.aDonnerAujourdhui ?? [])"
                         (fermee)="relanceOuverte.set(false)" (faite)="apresRelance($event)" />`,
  styles: [`
    .lien-naissance { display: inline-block; margin-top: .25rem; font-size: .85rem; font-weight: 600; color: var(--accent); }
    .carnet { max-width: 1050px; }
    .barre { display: flex; gap: .5rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .espace { flex: 1; }
    .alerte { color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; }
    .succes { color: #14532d; background: #e7f7ee; border-radius: 10px; padding: .6rem .8rem; }
    .info { background: #eef6ff; color: #1e3a8a; border-radius: 10px; padding: .55rem .75rem; margin: 0 0 .7rem; }
    .rouge { color: #b42318; }
    .identite { display: grid; grid-template-columns: auto 1fr auto; gap: 1rem; align-items: center; margin-bottom: 1rem; }
    .avatar { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); }
    .qui h1 { margin: 0; font: 700 1.4rem var(--title-font); }
    .qui p { margin: .15rem 0 0; }
    .etat { display: grid; justify-items: end; gap: .1rem; padding: .6rem .9rem; border-radius: 12px; background: #f1f5f4; font-weight: 700; text-align: right; }
    .etat mat-icon { color: var(--accent); }
    .etat.ok { background: #e7f7ee; color: #14532d; }
    .etat.ko { background: #fff1f0; color: #8f1d2c; }
    .etat.ko mat-icon { color: #b42318; }
    .etat small { font-weight: 400; color: var(--muted); }
    @media (max-width: 720px) { .identite { grid-template-columns: auto 1fr; } .etat { grid-column: 1 / -1; justify-items: start; text-align: left; } }
    .aujourdhui { display: flex; align-items: center; gap: 1rem; padding: .8rem 1rem; border-radius: 14px; background: linear-gradient(90deg, #fff7ed, #fff);
      border: 1px solid #fed7aa; margin-bottom: 1rem; }
    .aujourdhui div { flex: 1; display: grid; }
    .aujourdhui span { color: var(--muted); }
    .frise { display: grid; gap: .1rem; }
    .etape { display: grid; grid-template-columns: 8.5rem 1fr; gap: 1rem; padding: .7rem 0; border-bottom: 1px dashed var(--line); position: relative; }
    .age { display: grid; align-content: start; }
    .age small { color: var(--muted); }
    .doses { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: .45rem; }
    .dose { position: relative; display: grid; grid-template-columns: auto 1fr; column-gap: .5rem; text-align: left; padding: .55rem .7rem; border-radius: 10px;
      border: 1px solid var(--line); background: #fff; font: inherit; cursor: pointer; }
    .dose:disabled { cursor: default; }
    .dose mat-icon { grid-row: span 2; align-self: center; }
    .nom-dose { font-weight: 700; font-size: .9rem; }
    .detail { font-size: .78rem; color: var(--muted); }
    .dose[data-statut="FAIT"] { background: #ecfaf2; border-color: #b6e3c8; }
    .dose[data-statut="FAIT"] mat-icon { color: #16a34a; }
    .dose[data-statut="A_FAIRE"] { background: #fff7ed; border-color: #fdba74; }
    .dose[data-statut="A_FAIRE"] mat-icon { color: #c2410c; }
    .dose[data-statut="EN_RETARD"] { background: #fff1f0; border-color: #f5a3a0; }
    .dose[data-statut="EN_RETARD"] mat-icon, .dose[data-statut="EN_RETARD"] .detail { color: #b42318; }
    .dose[data-statut="A_VENIR"] mat-icon { color: #64748b; }
    .dose[data-statut="HORS_DELAI"] { background: #f4f4f5; color: #8a8f98; }
    .dose:not(:disabled):hover { box-shadow: 0 2px 8px #0f2e2d1f; }
    .mapi { position: absolute; top: .3rem; right: .4rem; font-size: .65rem; font-weight: 800; color: #fff; background: #b42318; border-radius: 4px; padding: 0 .3rem; }
    .bloc { margin-top: 1rem; }
    .bloc h2 { font-size: 1rem; margin: 0 0 .5rem; }
    .relances { margin: 0; padding-left: 1.1rem; display: grid; gap: .35rem; }
    .relances small { display: block; color: var(--muted); }
    .grille { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem; margin-bottom: .7rem; }
    .grille .large { grid-column: 1 / -1; }
    @media (max-width: 560px) { .grille { grid-template-columns: 1fr; } }
    input[type=text], select { min-height: 42px; padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .ui-field { margin-bottom: .6rem; }
    .case { display: flex; gap: .5rem; align-items: center; margin-bottom: .8rem; font-weight: 600; }
    .fiche-dose { display: grid; grid-template-columns: repeat(3, 1fr); gap: .6rem; margin: 0 0 1rem; }
    .fiche-dose dt { font-size: .75rem; text-transform: uppercase; color: var(--muted); font-weight: 700; }
    .fiche-dose dd { margin: .1rem 0 0; }
    .fiche-dose .large { grid-column: 1 / -1; }
    @media print {
      .carnet { max-width: none; }
      .identite { border: 1.5px solid #0f2e2d; box-shadow: none; }
      .etape { grid-template-columns: 6.5rem 1fr; padding: .35rem 0; break-inside: avoid; }
      .doses { grid-template-columns: repeat(3, 1fr); }
      .dose { padding: .3rem .45rem; }
      .bloc { break-inside: avoid; }
    }
  `],
})
export class CarnetComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(VaccinationService);
  private readonly route = inject(ActivatedRoute);
  readonly c = signal<Carnet | null>(null);
  readonly erreur = signal('');
  readonly message = signal('');
  readonly saisie = signal<EntreeCarnet | null>(null);
  readonly erreurSaisie = signal('');
  readonly envoi = signal(false);
  readonly relanceOuverte = signal(false);
  readonly aujourdhui = isoAujourdhui();
  readonly strategies: Strategie[] = ['FIXE', 'AVANCEE', 'MOBILE', 'CAMPAGNE'];
  readonly libMoyen = LIBELLES_MOYEN;
  readonly libResultat = LIBELLES_RESULTAT;
  protected id = 0;

  le = this.aujourdhui;
  lot = '';
  peremption = '';
  site = '';
  strategie: Strategie = 'FIXE';
  externe = false;
  lieuExterne = '';
  observation = '';
  mapi = '';
  motifAnnulation = '';

  /** Les doses regroupées par âge, comme sur la carte de vaccination. */
  readonly groupes = computed(() => {
    const c = this.c();
    if (!c) return [];
    const parAge = new Map<number, EntreeCarnet[]>();
    for (const e of c.calendrier) parAge.set(e.ageJours, [...(parAge.get(e.ageJours) ?? []), e]);
    return [...parAge.entries()].sort((a, b) => a[0] - b[0]).map(([age, entrees]) => ({
      age, libelle: age === 0 ? 'Naissance' : entrees[0].ageLibelle, entrees,
      date: c.enfant.naissance ? this.ajouter(c.enfant.naissance, age) : null,
    }));
  });

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    this.api.carnet(this.id).subscribe({next: c => this.c.set(c), error: e => this.erreur.set(e.error?.detail ?? 'Carnet introuvable.')});
  }

  peutCreer(): boolean { return this.auth.isUserAdmin() || this.auth.hasPermission('VACCINATION.CREATE'); }
  peutAnnuler(): boolean { return this.auth.isUserAdmin() || this.auth.hasPermission('VACCINATION.UPDATE'); }
  statut(s: string) { return STATUTS[s]; }
  libStrategie(s: Strategie | null): string { return s ? LIBELLES_STRATEGIE[s] : '—'; }
  cliquable(e: EntreeCarnet): boolean { return !!e.faite || (this.peutCreer() && !!this.c()?.enfant.naissance); }
  libelles(codes: string[]): string { return this.libellesListe(codes).join(', '); }
  libellesListe(codes: string[]): string[] { return codes.map(k => this.c()?.calendrier.find(e => e.code === k)?.libelle ?? k); }
  premiere(c: Carnet): EntreeCarnet { return c.calendrier.find(e => e.code === c.aDonnerAujourdhui[0])!; }

  choisir(e: EntreeCarnet): void { if (this.cliquable(e)) this.ouvrirSaisie(e); }

  ouvrirSaisie(e: EntreeCarnet): void {
    this.erreurSaisie.set('');
    this.le = this.aujourdhui;
    this.lot = '';
    this.peremption = '';
    this.site = e.site ?? '';
    this.strategie = 'FIXE';
    this.externe = e.statut === 'HORS_DELAI';
    this.lieuExterne = '';
    this.observation = '';
    this.mapi = '';
    this.motifAnnulation = '';
    this.saisie.set(e);
  }

  enregistrer(e: EntreeCarnet): void {
    if (this.envoi()) return;
    this.envoi.set(true);
    this.erreurSaisie.set('');
    this.api.enregistrer(this.id, {
      code: e.code, le: this.le, lot: this.lot.trim(), peremption: this.peremption || null, site: this.site.trim(),
      strategie: this.strategie, externe: this.externe, lieuExterne: this.lieuExterne.trim(), observation: this.observation.trim(), mapi: this.mapi.trim(),
    }).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: c => {
        this.saisie.set(null);
        if (!c) { this.marquerHorsLigne(e); return; }
        this.c.set(c);
        this.message.set(`${e.libelle} enregistré.`);
      },
      error: x => this.erreurSaisie.set(x.error?.detail ?? 'Enregistrement impossible.'),
    });
  }

  annuler(e: EntreeCarnet): void {
    const id = e.faite?.id;
    if (!id || this.envoi()) return;
    this.envoi.set(true);
    this.api.annuler(id, this.motifAnnulation.trim()).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: c => { this.c.set(c); this.saisie.set(null); this.message.set('Saisie annulée.'); },
      error: x => this.erreurSaisie.set(x.error?.detail ?? 'Annulation impossible.'),
    });
  }

  apresRelance(c: Carnet | null): void {
    if (c) this.c.set(c);
    this.relanceOuverte.set(false);
    this.message.set(c ? 'Relance enregistrée.' : 'Relance gardée hors connexion : elle partira au retour du réseau.');
  }

  /** Dose gardée pendant une coupure : on l'affiche faite tout de suite, elle sera confirmée par le serveur au retour du réseau. */
  private marquerHorsLigne(e: EntreeCarnet): void {
    const c = this.c();
    if (!c) return;
    const faite = {id: null, le: this.le, lot: this.lot.trim() || null, peremption: this.peremption || null, site: this.site.trim() || null,
      strategie: this.externe ? null : this.strategie, externe: this.externe, lieuExterne: this.lieuExterne.trim() || null,
      observation: 'En attente d’envoi (hors connexion)', mapi: this.mapi.trim() || null, auteur: null, annulee: false, motifAnnulation: null,
      salleNaissance: false};
    this.c.set({...c, calendrier: c.calendrier.map(x => x.code === e.code ? {...x, statut: 'FAIT' as const, retardJours: 0, faite} : x),
      aDonnerAujourdhui: c.aDonnerAujourdhui.filter(k => k !== e.code), faites: c.faites + 1,
      enRetard: e.statut === 'EN_RETARD' ? Math.max(0, c.enRetard - 1) : c.enRetard,
      aFaire: e.statut !== 'EN_RETARD' ? Math.max(0, c.aFaire - 1) : c.aFaire});
    this.message.set(`${e.libelle} gardé hors connexion : il sera envoyé au retour du réseau.`);
  }
  imprimer(): void { window.print(); }

  private ajouter(iso: string, jours: number): string {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + jours);
    return d.toISOString().slice(0, 10);
  }
}
