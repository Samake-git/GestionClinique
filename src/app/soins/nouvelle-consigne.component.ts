import { Component, effect, inject, input, OnDestroy, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { estGardee } from '../hors-ligne/hors-ligne.interceptor';
import { ConsignesService } from '../service/consignes.service';
import { messageErreur } from '../shared/message-erreur';
import { ModaleComponent } from '../shared/modale.component';
import { EnregistreurVocal } from './enregistreur-vocal';
import { MicroVocalComponent } from './micro-vocal.component';

export interface SujetConsigne { patientId: number; nom: string; sejourId?: number | null; consultationId?: number | null; }

/** Le médecin pressé parle, réécoute s'il veut, envoie. Il peut aussi écrire, ou ajouter un mot à sa voix. */
@Component({
  selector: 'app-nouvelle-consigne',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent, MicroVocalComponent],
  template: `
<app-modale [ouverte]="!!sujet()" titre="Consigne de soins" icone="mic"
            [sousTitre]="sujet()?.nom ?? ''" largeur="32rem" [occupee]="envoi()" (fermee)="fermer()">
  <app-micro-vocal [voix]="voix" aide="Dites ce qu’il faut faire, à quelle heure, et quand vous rappeler." [desactive]="envoi()" />

  <label class="ui-field">{{ voix.message() ? 'Ajouter un mot' : 'Ou écrire la consigne' }} <small class="facultatif">(facultatif)</small>
    <textarea class="ui-input" name="texte" rows="2" maxlength="1000" [ngModel]="texte()" (ngModelChange)="texte.set($event)" [disabled]="envoi()"
              placeholder="Ex. : refaire le pansement ce soir, surveiller la température"></textarea></label>
  <label class="ui-choix urgente"><input type="checkbox" name="urgente" [ngModel]="urgente()" (ngModelChange)="urgente.set($event)" [disabled]="envoi()"> Urgent, à faire tout de suite</label>
  <p class="rappel"><mat-icon aria-hidden="true">medication</mat-icon>
    @if (sujet()?.sejourId) { Un médicament doit aussi être écrit dans « Traitement », avec sa dose. }
    @else { Un médicament doit aussi être écrit sur l’ordonnance, avec sa dose. }</p>
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi()">Annuler</button>
    <button type="button" class="ui-button primary" (click)="envoyer()" [disabled]="envoi() || voix.occupe() || (!voix.message() && !texte().trim())">
      <mat-icon aria-hidden="true">send</mat-icon> {{ envoi() ? 'Envoi…' : 'Envoyer à l’équipe' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .urgente { justify-self: start; }
    .urgente:has(input:checked) { border-color: #b42335; background: #fde9ec; color: #8f1d2c; }
    .rappel { display: flex; align-items: center; gap: .45rem; margin: 0; color: var(--muted); font-size: .87rem; }
    .rappel mat-icon { flex: none; font-size: 1.15rem; width: 1.15rem; height: 1.15rem; }
    .facultatif { font-weight: 400; color: var(--muted); }
  `],
})
export class NouvelleConsigneComponent implements OnDestroy {
  private readonly service = inject(ConsignesService);
  readonly sujet = input<SujetConsigne | null>(null);
  readonly fermee = output<void>();
  /** Vrai si la consigne est gardée sur le poste en attendant le réseau. */
  readonly envoyee = output<{gardee: boolean}>();
  readonly voix = new EnregistreurVocal();
  readonly texte = signal('');
  readonly urgente = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      this.sujet();
      untracked(() => {
        this.voix.effacer();
        this.texte.set('');
        this.urgente.set(false);
        this.erreur.set('');
      });
    });
  }

  ngOnDestroy(): void { this.voix.effacer(); }

  fermer(): void {
    if (this.envoi()) return;
    this.voix.effacer();
    this.fermee.emit();
  }

  envoyer(): void {
    const s = this.sujet(), message = this.voix.message(), texte = this.texte().trim();
    if (!s || this.envoi() || this.voix.occupe() || (!message && !texte)) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.service.creer({
      patientId: s.patientId, sejourId: s.sejourId ?? null, consultationId: s.consultationId ?? null, texte: texte || null, urgente: this.urgente(),
      audio: message?.audio ?? null, type: message?.type ?? null, dureeSecondes: message?.duree ?? null,
    }, s.nom).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => { this.voix.effacer(); this.envoyee.emit({gardee: estGardee(r)}); },
      error: e => this.erreur.set(messageErreur(e, 'La consigne n’est pas partie. Votre message est toujours là : réessayez.')),
    });
  }
}
