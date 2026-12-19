import { Component, computed, input, output } from '@angular/core';

export interface EtapeGuidee { cle: string; libelle: string; faite?: boolean; facultative?: boolean; }

/**
 * Frise d'étapes d'une saisie guidée (dans une fenêtre) : l'étape en cours est mise en avant, les étapes validées sont cochées.
 * On peut revenir sur une étape déjà validée ou précédente ; on n'avance que par le bouton « Valider et continuer ».
 */
@Component({
  selector: 'app-etapes',
  standalone: true,
  template: `
<ol class="frise" [attr.aria-label]="libelle()" [style.--colonnes]="colonnes()">
  @for (e of etapes(); track e.cle; let i = $index) {
    <li [class.actuelle]="e.cle === courante()" [class.faite]="e.faite" [class.facultative]="e.facultative">
      <button type="button" [disabled]="!accessible(i)" (click)="choisie.emit(e.cle)" [attr.aria-current]="e.cle === courante() ? 'step' : null">
        <span class="pastille" aria-hidden="true">{{ e.faite && e.cle !== courante() ? '✓' : i + 1 }}</span>
        <span class="texte">{{ e.libelle }}@if (e.facultative) { <small>facultatif</small> }</span>
      </button>
    </li>
  }
</ol>
<div class="progression" aria-hidden="true"><span [style.width.%]="pourcentage()"></span></div>
<p class="compte">Étape {{ rang() + 1 }} sur {{ etapes().length }} · {{ faites() }} validée(s)</p>`,
  styles: [`
    :host { display: block; margin-bottom: 1rem; }
    .frise { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.6rem, 1fr)); gap: .35rem; list-style: none; margin: 0; padding: 0; }
    .frise button { width: 100%; display: flex; align-items: center; gap: .4rem; padding: .45rem .5rem; border: 0; border-radius: 10px;
      background: #f1f5f4; color: var(--muted); font: 600 .78rem/1.15 inherit; text-align: left; cursor: pointer; min-height: 2.6rem; }
    .frise button:disabled { cursor: default; opacity: .7; }
    .frise button:not(:disabled):hover { background: #e6efed; }
    .pastille { display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: #dfe8e6; flex: none; font-size: .78rem; }
    .texte { display: grid; }
    .texte small { font-weight: 500; font-size: .7rem; opacity: .8; }
    li.actuelle button { background: var(--accent-soft); color: #14564e; box-shadow: inset 0 0 0 1.5px var(--accent); }
    li.actuelle .pastille { background: var(--accent); color: #fff; }
    li.faite .pastille { background: #16a34a; color: #fff; }
    .progression { height: 4px; border-radius: 4px; background: #e5ecea; margin-top: .6rem; overflow: hidden; }
    .progression span { display: block; height: 100%; background: var(--accent); transition: width .25s ease; }
    .compte { margin: .3rem 0 0; color: var(--muted); font-size: .78rem; }
    @media (max-width: 900px) { .frise { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    @media (max-width: 520px) { .frise { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `],
})
export class EtapesComponent {
  readonly etapes = input.required<EtapeGuidee[]>();
  readonly courante = input.required<string>();
  readonly libelle = input('Étapes de la saisie');
  /** Vrai : toutes les étapes sont accessibles (modification d'un dossier déjà rempli). */
  readonly libre = input(false);
  readonly choisie = output<string>();

  readonly rang = computed(() => Math.max(0, this.etapes().findIndex(e => e.cle === this.courante())));
  readonly faites = computed(() => this.etapes().filter(e => e.faite).length);
  readonly pourcentage = computed(() => this.etapes().length ? this.faites() / this.etapes().length * 100 : 0);
  readonly colonnes = computed(() => Math.min(this.etapes().length, 9));

  accessible(i: number): boolean {
    if (this.libre() || i <= this.rang()) return true;
    // On peut sauter vers une étape si toutes celles d'avant sont validées ou facultatives.
    return this.etapes().slice(0, i).every(e => e.faite || e.facultative);
  }
}
