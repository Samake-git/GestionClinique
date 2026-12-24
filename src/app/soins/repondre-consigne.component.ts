import { Component, computed, effect, inject, input, OnDestroy, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { Consigne, ConsignesService, MessageAEnvoyer } from '../service/consignes.service';
import { messageErreur } from '../shared/message-erreur';
import { ModaleComponent } from '../shared/modale.component';
import { EnregistreurVocal } from './enregistreur-vocal';
import { MicroVocalComponent } from './micro-vocal.component';

/** medecin : le médecin parle à l'équipe ; equipe : l'équipe parle au médecin ; fait : le soin est terminé, un mot est facultatif. */
export interface ReponseAFaire { consigne: Consigne; mode: 'medecin' | 'equipe' | 'fait'; a: string; }

/** Répondre à une consigne en parlant, en écrivant, ou les deux. */
@Component({
  selector: 'app-repondre-consigne',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent, MicroVocalComponent],
  template: `
<app-modale [ouverte]="!!demande()" [titre]="titre()" [icone]="fait() ? 'task_alt' : 'mic'" [sousTitre]="demande()?.consigne?.patient ?? ''"
            largeur="32rem" [occupee]="envoi()" (fermee)="fermer()">
  @if (fait()) { <p class="note">L’heure et votre nom seront notés dans le dossier. Vous pouvez dire au médecin comment ça s’est passé.</p> }
  <app-micro-vocal [voix]="voix" [aide]="aide()" [desactive]="envoi()" [discret]="fait()" />
  <label class="ui-field">{{ voix.message() ? 'Ajouter un mot' : 'Ou écrire' }} <small class="facultatif">(facultatif)</small>
    <textarea class="ui-input" name="texte" rows="2" maxlength="500" [ngModel]="texte()" (ngModelChange)="texte.set($event)" [disabled]="envoi()"
              [placeholder]="exemple()"></textarea></label>
  @if (peutAttendre()) {
    <label class="ui-choix attendre"><input type="checkbox" name="attendre" [ngModel]="attendre()" (ngModelChange)="attendre.set($event)" [disabled]="envoi()">
      C’est une question : j’attends sa réponse avant de faire le soin</label>
  }
  @if (demande()?.mode === 'equipe') { <p class="note"><mat-icon aria-hidden="true">call</mat-icon> Si c’est urgent, appelez aussi le médecin.</p> }
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi()">Annuler</button>
    <button type="button" class="ui-button primary" (click)="envoyer()" [disabled]="envoi() || voix.occupe() || (!fait() && vide())">
      <mat-icon aria-hidden="true">{{ fait() ? 'check' : 'send' }}</mat-icon> {{ envoi() ? 'Envoi…' : fait() ? 'Oui, le soin est fait' : 'Envoyer' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .note { display: flex; align-items: center; gap: .45rem; margin: 0; color: var(--muted); font-size: .92rem; }
    .note mat-icon { flex: none; font-size: 1.15rem; width: 1.15rem; height: 1.15rem; }
    .attendre { justify-self: start; }
    .facultatif { font-weight: 400; color: var(--muted); }
  `],
})
export class RepondreConsigneComponent implements OnDestroy {
  private readonly service = inject(ConsignesService);
  readonly demande = input<ReponseAFaire | null>(null);
  readonly fermee = output<void>();
  readonly envoyee = output<Consigne>();
  readonly voix = new EnregistreurVocal();
  readonly texte = signal('');
  readonly attendre = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');

  readonly fait = computed(() => this.demande()?.mode === 'fait');
  readonly titre = computed(() => { const d = this.demande(); return !d ? '' : d.mode === 'fait' ? 'Le soin est fait ?' : `Répondre ${d.a}`; });
  readonly aide = computed(() => ({medecin: 'Précisez ce que l’équipe doit faire.', equipe: 'Posez votre question, ou dites ce que vous avez vu.',
    fait: 'Facultatif : ce que vous avez vu, comment va le patient.'})[this.demande()?.mode ?? 'equipe']);
  readonly exemple = computed(() => ({medecin: 'Ex. : la jambe gauche, deux fois par jour', equipe: 'Ex. : quel côté ? le patient a mal',
    fait: 'Ex. : plaie propre, patient calme'})[this.demande()?.mode ?? 'equipe']);
  /** Tant que le soin n'est pas fait, l'équipe peut dire qu'elle attend la réponse. */
  readonly peutAttendre = computed(() => { const d = this.demande(); return d?.mode === 'equipe' && (d.consigne.etat === 'A_ECOUTER' || d.consigne.etat === 'COMPRISE'); });

  constructor() {
    effect(() => {
      const d = this.demande();
      untracked(() => {
        this.voix.effacer();
        this.texte.set('');
        this.erreur.set('');
        this.attendre.set(d?.mode === 'equipe' && d.consigne.etat === 'A_ECOUTER');
      });
    });
  }

  ngOnDestroy(): void { this.voix.effacer(); }
  vide(): boolean { return !this.voix.message() && !this.texte().trim(); }

  fermer(): void {
    if (this.envoi()) return;
    this.voix.effacer();
    this.fermee.emit();
  }

  envoyer(): void {
    const d = this.demande(), son = this.voix.message();
    if (!d || this.envoi() || this.voix.occupe() || (d.mode !== 'fait' && this.vide())) return;
    const message: MessageAEnvoyer = {texte: this.texte().trim() || null, audio: son?.audio ?? null, type: son?.type ?? null, dureeSecondes: son?.duree ?? null};
    const c = d.consigne;
    this.envoi.set(true);
    this.erreur.set('');
    (d.mode === 'fait' ? this.service.faire(c.id, message, c.patient)
      : this.peutAttendre() && this.attendre() ? this.service.questionner(c.id, message, c.patient)
      : this.service.discuter(c.id, message, d.mode === 'medecin', c.patient)).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => { this.voix.effacer(); this.envoyee.emit(r); },
      error: e => this.erreur.set(messageErreur(e, 'Ce n’est pas parti. Votre message est toujours là : réessayez.')),
    });
  }
}
