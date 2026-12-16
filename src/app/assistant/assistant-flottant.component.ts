import { Component, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AssistantComponent } from './assistant.component';

@Component({
  selector: 'app-assistant-flottant',
  imports: [MatIconModule, AssistantComponent],
  template: `
    <aside id="assistant-flottant" aria-labelledby="assistant-flottant-titre" [hidden]="!ouvert()"
           (keydown.escape)="$event.stopPropagation(); fermer(lanceur)">
      <header>
        <h2 id="assistant-flottant-titre">Assistant Keneyaso</h2>
        <button #fermeture type="button" aria-label="Réduire l’assistant" (click)="fermer(lanceur)">
          <mat-icon aria-hidden="true">close</mat-icon>
        </button>
      </header>
      @if (charge()) { <app-assistant [compact]="true" /> }
    </aside>
    <button #lanceur type="button" class="lanceur" aria-controls="assistant-flottant"
            [attr.aria-expanded]="ouvert()" (click)="basculer(fermeture)">
      <mat-icon aria-hidden="true">{{ ouvert() ? 'expand_more' : 'chat_bubble_outline' }}</mat-icon>
      <span class="texte-lanceur">{{ ouvert() ? 'Réduire' : 'Assistant' }}</span>
    </button>
  `,
  styles: [`
    :host { position: fixed; right: max(1rem, env(safe-area-inset-right)); bottom: max(1rem, env(safe-area-inset-bottom)); z-index: 20; display: grid; justify-items: end; gap: .6rem; }
    aside { display: flex; flex-direction: column; width: min(28rem, calc(100vw - 2rem)); height: min(38rem, calc(100dvh - 6rem)); background: #fff; border: 1px solid var(--line, #d6e2df); border-radius: 1rem; overflow: hidden; box-shadow: 0 16px 40px #132b2540; }
    aside[hidden] { display: none; }
    header { display: flex; justify-content: space-between; align-items: center; padding: .4rem .65rem .4rem 1rem; background: #123a37; color: #fff; }
    h2 { margin: 0; font-size: 1rem; }
    app-assistant { flex: 1; min-height: 0; }
    button { cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 44px; min-width: 44px; border: 0; color: #fff; background: transparent; font: inherit; }
    button:focus-visible { outline: 3px solid #278577; outline-offset: 3px; }
    .lanceur { background: #123a37; border-radius: 999px; padding: .5rem 1rem; font-weight: 700; box-shadow: 0 4px 16px #132b2540; }
    /* Petit écran : bouton rond qui ne masque ni le total ni « Encaisser », panneau en feuille du bas. */
    @media (max-width: 640px) {
      :host { right: max(.75rem, env(safe-area-inset-right)); bottom: max(.75rem, env(safe-area-inset-bottom)); }
      .lanceur { width: 52px; height: 52px; padding: 0; }
      .texte-lanceur { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      aside { position: fixed; left: 0; right: 0; bottom: 0; width: 100vw; height: min(78dvh, 40rem); border-radius: 1rem 1rem 0 0; }
    }
  `],
})
export class AssistantFlottantComponent {
  readonly ouvert = signal(false);
  readonly charge = signal(false);

  basculer(fermeture: HTMLButtonElement): void {
    this.ouvert.update(valeur => !valeur);
    if (!this.ouvert()) return;
    this.charge.set(true);
    requestAnimationFrame(() => { if (this.ouvert()) fermeture.focus(); });
  }

  fermer(lanceur: HTMLButtonElement): void {
    this.ouvert.set(false);
    lanceur.focus();
  }
}
