import { Component, effect, ElementRef, input, output, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Fenêtre modale commune à toute l'application : toute création, modification, annulation ou suppression
 * s'ouvre dans cette fenêtre. Le contenu est projeté ; les boutons vont dans l'emplacement [actions].
 *
 * <app-modale [ouverte]="edition" titre="Nouveau patient" icone="person_add" (fermee)="edition = false">
 *   ...formulaire...
 *   <ng-container actions>...boutons...</ng-container>
 * </app-modale>
 */
@Component({
  selector: 'app-modale',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <dialog #dialogue class="modale" [class.danger]="ton() === 'danger'" [style.--largeur]="largeur()"
      (cancel)="$event.preventDefault(); demanderFermeture()" (click)="clicFond($event)" [attr.aria-labelledby]="id">
      <header>
        @if (icone()) { <span class="pastille"><mat-icon aria-hidden="true">{{ icone() }}</mat-icon></span> }
        <div class="titres">
          <h2 [id]="id">{{ titre() }}</h2>
          @if (sousTitre()) { <p>{{ sousTitre() }}</p> }
        </div>
        <button type="button" class="fermer" (click)="demanderFermeture()" aria-label="Fermer" [disabled]="occupee()">
          <mat-icon aria-hidden="true">close</mat-icon></button>
      </header>
      <div class="corps"><ng-content /></div>
      <footer><ng-content select="[actions]" /></footer>
    </dialog>
  `,
  styles: [`
    .modale { width: min(var(--largeur, 34rem), 94vw); max-height: 90vh; padding: 0; border: 0; border-radius: 20px;
      background: var(--surface, #fff); color: var(--ink); box-shadow: 0 28px 70px #0b2b2950, 0 2px 6px #0b2b2920; overflow: hidden; }
    .modale[open] { display: flex; flex-direction: column; animation: apparition .18s ease-out; }
    .modale::backdrop { background: #0b2422a0; backdrop-filter: blur(3px); }
    @keyframes apparition { from { opacity: 0; transform: translateY(12px) scale(.985); } }
    header { display: flex; align-items: center; gap: .85rem; padding: 1.1rem 1.25rem 1rem 1.4rem;
      background: linear-gradient(135deg, var(--accent-soft, #e2f4ef), #fff 70%); border-bottom: 1px solid var(--line); }
    .danger header { background: linear-gradient(135deg, #fde9ec, #fff 70%); }
    .pastille { display: grid; place-items: center; flex: none; width: 2.6rem; height: 2.6rem; border-radius: 13px;
      background: #fff; color: var(--accent); box-shadow: 0 4px 12px #0f2b2a17; }
    .danger .pastille { color: #b42335; }
    .titres { flex: 1; min-width: 0; }
    h2 { margin: 0; font: 700 1.15rem/1.25 var(--title-font); }
    .titres p { margin: .2rem 0 0; color: var(--muted); font-size: .9rem; }
    .fermer { display: grid; place-items: center; flex: none; width: 2.2rem; height: 2.2rem; border: 0; border-radius: 50%;
      background: transparent; color: var(--muted); cursor: pointer; }
    .fermer:hover { background: #0f2b2a10; color: var(--ink); }
    .corps { display: grid; gap: .9rem; padding: 1.2rem 1.4rem; overflow: auto; }
    footer { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .55rem; padding: .9rem 1.4rem 1.2rem; }
    footer:empty { display: none; }
    @media (prefers-reduced-motion: reduce) { .modale[open] { animation: none; } }
  `],
})
export class ModaleComponent {
  private static compteur = 0;
  readonly id = `modale-titre-${++ModaleComponent.compteur}`;
  readonly ouverte = input(false);
  readonly titre = input.required<string>();
  readonly sousTitre = input<string>('');
  readonly icone = input<string>('');
  readonly ton = input<'normal' | 'danger'>('normal');
  readonly largeur = input('34rem');
  /** Pendant un envoi, la fenêtre ne se ferme pas. */
  readonly occupee = input(false);
  readonly fermee = output<void>();
  private readonly dialogue = viewChild.required<ElementRef<HTMLDialogElement>>('dialogue');

  constructor() {
    effect(() => {
      const d = this.dialogue().nativeElement;
      if (this.ouverte() && !d.open) d.showModal();
      if (!this.ouverte() && d.open) d.close();
    });
  }

  demanderFermeture(): void { if (!this.occupee()) this.fermee.emit(); }

  clicFond(evenement: MouseEvent): void {
    if (evenement.target === this.dialogue().nativeElement) this.demanderFermeture();
  }
}
