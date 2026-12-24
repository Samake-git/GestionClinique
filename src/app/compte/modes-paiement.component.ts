import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ICONE_FAMILLE, ModePaiement } from '../service/caisse-centrale.service';
import { ModeReglement } from '../service/caisse.service';
import { jetonWeb } from '../service/session-web';
import { ModaleComponent } from '../shared/modale.component';
import { messageErreur } from '../shared/message-erreur';

interface Famille { cle: ModeReglement; libelle: string; aide: string; suggestions: string[]; champNumero: string; exemple: string; }

const FAMILLES: Famille[] = [
  {cle: 'ESPECES', libelle: 'Espèces', aide: 'Billets et pièces reçus au guichet.', suggestions: ['Espèces'],
    champNumero: 'Caisse ou guichet', exemple: 'Guichet principal'},
  {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', aide: 'Le patient paie par téléphone ; la référence du SMS est exigée.',
    suggestions: ['Orange Money', 'Moov Money', 'Wave', 'Sama Money'], champNumero: 'Numéro marchand ou téléphone', exemple: '#144*391*123456# ou 70 00 00 00'},
  {cle: 'CARTE', libelle: 'Carte bancaire', aide: 'Paiement par terminal (TPE) : Visa, Mastercard, GIM-UEMOA.',
    suggestions: ['Carte Visa / Mastercard', 'Carte GIM-UEMOA'], champNumero: 'Terminal (TPE)', exemple: 'TPE n° 01 – Ecobank'},
  {cle: 'VIREMENT', libelle: 'Virement', aide: 'Virement ou dépôt sur le compte de la structure ; l’avis est exigé.',
    suggestions: ['Virement BDM', 'Virement BOA', 'Virement Ecobank', 'Chèque'], champNumero: 'Banque et numéro de compte (RIB)', exemple: 'ML016 01001 …'},
];

interface Formulaire {
  id: number | null; famille: ModeReglement; libelle: string; titulaire: string; numero: string; instructions: string;
  referenceObligatoire: boolean; actif: boolean;
}

/**
 * La direction définit les moyens de paiement que sa caisse accepte (Orange Money, Wave, carte, virement…),
 * avec numéro, bénéficiaire et consignes. La caisse ne propose que les moyens actifs, dans l'ordre choisi ici.
 */
@Component({
  selector: 'app-modes-paiement',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent],
  template: `
<section class="ui-page modes">
  <header class="ui-heading">
    <div>
      <h1>Modes de paiement</h1>
      <p>Les moyens de paiement que votre caisse accepte, avec les numéros et consignes affichés au caissier et sur le reçu.</p>
    </div>
    <button class="ui-button primary" type="button" (click)="ouvrir()" [disabled]="charge() && liste().length >= 20">
      <mat-icon aria-hidden="true">add</mat-icon> Ajouter un moyen de paiement</button>
  </header>

  @if (message()) { <p class="bravo" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>{{ message() }}</p> }
  @if (erreur() && !formulaire()) { <p class="alerte" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }

  <div class="resume">
    <div class="ui-panel chiffre"><mat-icon aria-hidden="true">account_balance_wallet</mat-icon><div><strong>{{ actifs() }}</strong><span>moyen(s) actif(s) à la caisse</span></div></div>
    @for (f of familles; track f.cle) {
      <div class="ui-panel chiffre petit"><mat-icon aria-hidden="true">{{ icone(f.cle) }}</mat-icon><div><strong>{{ parFamille(f.cle) }}</strong><span>{{ f.libelle }}</span></div></div>
    }
  </div>

  @if (!charge()) {
    <p class="muted" role="status">Chargement…</p>
  } @else if (!liste().length) {
    <div class="ui-panel vide">
      <mat-icon aria-hidden="true">payments</mat-icon>
      <h2>Aucun moyen de paiement défini</h2>
      <p>Pour l’instant, la caisse propose les quatre modes généraux : espèces, mobile money, carte et virement.
        Ajoutez vos propres moyens (par exemple « Orange Money » avec votre numéro marchand) pour qu’ils apparaissent à la caisse et sur les reçus.</p>
      <div class="rapide">
        <span>Démarrer vite :</span>
        <button class="ui-button" type="button" (click)="ouvrir(null, 'ESPECES', 'Espèces')"><mat-icon aria-hidden="true">payments</mat-icon>Espèces</button>
        <button class="ui-button" type="button" (click)="ouvrir(null, 'MOBILE_MONEY', 'Orange Money')"><mat-icon aria-hidden="true">smartphone</mat-icon>Orange Money</button>
        <button class="ui-button" type="button" (click)="ouvrir(null, 'MOBILE_MONEY', 'Moov Money')"><mat-icon aria-hidden="true">smartphone</mat-icon>Moov Money</button>
        <button class="ui-button" type="button" (click)="ouvrir(null, 'CARTE', 'Carte Visa / Mastercard')"><mat-icon aria-hidden="true">credit_card</mat-icon>Carte</button>
      </div>
    </div>
  } @else {
    <ol class="liste" aria-label="Moyens de paiement, dans l’ordre affiché à la caisse">
      @for (m of liste(); track m.id; let i = $index, premier = $first, dernier = $last) {
        <li class="ui-panel moyen" [class.inactif]="!m.actif" [attr.data-famille]="m.famille">
          <div class="ordre">
            <button type="button" (click)="deplacer(i, -1)" [disabled]="premier || occupe()" aria-label="Monter"><mat-icon>keyboard_arrow_up</mat-icon></button>
            <span>{{ i + 1 }}</span>
            <button type="button" (click)="deplacer(i, 1)" [disabled]="dernier || occupe()" aria-label="Descendre"><mat-icon>keyboard_arrow_down</mat-icon></button>
          </div>
          <span class="logo" aria-hidden="true"><mat-icon>{{ icone(m.famille) }}</mat-icon></span>
          <div class="infos">
            <div class="ligne1">
              <strong>{{ m.libelle }}</strong>
              <span class="ui-tag neutral">{{ libelleFamille(m.famille) }}</span>
              @if (m.actif) { <span class="ui-tag">Actif</span> } @else { <span class="ui-tag warning">Désactivé</span> }
              @if (m.referenceObligatoire) { <span class="ui-tag neutral" title="Le caissier doit saisir la référence de la transaction"><mat-icon class="mini" aria-hidden="true">tag</mat-icon>Référence exigée</span> }
            </div>
            @if (m.numero || m.titulaire) {
              <p class="coord">@if (m.numero) { <span><mat-icon class="mini" aria-hidden="true">pin</mat-icon>{{ m.numero }}</span> }
                @if (m.titulaire) { <span><mat-icon class="mini" aria-hidden="true">person</mat-icon>{{ m.titulaire }}</span> }</p>
            }
            @if (m.instructions) { <p class="consignes">{{ m.instructions }}</p> }
            @if (m.modifiePar) { <p class="trace">Modifié par {{ m.modifiePar }}@if (m.modifieLe) { le {{ date(m.modifieLe) }} }</p> }
          </div>
          <div class="actions">
            <button class="ui-button" type="button" (click)="ouvrir(m)"><mat-icon aria-hidden="true">edit</mat-icon>Modifier</button>
            <button class="ui-button" [class.danger]="m.actif" type="button" (click)="basculer(m)" [disabled]="occupe()">
              <mat-icon aria-hidden="true">{{ m.actif ? 'toggle_off' : 'toggle_on' }}</mat-icon>{{ m.actif ? 'Désactiver' : 'Réactiver' }}</button>
          </div>
        </li>
      }
    </ol>
    <p class="note"><mat-icon aria-hidden="true">info</mat-icon>Un moyen désactivé n’est plus proposé à la caisse, mais reste sur les anciens reçus et dans le journal. Rien n’est jamais effacé.</p>
  }
</section>

<app-modale [ouverte]="!!formulaire()" [titre]="formulaire()?.id ? 'Modifier le moyen de paiement' : 'Nouveau moyen de paiement'"
            sousTitre="Ce que vous saisissez ici s’affiche au caissier au moment d’encaisser, et sur le reçu."
            icone="account_balance_wallet" largeur="46rem" [occupee]="occupe()" (fermee)="fermer()">
  @if (formulaire(); as f) {
    <form id="form-mode" class="form" (ngSubmit)="enregistrer()">
      <fieldset class="familles"><legend>Type de paiement</legend>
        @for (fa of familles; track fa.cle) {
          <label [class.actif]="f.famille === fa.cle"><input type="radio" name="famille" [value]="fa.cle" [(ngModel)]="f.famille" (ngModelChange)="changerFamille()">
            <mat-icon aria-hidden="true">{{ icone(fa.cle) }}</mat-icon><span>{{ fa.libelle }}</span></label>
        }
      </fieldset>
      <p class="aide-famille">{{ famille().aide }}</p>

      <label class="ui-field">Nom affiché <small>(ce que voit le caissier et ce qui figure sur le reçu)</small>
        <input name="libelle" [(ngModel)]="f.libelle" maxlength="60" required placeholder="Ex. Orange Money"></label>
      @if (famille().suggestions.length > 1) {
        <div class="suggestions" role="group" aria-label="Suggestions">
          @for (s of famille().suggestions; track s) { <button type="button" class="puce" [class.actif]="f.libelle === s" (click)="f.libelle = s">{{ s }}</button> }
        </div>
      }
      <div class="deux">
        <label class="ui-field">{{ famille().champNumero }} <small>(facultatif)</small>
          <input name="numero" [(ngModel)]="f.numero" maxlength="120" [placeholder]="famille().exemple"></label>
        <label class="ui-field">Bénéficiaire <small>(facultatif)</small>
          <input name="titulaire" [(ngModel)]="f.titulaire" maxlength="120" placeholder="Nom de la structure ou du titulaire"></label>
      </div>
      <label class="ui-field">Consignes <small>(facultatif, une par ligne)</small>
        <textarea name="instructions" rows="3" [(ngModel)]="f.instructions" maxlength="1000"
                  placeholder="Ex. Vérifier le SMS de confirmation avant de remettre le reçu."></textarea></label>

      <div class="options">
        <label class="case" [class.verrou]="referenceForcee()">
          <input type="checkbox" name="ref" [checked]="referenceForcee() || f.referenceObligatoire" [disabled]="referenceForcee() || f.famille === 'ESPECES'"
                 (change)="f.referenceObligatoire = !f.referenceObligatoire">
          <span><b>Exiger la référence de la transaction</b>
            <small>{{ referenceForcee() ? 'Toujours exigée pour le mobile money et le virement, pour pouvoir contrôler chaque paiement.'
              : f.famille === 'ESPECES' ? 'Sans objet pour les espèces.' : 'Le caissier devra saisir le numéro du ticket du terminal.' }}</small></span>
        </label>
        <label class="case">
          <input type="checkbox" name="actif" [(ngModel)]="f.actif">
          <span><b>Proposer ce moyen à la caisse</b><small>Décochez pour le mettre de côté sans le supprimer.</small></span>
        </label>
      </div>

      <div class="apercu" aria-label="Aperçu à la caisse">
        <span class="titre-apercu">Aperçu à la caisse</span>
        <span class="bouton-apercu"><mat-icon aria-hidden="true">{{ icone(f.famille) }}</mat-icon>{{ f.libelle || 'Nom du moyen' }}</span>
        @if (f.numero || f.titulaire) { <span class="detail-apercu">{{ f.numero }}@if (f.numero && f.titulaire) { · }{{ f.titulaire }}</span> }
      </div>
      @if (erreur()) { <p class="alerte" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }
    </form>
  }
  <ng-container actions>
    <button class="ui-button" type="button" (click)="fermer()" [disabled]="occupe()">Annuler</button>
    <button class="ui-button primary" type="submit" form="form-mode" [disabled]="occupe()">
      <mat-icon aria-hidden="true">save</mat-icon>{{ occupe() ? 'Enregistrement…' : 'Enregistrer' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .modes { max-width: 1100px; }
    .resume { display: grid; grid-template-columns: 1.4fr repeat(4, 1fr); gap: .7rem; margin-bottom: 1.1rem; }
    @media (max-width: 900px) { .resume { grid-template-columns: 1fr 1fr; } }
    .chiffre { display: flex; gap: .7rem; align-items: center; padding: .8rem 1rem; }
    .chiffre mat-icon { color: var(--accent); }
    .chiffre div { display: grid; }
    .chiffre strong { font: 700 1.5rem/1 var(--title-font); }
    .chiffre span { color: var(--muted); font-size: .82rem; }
    .chiffre.petit strong { font-size: 1.15rem; }
    .vide { text-align: center; padding: 2rem 1.2rem; }
    .vide > mat-icon { font-size: 2.6rem; width: 2.6rem; height: 2.6rem; color: var(--accent); }
    .vide h2 { margin: .4rem 0; }
    .vide p { color: var(--muted); max-width: 40rem; margin: 0 auto 1rem; }
    .rapide { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: center; align-items: center; }
    .rapide span { color: var(--muted); font-weight: 600; }
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .65rem; }
    .moyen { display: grid; grid-template-columns: auto auto 1fr auto; gap: .9rem; align-items: center; border-left: 4px solid var(--accent); }
    .moyen[data-famille="MOBILE_MONEY"] { border-left-color: #f97316; }
    .moyen[data-famille="CARTE"] { border-left-color: #2563eb; }
    .moyen[data-famille="VIREMENT"] { border-left-color: #7c3aed; }
    .moyen.inactif { opacity: .62; background: var(--surface-muted); }
    .ordre { display: grid; justify-items: center; color: var(--muted); font-weight: 700; }
    .ordre button { border: 0; background: none; cursor: pointer; color: var(--muted); padding: 0; display: grid; }
    .ordre button:disabled { opacity: .25; cursor: default; }
    .logo { width: 2.8rem; height: 2.8rem; border-radius: 12px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
    .moyen[data-famille="MOBILE_MONEY"] .logo { background: #fff1e6; color: #c2410c; }
    .moyen[data-famille="CARTE"] .logo { background: #e8f0ff; color: #1d4ed8; }
    .moyen[data-famille="VIREMENT"] .logo { background: #f1eaff; color: #6d28d9; }
    .infos { min-width: 0; }
    .ligne1 { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; }
    .ligne1 strong { font-size: 1.05rem; margin-right: .2rem; }
    .mini { font-size: .95rem; width: .95rem; height: .95rem; vertical-align: -2px; margin-right: .15rem; }
    .coord { display: flex; flex-wrap: wrap; gap: .3rem 1rem; margin: .35rem 0 0; color: var(--ink); font-weight: 600; font-size: .9rem; }
    .consignes { white-space: pre-line; margin: .3rem 0 0; color: var(--muted); font-size: .88rem; }
    .trace { margin: .3rem 0 0; color: #7c8d8b; font-size: .78rem; }
    .actions { display: flex; gap: .4rem; flex-wrap: wrap; justify-content: flex-end; }
    @media (max-width: 700px) { .moyen { grid-template-columns: auto 1fr; } .logo { display: none; } .actions { grid-column: 1 / -1; justify-content: flex-start; } }
    .note { display: flex; gap: .4rem; align-items: center; color: var(--muted); font-size: .85rem; margin-top: .9rem; }
    .bravo { display: flex; gap: .5rem; align-items: center; background: #e7f7ee; border: 1px solid #b6e3c8; color: #14532d; border-radius: 10px; padding: .6rem .9rem; }
    .alerte { display: flex; gap: .45rem; align-items: center; color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; margin: 0; }
    .form { display: grid; gap: .85rem; }
    .familles { display: grid; grid-template-columns: repeat(4, 1fr); gap: .45rem; border: 0; padding: 0; margin: 0; }
    @media (max-width: 600px) { .familles { grid-template-columns: 1fr 1fr; } }
    .familles legend { font-weight: 600; margin-bottom: .4rem; font-size: .875rem; }
    .familles label { display: grid; justify-items: center; gap: .25rem; padding: .7rem .4rem; border-radius: 12px; border: 1px solid var(--line); cursor: pointer; font-weight: 600; font-size: .88rem; text-align: center; background: #fff; }
    .familles label.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; box-shadow: 0 0 0 1px var(--accent) inset; }
    .familles input { position: absolute; opacity: 0; pointer-events: none; }
    .aide-famille { margin: -.4rem 0 0; color: var(--muted); font-size: .85rem; }
    .ui-field small { font-weight: 400; color: var(--muted); }
    .ui-field input, .ui-field textarea { min-height: 42px; padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .suggestions { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: -.45rem; }
    .puce { border: 1px solid var(--line); background: #fff; border-radius: 100px; padding: .3rem .75rem; cursor: pointer; font: inherit; font-size: .83rem; }
    .puce.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; font-weight: 600; }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: .8rem; }
    @media (max-width: 600px) { .deux { grid-template-columns: 1fr; } }
    .options { display: grid; gap: .5rem; }
    .case { display: flex; gap: .6rem; align-items: flex-start; padding: .6rem .75rem; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
    .case input { margin-top: .2rem; width: 1.05rem; height: 1.05rem; accent-color: var(--accent); }
    .case span { display: grid; gap: .1rem; }
    .case small { color: var(--muted); }
    .case.verrou { background: var(--surface-muted); cursor: default; }
    .apercu { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; padding: .7rem .9rem; border-radius: 12px; background: #f6f9f8; border: 1px dashed var(--control-line); }
    .titre-apercu { font-size: .78rem; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); font-weight: 700; }
    .bouton-apercu { display: inline-flex; align-items: center; gap: .35rem; padding: .5rem .85rem; border-radius: 10px; border: 1px solid var(--accent); background: var(--accent-soft); color: #14564e; font-weight: 600; }
    .detail-apercu { color: var(--muted); font-size: .86rem; }
  `],
})
export class ModesPaiementComponent {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/admin/modes-paiement';
  readonly familles = FAMILLES;

  readonly liste = signal<ModePaiement[]>([]);
  readonly charge = signal(false);
  readonly formulaire = signal<Formulaire | null>(null);
  readonly occupe = signal(false);
  readonly erreur = signal('');
  readonly message = signal('');
  private readonly versionForm = signal(0);

  readonly actifs = computed(() => this.liste().filter(m => m.actif).length);
  readonly famille = computed(() => { this.versionForm(); return FAMILLES.find(f => f.cle === this.formulaire()?.famille) ?? FAMILLES[0]; });
  readonly referenceForcee = computed(() => { this.versionForm(); const f = this.formulaire()?.famille; return f === 'MOBILE_MONEY' || f === 'VIREMENT'; });

  constructor() { this.charger(); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }

  charger(): void {
    this.http.get<ModePaiement[]>(this.base, this.options()).subscribe({
      next: l => { this.liste.set(l); this.charge.set(true); },
      error: () => { this.charge.set(true); this.erreur.set('Impossible de charger les moyens de paiement.'); },
    });
  }

  parFamille(f: ModeReglement): number { return this.liste().filter(m => m.actif && m.famille === f).length; }
  icone(f: ModeReglement): string { return ICONE_FAMILLE[f]; }
  libelleFamille(f: ModeReglement): string { return FAMILLES.find(x => x.cle === f)?.libelle ?? f; }
  date(iso: string): string { return new Date(iso).toLocaleDateString('fr-FR', {day: '2-digit', month: 'short', year: 'numeric'}); }

  ouvrir(m: ModePaiement | null = null, famille: ModeReglement = 'MOBILE_MONEY', libelle = ''): void {
    this.erreur.set('');
    this.message.set('');
    this.formulaire.set(m ? {id: m.id, famille: m.famille, libelle: m.libelle, titulaire: m.titulaire ?? '', numero: m.numero ?? '',
        instructions: m.instructions ?? '', referenceObligatoire: m.referenceObligatoire, actif: m.actif}
      : {id: null, famille, libelle, titulaire: '', numero: '', instructions: '', referenceObligatoire: famille !== 'ESPECES', actif: true});
    this.versionForm.update(v => v + 1);
  }

  changerFamille(): void {
    const f = this.formulaire();
    if (!f) return;
    const fa = FAMILLES.find(x => x.cle === f.famille)!;
    if (!f.libelle || FAMILLES.some(x => x.suggestions.includes(f.libelle))) f.libelle = fa.suggestions[0];
    f.referenceObligatoire = f.famille !== 'ESPECES';
    this.versionForm.update(v => v + 1);
  }

  fermer(): void { if (!this.occupe()) { this.formulaire.set(null); this.erreur.set(''); } }

  enregistrer(): void {
    const f = this.formulaire();
    if (!f || this.occupe()) return;
    if (!f.libelle.trim()) { this.erreur.set('Donnez un nom au moyen de paiement.'); return; }
    this.occupe.set(true);
    this.erreur.set('');
    const corps = {famille: f.famille, libelle: f.libelle.trim(), titulaire: f.titulaire, numero: f.numero, instructions: f.instructions,
      referenceObligatoire: f.referenceObligatoire, actif: f.actif};
    const requete = f.id ? this.http.put<ModePaiement>(`${this.base}/${f.id}`, corps, this.options())
      : this.http.post<ModePaiement>(this.base, corps, this.options());
    requete.pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: m => {
        this.formulaire.set(null);
        this.message.set(f.id ? `« ${m.libelle} » a été mis à jour.` : `« ${m.libelle} » est maintenant proposé à la caisse.`);
        this.charger();
      },
      error: e => this.erreur.set(e.error?.detail ?? 'Enregistrement impossible.'),
    });
  }

  basculer(m: ModePaiement): void {
    this.occupe.set(true);
    this.erreur.set('');
    this.message.set('');
    this.http.put<ModePaiement>(`${this.base}/${m.id}`, {famille: m.famille, libelle: m.libelle, titulaire: m.titulaire, numero: m.numero,
      instructions: m.instructions, referenceObligatoire: m.referenceObligatoire, actif: !m.actif, ordre: m.ordre}, this.options())
      .pipe(finalize(() => this.occupe.set(false))).subscribe({
        next: r => { this.message.set(r.actif ? `« ${r.libelle} » est de nouveau proposé à la caisse.` : `« ${r.libelle} » n’est plus proposé à la caisse.`); this.charger(); },
        error: e => this.erreur.set(e.error?.detail ?? 'Modification impossible.'),
      });
  }

  deplacer(i: number, sens: -1 | 1): void {
    const l = [...this.liste()];
    const j = i + sens;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    this.liste.set(l);
    this.occupe.set(true);
    this.http.put<ModePaiement[]>(`${this.base}/ordre`, l.map(m => m.id), this.options())
      .pipe(finalize(() => this.occupe.set(false))).subscribe({
        next: r => this.liste.set(r),
        error: e => { this.erreur.set(messageErreur(e, 'Le nouvel ordre n’a pas été enregistré.')); this.charger(); },
      });
  }
}
