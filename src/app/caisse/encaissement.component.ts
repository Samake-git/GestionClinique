import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import { CaisseCentraleService, Du, ICONE_FAMILLE, ICONES_SOURCE, MODES_REGLEMENT, ModePaiement, RecuCaisse, Situation } from '../service/caisse-centrale.service';
import { ModaleComponent } from '../shared/modale.component';

interface Choix { du: Du; coche: boolean; montant: number | null; ouvert: boolean; }

/**
 * Encaissement d'un patient, dans une fenêtre : tout ce qu'il doit (tous services) déjà coché, mode de paiement,
 * billets rapides et monnaie à rendre, puis le reçu sans quitter l'écran d'où l'on vient (caisse, accueil…).
 */
@Component({
  selector: 'app-encaissement',
  standalone: true,
  imports: [ModaleComponent, FormsModule, MatIconModule, DatePipe],
  template: `
<app-modale [ouverte]="patientId() != null" [titre]="recu() ? 'Encaissement enregistré' : (situation()?.patient?.nom ?? 'Encaissement')"
            [sousTitre]="sousTitre()" [icone]="recu() ? 'task_alt' : 'point_of_sale'" largeur="54rem" [occupee]="envoi()" (fermee)="fermer()">
  @if (erreur()) { <p class="alerte" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }

  @if (recu(); as r) {
    <div class="succes" role="status">
      <mat-icon aria-hidden="true">check_circle</mat-icon>
      <div><strong>Reçu {{ r.numero }}</strong> · {{ fcfa(r.total) }} · {{ r.modeLibelle || libelleMode(r.mode) }}
        @if (r.monnaie) { <p class="rendre">Monnaie à rendre : <b>{{ fcfa(r.monnaie) }}</b></p> }</div>
    </div>
    <ul class="lignes-recu">@for (l of r.lignes; track $index) { <li><span>{{ l.service }} · {{ l.libelle }}</span><b>{{ fcfa(l.montant) }}</b></li> }</ul>
  } @else if (!situation()) {
    <p role="status">Chargement de ce que doit le patient…</p>
  } @else {
    @let s = situation()!;
    <div class="resume">
      <span class="avatar" aria-hidden="true">{{ initiales(s.patient.nom) }}</span>
      <div><strong>{{ s.patient.nom }}</strong>
        <small>{{ s.patient.numeroDossier ?? 'Sans nº de dossier' }}@if (s.patient.age) { · {{ s.patient.age }} }@if (s.patient.telephone) { · {{ s.patient.telephone }} }</small></div>
      <div class="du"><span>Doit en tout</span><strong>{{ fcfa(s.totalDu) }}</strong></div>
    </div>

    @if (!choix().length) {
      <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Ce patient ne doit plus rien.</p></div>
    } @else {
      <div class="tout"><label><input type="checkbox" [checked]="toutCoche()" (change)="toutCocher($any($event.target).checked)"> Tout payer</label>
        <small>{{ coches() }} sur {{ choix().length }} élément(s)</small></div>
      <div class="dettes">
        @for (c of choix(); track c.du.source + c.du.id) {
          <article class="dette" [class.coche]="c.coche">
            <label class="case"><input type="checkbox" [(ngModel)]="c.coche" (ngModelChange)="recalculer()" [attr.aria-label]="'Payer : ' + c.du.libelle"></label>
            <span class="pastille" [attr.data-source]="c.du.source" aria-hidden="true"><mat-icon>{{ icone(c.du) }}</mat-icon></span>
            <div class="texte">
              <span class="service">{{ c.du.service }}</span>
              <strong>{{ c.du.libelle }}</strong>
              <small>Total {{ fcfa(c.du.total) }}@if (c.du.partAssureur) { · assurance {{ fcfa(c.du.partAssureur) }} }@if (c.du.encaisse) { · déjà payé {{ fcfa(c.du.encaisse) }} }@if (c.du.depuis) { · {{ c.du.depuis | date:'dd/MM HH:mm' }} }</small>
              @if (c.du.elements.length) {
                <!-- Ce que le patient paie, élément par élément : le caissier l'annonce et le reçu le reprend tel quel. -->
                <table class="elements">
                  <thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">Prix unitaire</th><th class="n">Montant</th></tr></thead>
                  <tbody>@for (d of c.du.elements; track $index) {
                    <tr><td>{{ d.libelle }}</td><td class="n">{{ d.quantite ?? '—' }}</td><td class="n">{{ d.prixUnitaire !== null ? fcfa(d.prixUnitaire) : '—' }}</td>
                      <td class="n">{{ fcfa(d.montant) }}</td></tr>
                  }</tbody>
                </table>
              } @else if (c.du.details.length) {
                <ul class="details">@for (d of c.du.details; track $index) { @if (d) { <li>{{ d }}</li> } }</ul>
              }
            </div>
            <label class="somme"><span>Reste {{ fcfa(c.du.reste) }}</span>
              <input type="number" min="1" [max]="c.du.maximum" step="1" [(ngModel)]="c.montant" (ngModelChange)="recalculer()" [disabled]="!c.coche"
                     [attr.aria-label]="'Montant payé pour ' + c.du.libelle"></label>
          </article>
        }
      </div>

      @if (peutEncaisser) {
        <form class="paiement" id="form-encaissement" (ngSubmit)="encaisser()">
          <fieldset class="modes"><legend>Mode de paiement</legend>
            @for (m of moyens(); track $index) {
              <label [class.actif]="choisi() === m"><input type="radio" name="mode" [checked]="choisi() === m" (change)="choisir(m)">
                <mat-icon aria-hidden="true">{{ iconeFamille(m.famille) }}</mat-icon>{{ m.libelle }}</label>
            }
          </fieldset>
          @if (choisi(); as m) {
            @if (m.numero || m.titulaire || m.instructions) {
              <div class="consignes-moyen" role="note">
                <mat-icon aria-hidden="true">info</mat-icon>
                <div>
                  @if (m.numero) { <p><span>Numéro / compte</span><b>{{ m.numero }}</b></p> }
                  @if (m.titulaire) { <p><span>Au nom de</span><b>{{ m.titulaire }}</b></p> }
                  @if (m.instructions) { <p class="pre">{{ m.instructions }}</p> }
                </div>
              </div>
            }
          }
          @if (referenceRequise()) {
            <label class="ui-field">Référence de la transaction
              <input name="referenceExterne" [(ngModel)]="referenceExterne" maxlength="80" required [placeholder]="mode === 'CARTE' ? 'Numéro du ticket du terminal' : 'Numéro du SMS de l’opérateur ou de l’avis'"></label>
          } @else if (mode !== 'ESPECES') {
            <label class="ui-field">Référence de la transaction <small>(facultatif)</small>
              <input name="referenceExterne" [(ngModel)]="referenceExterne" maxlength="80" placeholder="Numéro du ticket du terminal"></label>
          }
          @if (mode === 'ESPECES') {
            <div class="especes">
              <div class="billets" role="group" aria-label="Somme remise par le patient">
                <span>Somme remise</span>
                @for (b of billets(); track b) {
                  <button type="button" class="billet" [class.actif]="remis === b" (click)="remis = b">{{ b === totalChoisi() ? 'Compte juste' : fcfa(b) }}</button>
                }
                <input type="number" name="remis" min="0" step="1" [(ngModel)]="remis" placeholder="Autre" aria-label="Autre somme remise">
              </div>
              <div class="monnaie" [class.manque]="monnaie() !== null && monnaie()! < 0">
                <span>{{ monnaie() !== null && monnaie()! < 0 ? 'Il manque' : 'Monnaie à rendre' }}</span>
                <strong>{{ monnaie() === null ? '—' : fcfa(abs(monnaie()!)) }}</strong>
              </div>
            </div>
          }
          @if (invalide()) { <p class="alerte petit" role="alert">{{ invalide() }}</p> }
        </form>
      } @else {
        <p class="muet">Votre compte peut consulter la caisse mais pas encaisser.</p>
      }
    }
  }

  <ng-container actions>
    @if (recu(); as r) {
      <button type="button" class="ui-button" (click)="imprimer(r)"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le reçu</button>
      <button type="button" class="ui-button primary" (click)="fermer()"><mat-icon aria-hidden="true">done</mat-icon> Terminé</button>
    } @else {
      <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi()">Fermer</button>
      @if (peutEncaisser && choix().length) {
        <button type="submit" form="form-encaissement" class="ui-button primary encaisser" [disabled]="!!invalide() || envoi()">
          <mat-icon aria-hidden="true">payments</mat-icon>{{ envoi() ? 'Encaissement…' : 'Encaisser ' + fcfa(totalChoisi()) }}</button>
      }
    }
  </ng-container>
</app-modale>`,
  styles: [`
    .alerte { display: flex; gap: .5rem; align-items: center; margin: 0; padding: .6rem .8rem; border-radius: 10px; color: #842637; background: #fff1f3; border: 1px solid #ebbec7; }
    .alerte.petit { font-size: .85rem; }
    .resume { display: grid; grid-template-columns: auto 1fr auto; gap: .8rem; align-items: center; padding-bottom: .7rem; border-bottom: 1px solid var(--line); }
    .resume strong { display: block; font-size: 1.05rem; }
    .resume small, .muet { color: var(--muted); font-size: .85rem; }
    .avatar { display: grid; place-items: center; width: 2.8rem; height: 2.8rem; border-radius: 50%; background: var(--accent-soft); color: #14564e; font-weight: 700; }
    .du { display: grid; justify-items: end; }
    .du span { font-size: .75rem; color: var(--muted); }
    .du strong { font: 700 1.35rem/1.2 var(--title-font); color: #7a4a00; font-variant-numeric: tabular-nums; }
    .tout { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
    .tout small { color: var(--muted); font-weight: 400; }
    .dettes { display: grid; gap: .5rem; }
    .dette { display: grid; grid-template-columns: auto auto 1fr 10rem; gap: .65rem; align-items: start; padding: .7rem; border-radius: 12px;
      border: 1px solid var(--line); background: #fafcfb; opacity: .7; }
    .dette.coche { opacity: 1; background: #fff; border-color: #b5dcd1; }
    .case input, .tout input { width: 1.15rem; height: 1.15rem; accent-color: var(--accent); }
    .case { padding-top: .5rem; }
    .pastille { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 10px; background: #e7f3f0; color: var(--accent); }
    .pastille[data-source=PHARMACIE] { background: #eef2fd; color: #2f4fa8; }
    .pastille[data-source=SEJOUR] { background: #f4eefd; color: #6a3fb0; }
    .pastille[data-source=REEDUCATION] { background: #fdf1e8; color: #a3520f; }
    .pastille[data-source=PRESTATION] { background: #fdeef4; color: #a12d63; }
    .texte { display: grid; gap: .12rem; min-width: 0; }
    .texte .service { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 700; }
    .texte small { color: var(--muted); font-size: .78rem; }
    .detail { justify-self: start; padding: 0; border: 0; background: none; color: var(--accent); font: inherit; font-size: .78rem; font-weight: 600; cursor: pointer; }
    .details { margin: .2rem 0 0; padding-left: 1rem; font-size: .8rem; }
    .elements { width: 100%; margin-top: .35rem; border-collapse: collapse; font-size: .8rem; }
    .elements th { text-align: left; font-size: .68rem; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); padding: .2rem .3rem; border-bottom: 1px solid var(--line); }
    .elements td { padding: .25rem .3rem; border-bottom: 1px dotted #dbe5e2; }
    .elements .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .somme { display: grid; gap: .2rem; justify-items: end; font-size: .78rem; color: var(--muted); }
    .somme input { width: 100%; text-align: right; font-weight: 700; }
    .paiement { display: grid; gap: .8rem; padding-top: .8rem; border-top: 1px dashed var(--line); }
    .modes { display: flex; flex-wrap: wrap; gap: .4rem; border: 0; padding: 0; margin: 0; }
    .modes legend { font-weight: 600; margin-bottom: .4rem; }
    .modes label { display: inline-flex; align-items: center; gap: .35rem; padding: .55rem .85rem; border-radius: 10px; border: 1px solid var(--line); background: #fff; cursor: pointer; font-weight: 600; }
    .modes label.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .modes input { position: absolute; opacity: 0; pointer-events: none; }
    .consignes-moyen { display: flex; gap: .6rem; padding: .7rem .9rem; border-radius: 10px; background: #f1f7ff; border: 1px solid #cfe0f5; color: #1e3a5f; }
    .consignes-moyen mat-icon { color: #2563eb; flex: none; }
    .consignes-moyen p { margin: .1rem 0; display: flex; gap: .5rem; flex-wrap: wrap; }
    .consignes-moyen p span { color: #52627a; min-width: 8rem; }
    .consignes-moyen p.pre { white-space: pre-line; color: #33475f; }
    .especes { display: grid; grid-template-columns: 1fr 12rem; gap: .8rem; align-items: stretch; }
    .billets { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
    .billets > span { width: 100%; font-weight: 600; }
    .billet { padding: .5rem .75rem; border-radius: 999px; border: 1px solid var(--line); background: #fff; font: inherit; font-weight: 600; cursor: pointer; }
    .billet.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .billets input { width: 8rem; }
    .monnaie { display: grid; align-content: center; padding: .55rem .8rem; border-radius: 12px; background: #ecf7f4; }
    .monnaie span { font-size: .78rem; color: #14564e; }
    .monnaie strong { font-size: 1.4rem; font-variant-numeric: tabular-nums; }
    .monnaie.manque { background: #fff1f3; }
    .monnaie.manque span, .monnaie.manque strong { color: #8f1d2c; }
    .encaisser { min-width: 14rem; justify-content: center; }
    .vide { display: grid; justify-items: center; gap: .3rem; padding: 1.5rem; color: var(--muted); }
    .succes { display: flex; gap: .7rem; align-items: center; padding: .9rem 1rem; border-radius: 12px; background: var(--accent-soft); color: #14564e; }
    .succes mat-icon { font-size: 2rem; width: 2rem; height: 2rem; }
    .rendre { margin: .3rem 0 0; font-size: 1.1rem; }
    .lignes-recu { list-style: none; margin: 0; padding: 0; display: grid; gap: .3rem; }
    .lignes-recu li { display: flex; justify-content: space-between; gap: .6rem; padding: .35rem 0; border-bottom: 1px solid var(--line); }
    @media (max-width: 620px) { .dette { grid-template-columns: auto auto 1fr; } .somme { grid-column: 1 / -1; } .especes { grid-template-columns: 1fr; } }
  `],
})
export class EncaissementComponent {
  private readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly router = inject(Router);
  readonly patientId = input<number | null>(null);
  readonly fermee = output<void>();
  /** Émis après un encaissement réussi (pour rafraîchir la liste d'origine). */
  readonly encaisse = output<RecuCaisse>();

  readonly modes = MODES_REGLEMENT;
  /** Moyens acceptés par la structure (Orange Money, Wave, carte…), sinon les quatre familles. */
  readonly moyens = signal<ModePaiement[]>(MODES_REGLEMENT.map((m, i) => ({id: null, famille: m.cle, libelle: m.libelle, titulaire: null, numero: null,
    instructions: null, referenceObligatoire: m.cle === 'MOBILE_MONEY' || m.cle === 'VIREMENT', actif: true, ordre: i})));
  readonly choisi = signal<ModePaiement | null>(null);
  readonly situation = signal<Situation | null>(null);
  readonly choix = signal<Choix[]>([]);
  readonly recu = signal<RecuCaisse | null>(null);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  private readonly version = signal(0);
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  private reference?: string;

  readonly totalChoisi = computed(() => { this.version(); return this.choix().filter(c => c.coche).reduce((s, c) => s + (Number(c.montant) || 0), 0); });
  readonly coches = computed(() => { this.version(); return this.choix().filter(c => c.coche).length; });
  readonly toutCoche = computed(() => { this.version(); return this.choix().length > 0 && this.choix().every(c => c.coche); });
  /** Compte juste, puis les billets CFA usuels au-dessus du total. */
  readonly billets = computed(() => {
    const t = this.totalChoisi();
    if (t <= 0) return [];
    const suivants = [1000, 2000, 5000, 10000].map(b => Math.ceil(t / b) * b).filter(v => v > t);
    return [...new Set([t, ...suivants])].slice(0, 4);
  });

  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }

  constructor() {
    // Sans droit sur la caisse, la fenêtre n'est jamais ouverte : inutile de demander les modes (refus 403).
    if (this.auth.hasPermission('CAISSE.READ'))
      this.caisse.modes().subscribe({next: liste => { if (liste.length) { this.moyens.set(liste); this.choisir(liste[0]); } }});
    effect(() => {
      const id = this.patientId();
      if (id != null) this.charger(id);
    });
  }

  sousTitre(): string {
    const r = this.recu();
    if (r) return `${r.patient.nom} · ${new Date(r.emisLe).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}`;
    const s = this.situation();
    return s ? 'Tout ce que doit le patient, dans tous les services, déjà coché.' : '';
  }

  private charger(id: number): void {
    this.situation.set(null);
    this.recu.set(null);
    this.choix.set([]);
    this.erreur.set('');
    this.choisir(this.moyens()[0] ?? null);
    this.referenceExterne = '';
    this.remis = null;
    this.reference = undefined;
    this.caisse.patient(id).subscribe({
      next: s => {
        this.situation.set(s);
        this.choix.set(s.dettes.map(du => ({du, coche: true, montant: du.reste > 0 ? du.reste : du.maximum, ouvert: false})));
        this.recalculer();
      },
      error: () => this.erreur.set('Impossible de charger ce que doit ce patient.'),
    });
  }

  toutCocher(valeur: boolean): void { this.choix().forEach(c => c.coche = valeur); this.recalculer(); }
  recalculer(): void { this.version.update(v => v + 1); }

  monnaie(): number | null {
    return this.remis === null || this.remis === undefined || (this.remis as unknown) === '' ? null : Number(this.remis) - this.totalChoisi();
  }

  invalide(): string {
    const choisis = this.choix().filter(c => c.coche);
    if (!choisis.length) return 'Cochez au moins un élément à payer.';
    for (const c of choisis) {
      const m = Number(c.montant);
      if (!Number.isSafeInteger(m) || m <= 0) return `Montant invalide pour « ${c.du.libelle} ».`;
      if (m > c.du.maximum) return `Le montant dépasse ce qui reste à payer pour « ${c.du.libelle} ».`;
    }
    if (!this.choisi()) return 'Choisissez le mode de paiement.';
    if (this.referenceRequise() && !this.referenceExterne.trim()) return 'Saisissez la référence de la transaction.';
    const monnaie = this.monnaie();
    if (this.mode === 'ESPECES' && monnaie !== null && monnaie < 0) return 'La somme remise ne couvre pas le total.';
    return '';
  }

  encaisser(): void {
    const s = this.situation();
    if (!s || this.invalide() || this.envoi()) return;
    // Même référence si l'envoi est répété après une coupure : le serveur ne compte le passage qu'une fois.
    this.reference ??= crypto.randomUUID();
    this.envoi.set(true);
    this.erreur.set('');
    this.caisse.encaisser(s.patient.id, {
      mode: this.mode, reference: this.reference,
      referenceExterne: this.mode === 'ESPECES' ? null : (this.referenceExterne.trim() || null),
      modePaiementId: this.choisi()?.id ?? null,
      remis: this.mode === 'ESPECES' && this.monnaie() !== null ? Number(this.remis) : null,
      lignes: this.choix().filter(c => c.coche).map(c => ({source: c.du.source, id: c.du.id, montant: Number(c.montant)})),
    }).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: recu => { this.reference = undefined; this.recu.set(recu); this.encaisse.emit(recu); },
      error: e => {
        this.erreur.set(e.error?.detail ?? (e.status === 403 ? 'Votre compte ne permet pas d’encaisser.'
          : e.status === 0 ? 'Connexion interrompue. Réessayez : le paiement ne sera pas compté deux fois.' : 'L’encaissement a échoué.'));
        if (e.status === 409) this.charger(s.patient.id);
      },
    });
  }

  imprimer(r: RecuCaisse): void { void this.router.navigate(['/caisse/recus', r.id], {queryParams: {nouveau: 1}}); }

  fermer(): void {
    if (this.envoi()) return;
    this.fermee.emit();
  }

  choisir(m: ModePaiement | null): void {
    this.choisi.set(m);
    if (m) this.mode = m.famille;
  }
  referenceRequise(): boolean {
    const m = this.choisi();
    return !!m && (m.referenceObligatoire || m.famille === 'MOBILE_MONEY' || m.famille === 'VIREMENT');
  }
  iconeFamille(f: ModeReglement): string { return ICONE_FAMILLE[f]; }
  icone(du: Du): string { return ICONES_SOURCE[du.source]; }
  libelleMode(mode: string): string { return this.modes.find(m => m.cle === mode)?.libelle ?? mode; }
  initiales(nom: string): string { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]?.toUpperCase()).join(''); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  abs(n: number): number { return Math.abs(n); }
}
