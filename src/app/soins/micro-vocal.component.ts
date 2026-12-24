import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { minutage } from '../service/consignes.service';
import { DUREE_MAX, EnregistreurVocal } from './enregistreur-vocal';
import { LecteurVocalComponent } from './lecteur-vocal.component';

/** Un gros bouton pour parler, un pour finir, puis on réécoute : le même pour le médecin et pour l'équipe de soins. */
@Component({
  selector: 'app-micro-vocal',
  standalone: true,
  imports: [MatIconModule, LecteurVocalComponent],
  template: `
<section class="micro" [class.discret]="discret() && voix().etat() === 'pret'">
  @switch (voix().etat()) {
    @case ('fini') {
      @if (voix().message(); as m) {
        <app-lecteur-vocal [url]="m.url" [duree]="m.duree" />
        @if (voix().silencieux()) { <p class="ui-alerte" role="alert">On n’entend presque rien. Réécoutez, et recommencez plus près du micro si besoin.</p> }
        <button type="button" class="ui-button" (click)="voix().demarrer()" [disabled]="desactive()"><mat-icon aria-hidden="true">refresh</mat-icon> Recommencer</button>
      }
    }
    @case ('enregistre') {
      <button type="button" class="parler actif" (click)="voix().arreter()" [style.--volume]="voix().volume()" aria-label="Terminer l’enregistrement">
        <mat-icon aria-hidden="true">stop</mat-icon></button>
      <strong class="temps" aria-live="off">{{ minutes(voix().secondes()) }}</strong>
      <p>Parlez… Touchez le bouton rouge quand vous avez fini.
        @if (voix().secondes() >= max - 20) { <b>Encore {{ max - voix().secondes() }} s.</b> }</p>
    }
    @default {
      <button type="button" class="parler" (click)="voix().demarrer()" [disabled]="voix().etat() === 'attente' || desactive()" aria-label="Enregistrer un message vocal">
        <mat-icon aria-hidden="true">mic</mat-icon></button>
      <strong>{{ voix().etat() === 'attente' ? 'Autorisez le micro…' : 'Touchez pour parler' }}</strong>
      @if (aide()) { <p>{{ aide() }}</p> }
    }
  }
  @if (voix().erreur()) { <p class="ui-alerte" role="alert">{{ voix().erreur() }}</p> }
</section>`,
  styles: [`
    .micro { display: grid; justify-items: center; gap: .55rem; padding: 1.1rem; border: 1px dashed var(--line); border-radius: 16px; text-align: center; }
    p { margin: 0; color: var(--muted); }
    p.ui-alerte { color: #8f2131; }
    app-lecteur-vocal { width: 100%; box-sizing: border-box; }
    .parler { display: grid; place-items: center; width: 6rem; height: 6rem; border: 0; border-radius: 50%; background: var(--accent); color: #fff; cursor: pointer; box-shadow: 0 8px 22px #0f2b2a2e; }
    .parler mat-icon { font-size: 3rem; width: 3rem; height: 3rem; }
    .parler:hover:not(:disabled):not(.actif) { background: var(--accent-hover); }
    .parler:focus-visible { outline: 4px solid #0f766e55; outline-offset: 3px; }
    .parler.actif { background: #c02638; box-shadow: 0 0 0 calc(4px + var(--volume, 0) * 26px) #c0263826; transition: box-shadow .1s linear; }
    .temps { font-size: 1.6rem; font-variant-numeric: tabular-nums; }
    /* Quand parler est facultatif, le micro reste à portée sans prendre toute la place. */
    .discret { padding: .8rem; }
    .discret .parler { width: 3.6rem; height: 3.6rem; }
    .discret .parler mat-icon { font-size: 1.9rem; width: 1.9rem; height: 1.9rem; }
  `],
})
export class MicroVocalComponent {
  readonly voix = input.required<EnregistreurVocal>();
  readonly aide = input('');
  readonly desactive = input(false);
  readonly discret = input(false);
  readonly minutes = minutage;
  readonly max = DUREE_MAX;
}
