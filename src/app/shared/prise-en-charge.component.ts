import { CommonModule } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import {
  AssuranceService, Couverture, libellesQualites, PriseEnChargeVue, SourcePriseEnCharge,
} from '../service/assurance.service';
import { ConfirmationService } from './confirmation.service';
import { ModaleComponent } from './modale.component';

/**
 * Tiers payant d'un document (facture de visite, ordonnance ou séjour) : affiche l'organisme et sa part,
 * permet d'appliquer une couverture du patient ou de la retirer tant que le document n'est pas sur un bordereau.
 * Émet « modifiee » pour que l'écran parent recharge son reste à payer.
 */
@Component({
  selector: 'app-prise-en-charge',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent],
  template: `
    @if (visible) {
      @if (vue(); as v) {
        <div class="pec" [class.facturee]="v.bordereau">
          <span class="pastille" aria-hidden="true"><mat-icon>verified_user</mat-icon></span>
          <div class="texte">
            <strong>{{ v.organisme }} · {{ v.taux }} %{{ v.plafond ? ' (plafond ' + fcfa(v.plafond) + ')' : '' }}</strong>
            <small>{{ v.convention }} · assuré nº {{ v.numeroAssure }}{{ v.numeroBon ? ' · bon ' + v.numeroBon : '' }}
              · {{ qualites[v.qualite] }}</small>
            @if (v.bordereau) {
              <small>Facturé à l’organisme sur le bordereau <strong>{{ v.bordereau }}</strong>{{ v.montantRejete ? ' · rejet ' + fcfa(v.montantRejete) : '' }}.
                Le document est verrouillé.</small>
            }
          </div>
          <div class="part"><small>Part de l’organisme</small><strong>{{ fcfa(v.partAssureur) }}</strong></div>
          @if (!v.bordereau && peutAppliquer) {
            <button type="button" class="ui-button" (click)="retirer()" [disabled]="occupe">Retirer</button>
          }
        </div>
      } @else if (peutAppliquer && patientId()) {
        <div class="pec vide">
          <mat-icon aria-hidden="true">shield</mat-icon>
          <span>Patient assuré ? Appliquez sa couverture : l’organisme paiera sa part, le patient le reste.</span>
          <button type="button" class="ui-button" (click)="ouvrir()"><mat-icon aria-hidden="true">add_moderator</mat-icon> Tiers payant</button>
        </div>
      }
      @if (erreur && !ouverte) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
    }

    <app-modale [ouverte]="ouverte" titre="Appliquer une prise en charge" icone="verified_user" largeur="36rem"
      sousTitre="Choisissez la couverture valide du patient. Sa part est calculée selon le taux de la convention."
      [occupee]="occupe" (fermee)="fermer()">
      <form id="form-pec" class="ui-grille" (ngSubmit)="appliquer()">
        @if (couvertures === null) { <p class="large muted">Chargement des couvertures…</p> }
        @else if (!valides.length) {
          <div class="large ui-etat-vide petit"><mat-icon aria-hidden="true">shield</mat-icon>
            <h3>Aucune couverture valide</h3>
            <p>Enregistrez d’abord l’assurance du patient dans
              @if (auth.hasPermission('ASSURANCES.READ')) { <a routerLink="/assurances" [queryParams]="{onglet: 'assures'}">Assurances › Assurés</a> }
              @else { l’espace Assurances }.</p></div>
        } @else {
          <div class="large choix" role="radiogroup" aria-label="Couverture">
            @for (c of valides; track c.id) {
              <label [class.choisi]="couverture === c.id">
                <input type="radio" name="couverture" [value]="c.id" [(ngModel)]="couverture">
                <span><strong>{{ c.organisme }} · {{ taux(c) }} %</strong>
                  <small>{{ c.convention }} · nº {{ c.numeroAssure }} · {{ qualites[c.qualite] }}
                    {{ c.fin ? ' · jusqu’au ' + (c.fin | date:'dd/MM/yyyy') : '' }}</small></span>
              </label>
            }
          </div>
          <label class="ui-field large"><span>Numéro du bon de prise en charge <small class="muted">· facultatif</small></span>
            <input name="bon" [(ngModel)]="numeroBon" maxlength="60" placeholder="Ex. BPC-2026-00123"></label>
        }
      </form>
      @if (erreur && ouverte) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
      <ng-container actions>
        <button class="ui-button" type="button" (click)="fermer()" [disabled]="occupe">Annuler</button>
        <button class="ui-button primary" type="submit" form="form-pec" [disabled]="occupe || !couverture">Appliquer</button>
      </ng-container>
    </app-modale>
  `,
  styles: [`
    :host { display: grid; gap: .5rem; }
    .pec { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem; padding: .7rem .9rem; border: 1px solid #b9d7f0;
      border-radius: 14px; background: #f1f7fd; }
    .pec.facturee { border-color: #d5dcdb; background: #f5f7f7; }
    .pec.vide { border-style: dashed; background: #fff; color: var(--muted); font-size: .9rem; }
    .pec.vide > span { flex: 1 1 16rem; }
    .pastille { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 11px; background: #dcebf9; color: #1f5f99; }
    .texte { display: grid; flex: 1 1 16rem; min-width: 0; }
    .texte small { color: var(--muted); }
    .part { display: grid; text-align: right; }
    .part small { color: var(--muted); font-size: .75rem; }
    .part strong { font-size: 1.1rem; color: #1f5f99; }
    .choix { display: grid; gap: .45rem; }
    .choix label { display: flex; gap: .6rem; align-items: center; padding: .65rem .8rem; border: 1px solid var(--line); border-radius: 12px; cursor: pointer; }
    .choix label span { display: grid; }
    .choix label small { color: var(--muted); }
    .choix label.choisi { border-color: var(--accent); background: var(--accent-soft); box-shadow: 0 0 0 1px var(--accent); }
    .petit { padding: 1.2rem; }
    @media print { .pec button, .pec.vide { display: none !important; } }
  `],
})
export class PriseEnChargeComponent {
  readonly auth = inject(AuthService);
  private readonly service = inject(AssuranceService);
  private readonly confirmations = inject(ConfirmationService);
  readonly qualites = libellesQualites;

  readonly source = input.required<SourcePriseEnCharge>();
  readonly documentId = input.required<number>();
  readonly patientId = input<number | null | undefined>(null);
  readonly vue = input<PriseEnChargeVue | null | undefined>(null);
  readonly modifiee = output<void>();

  ouverte = false;
  occupe = false;
  erreur = '';
  couvertures: Couverture[] | null = null;
  couverture: number | null = null;
  numeroBon = '';

  get visible(): boolean { return !!this.vue() || this.auth.hasPermission('ASSURANCES.READ'); }
  get peutAppliquer(): boolean { return this.auth.hasPermission('ASSURANCES.CREATE'); }
  get valides(): Couverture[] { return (this.couvertures ?? []).filter(c => c.valide); }

  taux(c: Couverture): number {
    return this.source() === 'FACTURE' ? c.tauxActes : this.source() === 'ORDONNANCE' ? c.tauxPharmacie : c.tauxHospitalisation;
  }

  ouvrir(): void {
    const patient = this.patientId();
    if (!patient) return;
    this.erreur = '';
    this.couvertures = null;
    this.couverture = null;
    this.numeroBon = '';
    this.ouverte = true;
    this.service.couvertures(patient).subscribe({
      next: liste => {
        this.couvertures = liste;
        const valides = this.valides;
        if (valides.length === 1) this.couverture = valides[0].id;
      },
      error: () => { this.couvertures = []; this.erreur = 'Impossible de charger les couvertures du patient.'; },
    });
  }

  fermer(): void { if (!this.occupe) this.ouverte = false; }

  appliquer(): void {
    if (!this.couverture || this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    this.service.appliquer(this.source(), this.documentId(), this.couverture, this.numeroBon.trim() || null).subscribe({
      next: () => { this.occupe = false; this.ouverte = false; this.modifiee.emit(); },
      error: erreur => { this.occupe = false; this.erreur = this.message(erreur, 'Impossible d’appliquer cette prise en charge.'); },
    });
  }

  retirer(): void {
    const v = this.vue();
    if (!v) return;
    this.confirmations.confirmer({titre: 'Retirer la prise en charge ?', bouton: 'Retirer', danger: true, icone: 'remove_moderator',
      texte: `${v.organisme} ne paiera plus sa part (${this.fcfa(v.partAssureur)}) : le patient devra régler la totalité.`})
      .subscribe(ok => {
        if (!ok) return;
        this.occupe = true;
        this.erreur = '';
        this.service.retirer(this.source(), this.documentId()).subscribe({
          next: () => { this.occupe = false; this.modifiee.emit(); },
          error: erreur => { this.occupe = false; this.erreur = this.message(erreur, 'Impossible de retirer cette prise en charge.'); },
        });
      });
  }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

  private message(erreur: {status: number; error?: {detail?: unknown}}, defaut: string): string {
    if (erreur.status === 403) return 'Votre compte ne permet pas cette opération.';
    return typeof erreur.error?.detail === 'string' ? erreur.error.detail : defaut;
  }
}
