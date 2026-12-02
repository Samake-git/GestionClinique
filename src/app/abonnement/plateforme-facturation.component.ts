import { ApiAbonnement } from './api-abonnement.service';
import { CommonModule } from '@angular/common';
import { Component, ElementRef, inject, OnInit, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { VerificationPaiementsComponent } from './verification-paiements.component';
import {
  fcfa, FactureResume, LIBELLES_MOYEN, LIBELLES_NATURE, LIBELLES_STATUT_FACTURE, messageErreur, MoyenPaiement, Paiement,
  RapportEcheances, StatutFacture, TarifPlateforme,
} from './abonnement.models';

/** Console de la plateforme : factures d'abonnement de toutes les structures, règlements hors ligne, échéancier. */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, VerificationPaiementsComponent],
  template: `
    <main class="ui-page facturation">
      <header class="ui-heading">
        <div>
          <p class="eyebrow">Administration de la plateforme</p>
          <h1>Facturation des abonnements</h1>
          <p>Factures émises aux structures, règlements reçus et relances automatiques.</p>
        </div>
        <div class="table-actions">
          <a class="ui-button" routerLink="/plateforme"><mat-icon aria-hidden="true">domain</mat-icon>Structures et tarifs</a>
          <button type="button" class="ui-button primary" [disabled]="occupe" (click)="executerEcheances()">
            <mat-icon aria-hidden="true">event_repeat</mat-icon>Lancer l’échéancier du jour</button>
        </div>
      </header>

      @if (message) { <p class="notice ok" role="status">{{ message }}</p> }
      @if (erreur) { <p class="notice ko" role="alert">{{ erreur }}</p> }

      <section class="resume" aria-label="Synthèse">
        <div class="carte"><span>À encaisser</span><strong>{{ fcfa(totalAEncaisser) }}</strong><small>{{ nombre('EMISE') }} facture(s) ouvertes</small></div>
        <div class="carte"><span>Encaissé (liste affichée)</span><strong>{{ fcfa(totalEncaisse) }}</strong><small>{{ nombre('PAYEE') }} facture(s) réglées</small></div>
        <div class="carte" [class.alerte]="anomalies.length"><span>Paiements à régulariser</span><strong>{{ anomalies.length }}</strong><small>Montant différent ou facture déjà close</small></div>
      </section>

      <app-verification-paiements (regle)="message = $event; charger()" />

      @if (anomalies.length) {
        <section class="ui-panel">
          <h2>Paiements à régulariser</h2>
          <ul class="anomalies">
            @for (p of anomalies; track p.id) {
              <li><strong>{{ p.factureNumero }}</strong> · {{ moyens[p.moyen] }} · {{ fcfa(p.montant) }} · {{ p.referenceOperateur }} — {{ p.anomalie }}</li>
            }
          </ul>
        </section>
      }

      <section class="ui-panel grille" aria-labelledby="titre-grille">
        <h2 id="titre-grille">Grille tarifaire</h2>
        <p class="muted">Chaque module combine un forfait mensuel et, si vous le souhaitez, un prix par unité consommée au-delà
          des unités incluses chaque mois. Un forfait à 0 avec un prix unitaire donne un module payé uniquement à l’usage.
          La consommation d’un mois est facturée au début du mois suivant.</p>
        <div class="data-table-scroll">
          <table>
            <thead><tr><th scope="col">Module</th><th scope="col">Forfait mensuel (FCFA)</th><th scope="col">Unités incluses / mois</th>
              <th scope="col">Prix par unité supplémentaire (FCFA)</th><th scope="col"><span class="sr-only">Action</span></th></tr></thead>
            <tbody>
              @for (t of tarifs; track t.module) {
                <tr>
                  <td><strong>{{ t.libelle }}</strong><br><small class="muted">compté en {{ t.unites }}</small></td>
                  <td><input class="saisie" type="number" min="0" step="500" [(ngModel)]="t.montantMensuel" [attr.aria-label]="'Forfait mensuel ' + t.libelle"></td>
                  <td><input class="saisie" type="number" min="0" step="1" [(ngModel)]="t.franchiseMensuelle" [attr.aria-label]="'Unités incluses ' + t.libelle"></td>
                  <td><input class="saisie" type="number" min="0" step="25" [(ngModel)]="t.prixUnitaire" [attr.aria-label]="'Prix unitaire ' + t.libelle"></td>
                  <td><button type="button" class="ui-button" [disabled]="occupe || !modifie(t)" (click)="enregistrerTarif(t)">Enregistrer</button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="ui-panel">
        <div class="ui-toolbar">
          <label class="ui-field">Rechercher<input type="search" [(ngModel)]="recherche" placeholder="Structure ou numéro de facture"></label>
          <label class="ui-field">État
            <select [(ngModel)]="statut" (ngModelChange)="charger()">
              <option [ngValue]="null">Toutes</option>
              <option value="EMISE">À régler</option><option value="PAYEE">Réglées</option><option value="ANNULEE">Annulées</option>
            </select>
          </label>
        </div>
        @if (chargement) { <p role="status">Chargement…</p> }
        @else if (!visibles.length) { <p class="empty-state">Aucune facture.</p> }
        @else {
          <div class="data-table-scroll">
            <table>
              <thead><tr><th scope="col">Facture</th><th scope="col">Structure</th><th scope="col">Objet</th><th scope="col">Période</th><th scope="col">Montant</th><th scope="col">État</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                @for (f of visibles; track f.id) {
                  <tr>
                    <th scope="row">{{ f.numero }}<span class="table-secondary">Échéance {{ f.dateEcheance | date:'dd/MM/yyyy' }}</span></th>
                    <td>{{ f.structureNom }}<span class="table-secondary">nº {{ f.structureId }}</span></td>
                    <td>{{ natures[f.nature] }}</td>
                    <td>{{ f.periodeDebut | date:'dd/MM/yy' }} → {{ f.periodeFin | date:'dd/MM/yy' }}</td>
                    <td>{{ fcfa(f.montantTtc) }}</td>
                    <td><span class="ui-tag" [class.warning]="f.statut === 'EMISE'" [class.neutral]="f.statut === 'ANNULEE'">{{ f.paiementEnCours ? 'Paiement en cours' : statuts[f.statut] }}</span></td>
                    <td><div class="table-actions">
                      <a class="ui-button" [routerLink]="['/plateforme/facturation', f.id]">Ouvrir</a>
                      @if (f.statut === 'EMISE' && !f.paiementEnCours) {
                        <button type="button" class="ui-button primary" (click)="ouvrirReglement(f)">Encaisser</button>
                        <button type="button" class="ui-button danger" (click)="ouvrirAnnulation(f)">Annuler</button>
                      }
                    </div></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <dialog #dialogue class="dialogue" (cancel)="$event.preventDefault(); fermer()" aria-labelledby="titre-dialogue">
        @if (selection; as f) {
          <form #form="ngForm" (ngSubmit)="valider()">
            <h2 id="titre-dialogue">{{ mode === 'reglement' ? 'Encaisser ' + f.numero : 'Annuler ' + f.numero }}</h2>
            <p class="muted">{{ f.structureNom }} · {{ fcfa(f.montantTtc) }}</p>
            @if (mode === 'reglement') {
              <label class="ui-field">Moyen
                <select name="moyen" [(ngModel)]="moyen" required>
                  @for (m of moyensHorsLigne; track m) { <option [value]="m">{{ moyens[m] }}</option> }
                </select>
              </label>
              <label class="ui-field">Montant reçu (FCFA)<input name="montant" type="number" [(ngModel)]="montant" required min="1"></label>
              <label class="ui-field">Référence (bordereau, nº de transaction…)<input name="reference" [(ngModel)]="reference" required maxlength="120"></label>
              <p class="muted">La facture sera marquée réglée et l’abonnement de la structure mis à jour immédiatement.</p>
            } @else {
              <label class="ui-field">Motif<input name="motif" [(ngModel)]="motif" required maxlength="200"></label>
            }
            @if (erreurDialogue) { <p class="notice ko" role="alert">{{ erreurDialogue }}</p> }
            <div class="table-actions fin">
              <button type="button" class="ui-button" (click)="fermer()" [disabled]="occupe">Retour</button>
              <button type="submit" class="ui-button" [class.primary]="mode === 'reglement'" [class.danger]="mode === 'annulation'" [disabled]="form.invalid || occupe">
                {{ occupe ? 'Envoi…' : mode === 'reglement' ? 'Enregistrer le règlement' : 'Annuler la facture' }}</button>
            </div>
          </form>
        }
      </dialog>
    </main>
  `,
  styles: [`
    .facturation { display: grid; gap: 1.2rem; padding: clamp(1rem, 2.5vw, 2rem); }
    .ui-heading { margin: 0; }
    .facturation .data-table-scroll table { min-width: 60rem; }
    .facturation .data-table-scroll :where(th, td) { white-space: nowrap; vertical-align: middle; }
    .facturation .data-table-scroll td:nth-child(2) { white-space: normal; min-width: 11rem; }
    .facturation .data-table-scroll td .table-actions { flex-wrap: nowrap; }
    .facturation .data-table-scroll td .table-actions > * { flex: none; white-space: nowrap; }
    .eyebrow { margin: 0 0 .3rem !important; color: var(--accent) !important; font-size: .78rem; font-weight: 750; letter-spacing: .1em; text-transform: uppercase; }
    .resume { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .9rem; }
    .carte { display: grid; gap: .3rem; padding: 1.1rem 1.25rem; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--panel-shadow); }
    .carte span { color: var(--muted); font-size: .85rem; font-weight: 700; }
    .carte strong { font: 700 1.6rem/1.15 var(--title-font); }
    .carte small { color: var(--muted); }
    .carte.alerte { border-color: #f2bcc4; background: #fdf3f4; }
    .notice { margin: 0; padding: .75rem 1rem; border-radius: 10px; font-weight: 600; }
    .notice.ok { background: #e4f5ee; color: #12543f; }
    .notice.ko { background: #fde7ea; color: #8d2232; }
    .anomalies { margin: 0; padding-left: 1.2rem; display: grid; gap: .35rem; }
    .dialogue { position: fixed; inset: 8vh 0 auto; width: min(30rem, 92vw); border: 1px solid var(--line); border-radius: 16px; padding: 1.5rem; }
    .dialogue::backdrop { background: #0f2b2a66; }
    .dialogue form { display: grid; gap: .9rem; }
    .dialogue h2 { margin: 0; font: 700 1.25rem/1.2 var(--title-font); }
    .fin { justify-content: flex-end; }
    .grille h2 { margin: 0; font: 700 1.25rem/1.2 var(--title-font); }
    .grille p { margin: .3rem 0 .9rem; max-width: 70ch; color: var(--muted); }
    .grille table { min-width: 52rem !important; }
    .grille td:last-child { width: 1%; }
    .grille td:last-child .ui-button { white-space: nowrap; overflow-wrap: normal; }
    .grille .saisie { width: 8rem; padding: .45rem .6rem; border: 1px solid var(--line); border-radius: 8px; font: inherit; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    @media (max-width: 760px) { .resume { grid-template-columns: 1fr; } }
  `],
})
export class PlateformeFacturationComponent implements OnInit {
  private readonly http = inject(ApiAbonnement);
  private readonly dialogue = viewChild<ElementRef<HTMLDialogElement>>('dialogue');
  readonly fcfa = fcfa;
  readonly natures = LIBELLES_NATURE;
  readonly statuts = LIBELLES_STATUT_FACTURE;
  readonly moyens = LIBELLES_MOYEN;
  readonly moyensHorsLigne: MoyenPaiement[] = ['VIREMENT', 'ESPECES', 'CHEQUE', 'ORANGE_MONEY', 'MOOV_MONEY'];
  factures: FactureResume[] = [];
  anomalies: Paiement[] = [];
  statut: StatutFacture | null = 'EMISE';
  recherche = '';
  chargement = true;
  occupe = false;
  message = '';
  erreur = '';

  selection: FactureResume | null = null;
  mode: 'reglement' | 'annulation' = 'reglement';
  moyen: MoyenPaiement = 'VIREMENT';
  montant: number | null = null;
  reference = '';
  motif = '';
  erreurDialogue = '';
  tarifs: TarifPlateforme[] = [];
  private tarifsEnregistres = new Map<string, string>();

  ngOnInit(): void { this.charger(); this.chargerTarifs(); }

  chargerTarifs(): void {
    this.http.get<TarifPlateforme[]>('/api/plateforme/structures/tarifs').subscribe({
      next: tarifs => {
        this.tarifs = tarifs;
        this.tarifsEnregistres = new Map(tarifs.map(t => [t.module, this.empreinte(t)]));
      },
      error: e => this.erreur = messageErreur(e, 'Impossible de charger la grille tarifaire.'),
    });
  }

  private empreinte(t: TarifPlateforme): string { return `${t.montantMensuel}|${t.franchiseMensuelle}|${t.prixUnitaire}`; }
  modifie(t: TarifPlateforme): boolean { return this.tarifsEnregistres.get(t.module) !== this.empreinte(t); }

  enregistrerTarif(t: TarifPlateforme): void {
    const valeurs = [t.montantMensuel, t.franchiseMensuelle, t.prixUnitaire];
    if (valeurs.some(v => v == null || !Number.isSafeInteger(v) || v < 0)) {
      this.erreur = `Tarif de « ${t.libelle} » : saisissez des montants entiers positifs (0 accepté).`;
      return;
    }
    this.occupe = true;
    this.erreur = '';
    this.http.put<TarifPlateforme>(`/api/plateforme/structures/tarifs/${t.module}`,
      {montantMensuel: t.montantMensuel, prixUnitaire: t.prixUnitaire, franchiseMensuelle: t.franchiseMensuelle})
      .pipe(finalize(() => this.occupe = false)).subscribe({
        next: enregistre => {
          Object.assign(t, enregistre);
          this.tarifsEnregistres.set(t.module, this.empreinte(t));
          this.message = `Tarif de « ${t.libelle} » enregistré.`;
        },
        error: e => this.erreur = messageErreur(e, 'Tarif non enregistré.'),
      });
  }

  charger(): void {
    this.chargement = true;
    const params: Record<string, string> = this.statut ? {statut: this.statut} : {};
    this.http.get<FactureResume[]>('/api/plateforme/abonnements/factures', params).pipe(finalize(() => this.chargement = false))
      .subscribe({next: f => this.factures = f, error: e => this.erreur = messageErreur(e, 'Impossible de charger les factures.')});
    this.http.get<Paiement[]>('/api/plateforme/abonnements/anomalies').subscribe({next: a => this.anomalies = a});
  }

  get visibles(): FactureResume[] {
    const terme = this.recherche.trim().toLocaleLowerCase('fr');
    return this.factures.filter(f => `${f.numero} ${f.structureNom ?? ''}`.toLocaleLowerCase('fr').includes(terme));
  }
  get totalAEncaisser(): number { return this.factures.filter(f => f.statut === 'EMISE').reduce((t, f) => t + f.montantTtc, 0); }
  get totalEncaisse(): number { return this.factures.filter(f => f.statut === 'PAYEE').reduce((t, f) => t + f.montantTtc, 0); }
  nombre(statut: StatutFacture): number { return this.factures.filter(f => f.statut === statut).length; }

  ouvrirReglement(f: FactureResume): void {
    this.ouvrir(f, 'reglement');
    this.montant = f.montantTtc;
    this.reference = '';
  }
  ouvrirAnnulation(f: FactureResume): void { this.ouvrir(f, 'annulation'); this.motif = ''; }
  private ouvrir(f: FactureResume, mode: 'reglement' | 'annulation'): void {
    this.selection = f;
    this.mode = mode;
    this.erreurDialogue = '';
    this.dialogue()?.nativeElement.showModal();
  }
  fermer(): void {
    if (this.occupe) return;
    this.dialogue()?.nativeElement.close();
    this.selection = null;
  }

  valider(): void {
    const f = this.selection;
    if (!f || this.occupe) return;
    this.occupe = true;
    this.erreurDialogue = '';
    const requete = this.mode === 'reglement'
      ? this.http.post<Paiement>(`/api/plateforme/abonnements/factures/${f.id}/reglements`, {moyen: this.moyen, montant: this.montant, reference: this.reference})
      : this.http.post<unknown>(`/api/plateforme/abonnements/factures/${f.id}/annulation`, {motif: this.motif});
    requete.pipe(finalize(() => this.occupe = false)).subscribe({
      next: resultat => {
        this.occupe = false;
        this.message = this.mode === 'reglement'
          ? `Règlement enregistré pour ${f.numero}. ${(resultat as Paiement).effet ?? ''}`
          : `Facture ${f.numero} annulée.`;
        this.fermer();
        this.charger();
      },
      error: e => this.erreurDialogue = messageErreur(e, 'Opération impossible.'),
    });
  }

  executerEcheances(): void {
    this.occupe = true;
    this.erreur = '';
    this.http.post<RapportEcheances>('/api/plateforme/abonnements/echeances', {}).pipe(finalize(() => this.occupe = false)).subscribe({
      next: r => {
        this.message = `Échéancier exécuté : ${r.facturesGenerees} facture(s) de renouvellement, ${r.rappelsEnvoyes} rappel(s), `
          + `${r.resiliationsAppliquees} résiliation(s), ${r.activationsExpirees} ajout(s) impayé(s) clos, ${r.paiementsClos} paiement(s) expiré(s), ${r.facturesConsommation} facture(s) de consommation.`
          + (r.erreurs.length ? ` ${r.erreurs.length} erreur(s) : voir les journaux du serveur.` : '');
        this.charger();
      },
      error: e => this.erreur = messageErreur(e, 'L’échéancier n’a pas pu être lancé.'),
    });
  }
}
