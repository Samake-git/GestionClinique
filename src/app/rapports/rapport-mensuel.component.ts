import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, Injectable, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { jetonWeb } from '../service/session-web';
import { ModaleComponent } from '../shared/modale.component';

interface Cellule { code: string; valeur: number; }
interface Ligne { libelle: string; valeurs: Cellule[]; }
interface Tableau { titre: string; colonnes: string[]; lignes: Ligne[]; note: string | null; }
interface Indicateur { libelle: string; valeur: string; detail: string; ton: 'info' | 'attention' | 'urgent'; }
interface Section { cle: string; titre: string; icone: string; indicateurs: Indicateur[]; tableaux: Tableau[]; }
type Statut = 'EN_COURS' | 'BROUILLON' | 'A_VALIDER' | 'VALIDE' | 'TRANSMIS';
interface Rapport {
  mois: string; libelleMois: string; structure: string; district: string | null; genereLe: string; statut: Statut; valideLe: string | null;
  validePar: string | null; commentaire: string | null; transmisLe: string | null; transmisPar: string | null; sections: Section[];
  avertissements: string[]; nombreDonnees: number;
}
interface Resume { mois: string; statut: Statut; valideLe: string | null; validePar: string | null; transmisLe: string | null; }
interface Parametres { orgUnit: string | null; dataSet: string | null; populationAire: number | null; district: string | null; correspondances: Record<string, string>; }

@Injectable({providedIn: 'root'})
export class RapportService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/rapports';
  rapport(mois: string) { return this.http.get<Rapport>(`${this.base}/mensuel`, {...this.o(), params: {mois}}); }
  historique() { return this.http.get<Resume[]>(`${this.base}/mensuel/historique`, this.o()); }
  valider(mois: string, commentaire: string) { return this.http.post<Rapport>(`${this.base}/mensuel/${mois}/valider`, {commentaire}, this.o()); }
  transmis(mois: string) { return this.http.post<Rapport>(`${this.base}/mensuel/${mois}/transmis`, {}, this.o()); }
  rouvrir(mois: string, commentaire: string) { return this.http.post<Rapport>(`${this.base}/mensuel/${mois}/rouvrir`, {commentaire}, this.o()); }
  csv(mois: string) { return this.http.get(`${this.base}/mensuel/${mois}/csv`, {...this.o(), responseType: 'blob'}); }
  dhis2(mois: string) { return this.http.get<unknown>(`${this.base}/mensuel/${mois}/dhis2`, this.o()); }
  parametres() { return this.http.get<Parametres>(`${this.base}/parametres`, this.o()); }
  enregistrer(p: Parametres) { return this.http.put<Parametres>(`${this.base}/parametres`, p, this.o()); }
  private o() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}

const LIBELLES: Record<Statut, string> = {
  EN_COURS: 'Mois en cours', BROUILLON: 'À valider', A_VALIDER: 'À valider', VALIDE: 'Validé', TRANSMIS: 'Transmis au district',
};

/** Rapport mensuel d'activités (RMA) pour le SNIS : produit seul à partir des saisies, validé, figé, exporté vers DHIS2. */
@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, PiedDocumentComponent, DatePipe, FormsModule, MatIconModule, ModaleComponent],
  host: {class: 'report-page'},
  template: `
<main class="ui-page rma">
  <header class="ui-heading no-print">
    <div>
      <h1>Rapport mensuel d’activités</h1>
      <p>Produit automatiquement à partir de vos saisies, pour le district sanitaire (SNIS / DHIS2). Vérifiez, validez, puis transmettez.</p>
    </div>
    @if (auth.isUserAdmin()) {
      <button class="ui-button" type="button" (click)="ouvrirParametres()"><mat-icon aria-hidden="true">settings</mat-icon> Paramètres DHIS2</button>
    }
  </header>

  <div class="disposition">
    <nav class="mois-liste no-print" aria-label="Mois">
      @for (h of historique(); track h.mois) {
        <button type="button" [class.actif]="h.mois === mois()" (click)="choisir(h.mois)">
          <span>{{ libelleMois(h.mois) }}</span><em [attr.data-statut]="h.statut">{{ libelle(h.statut) }}</em>
        </button>
      }
    </nav>

    <section class="contenu">
      @if (erreur()) { <p class="alerte" role="alert">{{ erreur() }}</p> }
      @if (message()) { <p class="succes" role="status">{{ message() }}</p> }
      @if (r(); as r) {
        <app-entete-document impression titre="Rapport mensuel d’activités" [numero]="r.libelleMois" [precision]="r.district ? 'District de ' + r.district : ''" />
        <div class="entete-rapport">
          <div>
            <h2>RMA · {{ r.libelleMois }}</h2>
            <p>{{ r.structure }}@if (r.district) { · District de {{ r.district }} } · {{ r.nombreDonnees }} données</p>
            <p class="etat-ligne"><span class="etat" [attr.data-statut]="r.statut">{{ libelle(r.statut) }}</span>
              @if (r.valideLe) { validé le {{ r.valideLe | date:'dd/MM/yyyy à HH:mm' }} par {{ r.validePar }} }
              @if (r.transmisLe) { · transmis le {{ r.transmisLe | date:'dd/MM/yyyy' }} }
              @if (!r.valideLe) { calculé le {{ r.genereLe | date:'dd/MM/yyyy à HH:mm' }} : les chiffres bougent encore }</p>
          </div>
          <div class="actions no-print">
            <button class="ui-button imprimable" type="button" (click)="imprimer()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
            <button class="ui-button" type="button" (click)="exporterCsv()"><mat-icon aria-hidden="true">table_view</mat-icon> CSV</button>
            <button class="ui-button" type="button" (click)="exporterDhis2()"><mat-icon aria-hidden="true">cloud_upload</mat-icon> DHIS2 (JSON)</button>
            @if (auth.isUserAdmin()) {
              @if (r.statut === 'BROUILLON') { <button class="ui-button primary" type="button" (click)="validationOuverte.set(true)"><mat-icon aria-hidden="true">verified</mat-icon> Valider</button> }
              @if (r.statut === 'VALIDE') { <button class="ui-button primary" type="button" (click)="marquerTransmis()"><mat-icon aria-hidden="true">send</mat-icon> Marquer transmis</button> }
              @if (r.statut === 'VALIDE' || r.statut === 'TRANSMIS') { <button class="ui-button" type="button" (click)="reouvertureOuverte.set(true)"><mat-icon aria-hidden="true">lock_open</mat-icon> Rouvrir</button> }
            }
          </div>
        </div>
        @if (r.commentaire) { <p class="commentaire">« {{ r.commentaire }} »</p> }

        @if (r.avertissements.length) {
          <div class="avertissements"><mat-icon aria-hidden="true">rule</mat-icon>
            <div><strong>Qualité des données à vérifier avant de valider</strong><ul>@for (a of r.avertissements; track a) { <li>{{ a }}</li> }</ul></div></div>
        }

        <nav class="sommaire no-print" aria-label="Rubriques">
          @for (s of r.sections; track s.cle) { <a [href]="'#' + s.cle" (click)="aller($event, s.cle)"><mat-icon aria-hidden="true">{{ s.icone }}</mat-icon>{{ s.titre }}</a> }
        </nav>

        @for (s of r.sections; track s.cle) {
          <section class="bloc ui-panel" [id]="s.cle">
            <h3><mat-icon aria-hidden="true">{{ s.icone }}</mat-icon>{{ s.titre }}</h3>
            @if (s.indicateurs.length) {
              <div class="indicateurs">
                @for (i of s.indicateurs; track i.libelle) {
                  <div [attr.data-ton]="i.ton"><span>{{ i.libelle }}</span><strong>{{ i.valeur }}</strong><small>{{ i.detail }}</small></div>
                }
              </div>
            }
            @for (t of s.tableaux; track t.titre) {
              <h4>{{ t.titre }}</h4>
              <div class="data-table-scroll">
                <table>
                  <thead><tr><th></th>@for (c of t.colonnes; track $index) { <th>{{ c }}</th> }</tr></thead>
                  <tbody>
                    @for (l of t.lignes; track $index) {
                      <tr [class.total]="l.libelle === 'Total'" [class.sous]="l.libelle.startsWith('dont')">
                        <th>{{ l.libelle }}</th>
                        @for (v of l.valeurs; track v.code) { <td [title]="v.code" [class.vide]="!v.valeur">{{ v.valeur }}</td> }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (t.note) { <p class="note">{{ t.note }}</p> }
            }
          </section>
        }
        <footer class="signature-rma">
          <div><span>Établi par</span><b>{{ r.validePar || '……………………' }}</b></div>
          <div><span>Visa du médecin-chef / DTC</span><b>……………………</b></div>
        </footer>
        <app-pied-document impression />
      } @else if (!erreur()) { <p class="muted">Calcul du rapport…</p> }
    </section>
  </div>
</main>

<app-modale [ouverte]="validationOuverte()" titre="Valider le rapport" [sousTitre]="r()?.libelleMois ?? ''" icone="verified" largeur="34rem"
            [occupee]="envoi()" (fermee)="validationOuverte.set(false)">
  <p>Les chiffres seront <b>figés</b> : une saisie tardive ne les changera plus. Vous pourrez rouvrir le rapport en expliquant pourquoi.</p>
  @if (r()?.avertissements?.length) { <p class="attention">{{ r()!.avertissements.length }} point(s) de qualité des données restent à vérifier.</p> }
  <label class="ui-field">Commentaire (facultatif)<textarea rows="3" [(ngModel)]="commentaire" maxlength="1000"></textarea></label>
  <ng-container actions>
    <button class="ui-button" type="button" (click)="validationOuverte.set(false)">Annuler</button>
    <button class="ui-button primary" type="button" (click)="valider()" [disabled]="envoi()"><mat-icon aria-hidden="true">verified</mat-icon> Valider et figer</button>
  </ng-container>
</app-modale>

<app-modale [ouverte]="reouvertureOuverte()" titre="Rouvrir le rapport" [sousTitre]="r()?.libelleMois ?? ''" icone="lock_open" largeur="34rem"
            [occupee]="envoi()" (fermee)="reouvertureOuverte.set(false)">
  <p>Le rapport sera recalculé avec les saisies actuelles. Si le district l’a déjà reçu, prévenez-le de la correction.</p>
  <label class="ui-field">Motif <small>(obligatoire)</small><textarea rows="3" [(ngModel)]="motif" maxlength="1000" placeholder="Ex. Accouchements de fin de mois saisis en retard"></textarea></label>
  <ng-container actions>
    <button class="ui-button" type="button" (click)="reouvertureOuverte.set(false)">Annuler</button>
    <button class="ui-button danger" type="button" (click)="rouvrir()" [disabled]="envoi() || motif.trim().length < 10">Rouvrir</button>
  </ng-container>
</app-modale>

<app-modale [ouverte]="parametresOuverts()" titre="Paramètres DHIS2" sousTitre="Identifiants fournis par le district (gestionnaire DHIS2)" icone="settings"
            largeur="52rem" [occupee]="envoi()" (fermee)="erreur.set(''); parametresOuverts.set(false)">
  @if (erreur()) { <p class="alerte" role="alert">{{ erreur() }}</p> }
  @if (p(); as p) {
    <div class="grille">
      <label class="ui-field">Unité d’organisation (UID de votre structure)<input type="text" [(ngModel)]="p.orgUnit" maxlength="11" placeholder="ex. DiszpKrYNg8"></label>
      <label class="ui-field">Formulaire RMA (UID du data set)<input type="text" [(ngModel)]="p.dataSet" maxlength="11"></label>
      <label class="ui-field">District sanitaire<input type="text" [(ngModel)]="p.district" maxlength="120"></label>
      <label class="ui-field">Population de l’aire de santé<input type="number" min="0" [(ngModel)]="p.populationAire"></label>
    </div>
    <h4>Correspondance des indicateurs</h4>
    <p class="note">Pour chaque chiffre, collez l’identifiant de l’élément de données DHIS2, suivi si besoin d’un point et de la combinaison de catégories
      (ex. <code>fbfJHSPpUQD.pq2XI5kz2BY</code>). Les chiffres laissés vides ne partent pas dans l’export.</p>
    <div class="partage">
      <span>{{ nombreCorrespondances(p) }} / {{ codes().length }} indicateurs reliés.</span>
      <label class="ui-button"><mat-icon aria-hidden="true">upload_file</mat-icon> Importer un fichier
        <input type="file" accept=".csv,.txt" (change)="importerCorrespondances($event)" hidden></label>
      <button class="ui-button" type="button" (click)="exporterCorrespondances()" [disabled]="!nombreCorrespondances(p)">
        <mat-icon aria-hidden="true">download</mat-icon> Exporter</button>
    </div>
    <p class="note">Une seule structure du district fait ce travail : elle exporte le fichier, les autres l’importent
      (une ligne par indicateur : <code>code;identifiant</code>). L’import complète et remplace, sans rien effacer.</p>
    @if (bilanImport()) { <p class="note bilan-import" role="status">{{ bilanImport() }}</p> }
    <input class="filtre-codes" type="search" [(ngModel)]="filtreCodes" placeholder="Filtrer les indicateurs…" aria-label="Filtrer les indicateurs">
    <div class="codes">
      @for (c of codes(); track c.code) {
        @if (!filtreCodes || (c.code + c.libelle).toLowerCase().includes(filtreCodes.toLowerCase())) {
          <label><span><b>{{ c.libelle }}</b><code>{{ c.code }}</code></span>
            <input type="text" [ngModel]="p.correspondances[c.code]" (ngModelChange)="p.correspondances[c.code] = $event" maxlength="23"></label>
        }
      }
    </div>
  }
  <ng-container actions>
    <button class="ui-button" type="button" (click)="erreur.set(''); parametresOuverts.set(false)">Annuler</button>
    <button class="ui-button primary" type="button" (click)="enregistrerParametres()" [disabled]="envoi()"><mat-icon aria-hidden="true">save</mat-icon> Enregistrer</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .partage { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: .4rem 0; }
    .partage span { flex: 1 1 12rem; font-weight: 600; }
    .partage label.ui-button { cursor: pointer; }
    .bilan-import { color: #0f5f55; font-weight: 600; }
    .disposition { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: 1rem; align-items: start; }
    @media (max-width: 900px) { .disposition { grid-template-columns: minmax(0, 1fr); } .mois-liste { flex-direction: row; overflow-x: auto; } }
    .mois-liste { display: flex; flex-direction: column; gap: .3rem; position: sticky; top: 1rem; }
    .mois-liste button { display: grid; text-align: left; padding: .5rem .7rem; border: 1px solid var(--line); border-radius: 10px; background: #fff; cursor: pointer; font: inherit; min-width: 10rem; }
    .mois-liste button.actif { border-color: var(--accent); box-shadow: inset 0 0 0 1.5px var(--accent); background: var(--accent-soft); }
    .mois-liste em { font-style: normal; font-size: .76rem; font-weight: 700; color: #754800; }
    .mois-liste em[data-statut="VALIDE"] { color: #1d4ed8; }
    .mois-liste em[data-statut="TRANSMIS"] { color: #14532d; }
    .mois-liste em[data-statut="EN_COURS"] { color: var(--muted); }
    .entete-rapport { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; align-items: flex-start; margin-bottom: .8rem; }
    .entete-rapport h2 { margin: 0; font: 700 1.45rem var(--title-font); }
    .entete-rapport p { margin: .2rem 0 0; color: var(--muted); }
    .etat { display: inline-block; padding: .15rem .55rem; border-radius: 100px; font-weight: 700; font-size: .78rem; background: #fff0d5; color: #754800; margin-right: .3rem; }
    .etat[data-statut="VALIDE"] { background: #e8f0ff; color: #1d4ed8; }
    .etat[data-statut="TRANSMIS"] { background: #e7f7ee; color: #14532d; }
    .etat[data-statut="EN_COURS"] { background: #eef2f1; color: var(--muted); }
    .actions { display: flex; gap: .4rem; flex-wrap: wrap; }
    .commentaire { font-style: italic; color: var(--muted); }
    .avertissements { display: flex; gap: .6rem; padding: .8rem 1rem; border-radius: 12px; background: #fff7ed; border: 1px solid #fed7aa; color: #7c2d12; margin-bottom: 1rem; }
    .avertissements ul { margin: .3rem 0 0; padding-left: 1.1rem; }
    .sommaire { display: flex; flex-wrap: wrap; gap: .35rem; margin-bottom: 1rem; }
    .sommaire a { display: inline-flex; align-items: center; gap: .3rem; padding: .3rem .65rem; border-radius: 100px; border: 1px solid var(--line); background: #fff;
      color: var(--ink); text-decoration: none; font-size: .85rem; }
    .sommaire mat-icon { font-size: 1rem; width: 1rem; height: 1rem; color: var(--accent); }
    .bloc { margin-bottom: 1rem; scroll-margin-top: 1rem; }
    .bloc h3 { display: flex; gap: .45rem; align-items: center; margin: 0 0 .7rem; font-size: 1.1rem; }
    .bloc h3 mat-icon { color: var(--accent); }
    .bloc h4 { margin: .8rem 0 .4rem; font-size: .9rem; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; }
    .indicateurs { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: .5rem; }
    .indicateurs div { display: grid; padding: .6rem .75rem; border-radius: 10px; background: #f6f9f8; border: 1px solid var(--line); }
    .indicateurs div[data-ton="attention"] { background: #fff7ed; border-color: #fed7aa; }
    .indicateurs div[data-ton="urgent"] { background: #fff1f0; border-color: #f5a3a0; color: #7a1c14; }
    .indicateurs span { font-size: .8rem; color: var(--muted); }
    .indicateurs strong { font: 700 1.3rem var(--title-font); }
    .indicateurs small { font-size: .75rem; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; font-size: .9rem; }
    th, td { padding: .4rem .6rem; border-bottom: 1px solid var(--line); }
    thead th { font-size: .74rem; text-transform: uppercase; color: var(--muted); text-align: right; background: var(--surface-muted); }
    tbody th { text-align: left; font-weight: 600; }
    td { text-align: right; font-variant-numeric: tabular-nums; }
    td.vide { color: #b6c0be; }
    tr.total th, tr.total td { font-weight: 800; border-top: 2px solid #0f2e2d; }
    tr.sous th { font-weight: 400; padding-left: 1.4rem; color: var(--muted); }
    .note { font-size: .8rem; color: var(--muted); margin: .35rem 0 0; }
    .signature-rma { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; margin-top: 1.5rem; }
    .signature-rma div { display: grid; gap: .3rem; border-top: 1px solid #0f2e2d; padding-top: .4rem; min-height: 4.5rem; }
    .signature-rma span { font-size: .75rem; text-transform: uppercase; color: var(--muted); font-weight: 700; }
    .alerte { color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; }
    .succes { color: #14532d; background: #e7f7ee; border-radius: 10px; padding: .6rem .8rem; }
    .attention { color: #7c2d12; background: #fff7ed; border-radius: 10px; padding: .5rem .7rem; }
    textarea, input[type=text], input[type=number], .filtre-codes { min-height: 40px; padding: .45rem .65rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .grille { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem; }
    .filtre-codes { width: 100%; margin-bottom: .5rem; }
    .codes { display: grid; gap: .3rem; max-height: 22rem; overflow: auto; padding-right: .3rem; }
    .codes label { display: grid; grid-template-columns: 1fr 15rem; gap: .5rem; align-items: center; padding: .25rem 0; border-bottom: 1px dashed var(--line); }
    .codes span { display: grid; font-size: .85rem; }
    .codes code { font-size: .72rem; color: var(--muted); }
    @media print {
      .disposition { display: block; }
      .bloc { break-inside: avoid-page; box-shadow: none; border: 1px solid #cfd8d6; }
      table { font-size: 8.5pt; }
      .entete-rapport h2 { font-size: 15pt; }
    }
  `],
})
export class RapportMensuelComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(RapportService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly r = signal<Rapport | null>(null);
  readonly historique = signal<Resume[]>([]);
  readonly mois = signal('');
  readonly erreur = signal('');
  readonly message = signal('');
  readonly envoi = signal(false);
  readonly validationOuverte = signal(false);
  readonly reouvertureOuverte = signal(false);
  readonly parametresOuverts = signal(false);
  readonly p = signal<Parametres | null>(null);
  commentaire = '';
  motif = '';
  filtreCodes = '';

  /** Tous les chiffres du rapport affiché, pour la correspondance DHIS2. */
  readonly codes = computed(() => {
    const liste: {code: string; libelle: string}[] = [];
    for (const s of this.r()?.sections ?? []) for (const t of s.tableaux) for (const l of t.lignes) l.valeurs.forEach((v, i) =>
      liste.push({code: v.code, libelle: `${s.titre} · ${l.libelle}${t.colonnes.length > 1 ? ' · ' + t.colonnes[i] : ''}`}));
    return liste;
  });

  ngOnInit(): void {
    this.api.historique().subscribe({next: h => this.historique.set(h)});
    this.route.queryParamMap.subscribe(q => {
      const m = q.get('mois') ?? this.moisPrecedent();
      this.mois.set(m);
      this.charger();
    });
  }

  private moisPrecedent(): string { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); }
  choisir(m: string): void { void this.router.navigate([], {queryParams: {mois: m}}); }

  charger(): void {
    this.r.set(null);
    this.erreur.set('');
    this.api.rapport(this.mois()).subscribe({next: r => this.r.set(r), error: e => this.erreur.set(e.error?.detail ?? 'Rapport indisponible.')});
  }

  private apres(r: Rapport, message: string): void {
    this.r.set(r);
    this.message.set(message);
    this.validationOuverte.set(false);
    this.reouvertureOuverte.set(false);
    this.api.historique().subscribe({next: h => this.historique.set(h)});
  }

  valider(): void {
    this.envoi.set(true);
    this.api.valider(this.mois(), this.commentaire.trim()).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => this.apres(r, 'Rapport validé : les chiffres sont figés.'), error: e => this.erreur.set(e.error?.detail ?? 'Validation impossible.'),
    });
  }
  marquerTransmis(): void {
    this.api.transmis(this.mois()).subscribe({next: r => this.apres(r, 'Rapport noté comme transmis au district.'), error: e => this.erreur.set(e.error?.detail ?? 'Impossible.')});
  }
  rouvrir(): void {
    this.envoi.set(true);
    this.api.rouvrir(this.mois(), this.motif.trim()).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => { this.motif = ''; this.apres(r, 'Rapport rouvert et recalculé.'); }, error: e => this.erreur.set(e.error?.detail ?? 'Impossible.'),
    });
  }

  exporterCsv(): void {
    this.api.csv(this.mois()).subscribe({next: b => this.telecharger(b, `RMA-${this.mois()}.csv`), error: () => this.erreur.set('Export impossible.')});
  }
  exporterDhis2(): void {
    this.api.dhis2(this.mois()).subscribe({
      next: d => this.telecharger(new Blob([JSON.stringify(d, null, 2)], {type: 'application/json'}), `RMA-${this.mois()}-dhis2.json`),
      error: e => this.erreur.set(e.error?.detail ?? 'Export DHIS2 impossible.'),
    });
  }
  private telecharger(b: Blob, nom: string): void {
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = nom;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  ouvrirParametres(): void {
    this.api.parametres().subscribe({next: p => { this.erreur.set(''); this.bilanImport.set(''); this.p.set({...p, correspondances: {...p.correspondances}}); this.parametresOuverts.set(true); }});
  }
  enregistrerParametres(): void {
    const p = this.p();
    if (!p) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.api.enregistrer(p).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: () => { this.parametresOuverts.set(false); this.message.set('Paramètres DHIS2 enregistrés.'); this.charger(); },
      error: e => this.erreur.set(e.error?.detail ?? 'Enregistrement impossible.'),
    });
  }

  readonly bilanImport = signal('');
  nombreCorrespondances(p: Parametres): number { return Object.values(p.correspondances).filter(v => !!v?.trim()).length; }

  /** Fichier du district (ou d'une autre structure) : « code;identifiant » par ligne ; séparateur ; , ou tabulation. */
  importerCorrespondances(e: Event): void {
    const champ = e.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    const p = this.p();
    if (!fichier || !p) return;
    if (fichier.size > 512 * 1024) { this.bilanImport.set('Fichier trop lourd (512 Ko au plus).'); return; }
    fichier.text().then(texte => {
      const connus = new Set(this.codes().map(c => c.code));
      const cible = /^[A-Za-z][A-Za-z0-9]{10}(\.[A-Za-z][A-Za-z0-9]{10})?$/;
      let relies = 0, inconnus = 0, invalides = 0;
      const correspondances = {...p.correspondances};
      for (const ligne of texte.replace(/^\uFEFF/, '').split(/\r?\n/)) {
        const [code, valeur] = ligne.split(/[;,\t]/).map(x => (x ?? '').trim().replace(/^"|"$/g, ''));
        if (!code || !valeur || code.toLowerCase() === 'code') continue;
        if (!connus.has(code)) { inconnus++; continue; }
        if (!cible.test(valeur)) { invalides++; continue; }
        correspondances[code] = valeur;
        relies++;
      }
      this.p.set({...p, correspondances});
      this.bilanImport.set(`${relies} indicateur(s) relié(s)` + (inconnus ? `, ${inconnus} code(s) inconnu(s) ignoré(s)` : '')
        + (invalides ? `, ${invalides} identifiant(s) mal formé(s) ignoré(s)` : '') + '. Vérifiez puis enregistrez.');
    }).catch(() => this.bilanImport.set('Fichier illisible.'));
  }

  exporterCorrespondances(): void {
    const p = this.p();
    if (!p) return;
    const lignes = ['code;identifiant;libelle', ...this.codes().filter(c => p.correspondances[c.code]?.trim())
      .map(c => `${c.code};${p.correspondances[c.code].trim()};${c.libelle.replace(/;/g, ',')}`)];
    this.telecharger(new Blob(['\uFEFF' + lignes.join('\r\n')], {type: 'text/csv;charset=utf-8'}), 'correspondances-dhis2.csv');
  }

  aller(e: Event, id: string): void { e.preventDefault(); document.getElementById(id)?.scrollIntoView({behavior: 'smooth'}); }
  imprimer(): void { window.print(); }
  libelle(s: Statut): string { return LIBELLES[s]; }
  libelleMois(m: string): string {
    const [a, mo] = m.split('-').map(Number);
    const t = new Date(a, mo - 1, 1).toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'});
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
}
