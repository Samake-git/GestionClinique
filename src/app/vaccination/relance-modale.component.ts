import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ModaleComponent } from '../shared/modale.component';
import { Carnet, Enfant, LIBELLES_MOYEN, LIBELLES_RESULTAT, Moyen, Resultat, VaccinationService } from './vaccination.service';

/** Noter la relance d'un enfant en retard : appel, SMS, visite, relais communautaire, et son résultat. */
@Component({
  selector: 'app-relance-vaccination',
  standalone: true,
  imports: [ModaleComponent, FormsModule, MatIconModule, CalendrierComponent],
  template: `
<app-modale [ouverte]="!!enfant()" titre="Relancer la famille" [sousTitre]="enfant()?.nom + ' · ' + (enfant()?.age ?? '')" icone="campaign"
            largeur="36rem" [occupee]="envoi()" (fermee)="fermee.emit()">
  @if (enfant(); as e) {
    <div class="contacts">
      @if (e.telephone) { <a class="ui-button" [href]="'tel:' + e.telephone"><mat-icon aria-hidden="true">call</mat-icon> {{ e.telephone }}</a> }
      @if (e.contactTelephone && e.contactTelephone !== e.telephone) {
        <a class="ui-button" [href]="'tel:' + e.contactTelephone"><mat-icon aria-hidden="true">call</mat-icon> {{ e.contact || 'Contact' }} · {{ e.contactTelephone }}</a>
      }
      @if (e.telephone) {
        <a class="ui-button" [href]="sms(e)"><mat-icon aria-hidden="true">sms</mat-icon> Préparer un SMS</a>
      }
      @if (!e.telephone && !e.contactTelephone) { <p class="muted">Aucun numéro enregistré : passez par une visite ou le relais communautaire.</p> }
    </div>
    @if (doses().length) { <p class="doses">À rattraper : <b>{{ doses().join(', ') }}</b></p> }
    @if (erreur()) { <p class="alerte" role="alert">{{ erreur() }}</p> }
    <div class="grille">
      <label class="ui-field">Moyen
        <select [(ngModel)]="moyen">@for (m of moyens; track m) { <option [value]="m">{{ libMoyen[m] }}</option> }</select></label>
      <label class="ui-field">Résultat
        <select [(ngModel)]="resultat">@for (r of resultats; track r) { <option [value]="r">{{ libResultat[r] }}</option> }</select></label>
    </div>
    @if (resultat === 'RDV_PRIS' || resultat === 'JOINT') {
      <div class="ui-field">Rendez-vous de vaccination <app-calendrier mode="champ" [(jour)]="rendezVous" [min]="aujourdhui" libelle="Date du rendez-vous" [effacable]="true" /></div>
    }
    <label class="ui-field">Note <textarea rows="2" [(ngModel)]="note" maxlength="500" placeholder="Ex. La mère viendra au poste fixe jeudi matin."></textarea></label>
  }
  <ng-container actions>
    <button class="ui-button" type="button" (click)="fermee.emit()">Annuler</button>
    <button class="ui-button primary" type="button" (click)="enregistrer()" [disabled]="envoi()"><mat-icon aria-hidden="true">save</mat-icon> Noter la relance</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .contacts { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .8rem; }
    .doses { margin: 0 0 .8rem; padding: .55rem .75rem; border-radius: 10px; background: #fff7ed; color: #7c2d12; }
    .grille { display: grid; grid-template-columns: 1fr 1fr; gap: .8rem; }
    select, textarea { min-height: 42px; padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .ui-field { margin-bottom: .7rem; }
    .alerte { color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; }
  `],
})
export class RelanceModaleComponent {
  private readonly api = inject(VaccinationService);
  readonly enfant = input<Enfant | null>(null);
  readonly doses = input<string[]>([]);
  readonly fermee = output<void>();
  readonly faite = output<Carnet | null>();
  readonly moyens = Object.keys(LIBELLES_MOYEN) as Moyen[];
  readonly resultats = Object.keys(LIBELLES_RESULTAT) as Resultat[];
  readonly libMoyen = LIBELLES_MOYEN;
  readonly libResultat = LIBELLES_RESULTAT;
  readonly aujourdhui = isoAujourdhui();
  readonly envoi = signal(false);
  readonly erreur = signal('');
  moyen: Moyen = 'APPEL';
  resultat: Resultat = 'RDV_PRIS';
  rendezVous = '';
  note = '';

  constructor() {
    effect(() => {
      if (!this.enfant()) return;
      this.moyen = 'APPEL';
      this.resultat = 'RDV_PRIS';
      this.rendezVous = '';
      this.note = '';
      this.erreur.set('');
    });
  }

  sms(e: Enfant): string {
    const texte = `Bonjour, ${e.nom} doit recevoir ses vaccins${this.doses().length ? ' (' + this.doses().join(', ') + ')' : ''}. `
      + 'Merci de passer au centre de santé avec son carnet. La vaccination est gratuite.';
    return `sms:${e.telephone}?body=${encodeURIComponent(texte)}`;
  }

  enregistrer(): void {
    const e = this.enfant();
    if (!e || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.api.relancer(e.id, {moyen: this.moyen, resultat: this.resultat, rendezVous: this.rendezVous || null, note: this.note})
      .pipe(finalize(() => this.envoi.set(false)))
      .subscribe({next: c => this.faite.emit(c), error: x => this.erreur.set(x.error?.detail ?? 'Enregistrement impossible.')});
  }
}
