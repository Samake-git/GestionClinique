import { A11yModule } from '@angular/cdk/a11y';
import { afterNextRender, Component, DestroyRef, effect, ElementRef, HostListener, inject, input, output } from '@angular/core';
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
  imports: [MatIconModule, A11yModule],
  template: `
    @if (ouverte()) {
      <div class="cadre" (mousedown)="clicFond($event)">
        <section class="modale" [class.danger]="ton() === 'danger'" [style.--largeur]="largeur()" role="dialog" aria-modal="true"
          [attr.aria-labelledby]="id" cdkTrapFocus (keydown.escape)="demanderFermeture()">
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
        </section>
      </div>
    }
  `,
  styles: [`
    /* Sous la couche des menus Material (1000) : listes déroulantes, calendriers et confirmations restent au-dessus. */
    .cadre { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; padding: 3vh 3vw;
      background: #0b2422a0; backdrop-filter: blur(3px); animation: voile .15s ease-out; }
    .modale { display: flex; flex-direction: column; width: min(var(--largeur, 34rem), 94vw); max-height: 92vh;
      border-radius: 20px; background: var(--surface, #fff); color: var(--ink);
      box-shadow: 0 28px 70px #0b2b2950, 0 2px 6px #0b2b2920; overflow: hidden; animation: apparition .18s ease-out; }
    @keyframes voile { from { opacity: 0; } }
    @keyframes apparition { from { opacity: 0; transform: translateY(12px) scale(.985); } }
    header { display: flex; align-items: center; gap: .85rem; padding: 1.1rem 1.25rem 1rem 1.4rem;
      background: linear-gradient(135deg, var(--accent-soft, #e2f4ef), #fff 70%); border-bottom: 1px solid var(--line); }
    .danger header { background: linear-gradient(135deg, #fde9ec, #fff 70%); }
    .pastille { display: grid; place-items: center; flex: none; width: 2.6rem; height: 2.6rem; border-radius: 13px;
      background: #fff; color: var(--accent); box-shadow: 0 4px 12px #0f2b2a17; }
    .danger .pastille { color: #b42335; }
    .titres { flex: 1; min-width: 0; }
    h2 { margin: 0; font: 700 1.15rem/1.25 var(--title-font); color: var(--ink); }
    .titres p { margin: .2rem 0 0; color: var(--muted); font-size: .9rem; }
    .fermer { display: grid; place-items: center; flex: none; width: 2.2rem; height: 2.2rem; border: 0; border-radius: 50%;
      background: transparent; color: var(--muted); cursor: pointer; }
    .fermer:hover { background: #0f2b2a10; color: var(--ink); }
    .corps { display: grid; gap: .9rem; padding: 1.2rem 1.4rem; overflow: auto; }
    footer { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: .55rem; padding: .9rem 1.4rem 1.2rem;
      border-top: 1px solid var(--line); background: #fbfdfc; }
    footer:empty { display: none; }
    @media (max-width: 560px) { .cadre { place-items: end center; padding: 0; } .modale { width: 100vw; max-height: 94vh; border-radius: 20px 20px 0 0; } }
    @media (prefers-reduced-motion: reduce) { .cadre, .modale { animation: none; } }
  `],
})
export class ModaleComponent {
  private static ouvertes = 0;
  private static compteur = 0;
  /** Fenêtres ouvertes, la dernière au-dessus. */
  private static readonly pile: ModaleComponent[] = [];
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
  private verrouille = false;

  private readonly hote: HTMLElement = inject(ElementRef).nativeElement;
  private focusPrecedent: HTMLElement | null = null;

  constructor() {
    // Rattachée au <body> : aucun conteneur de la page (menu latéral, zone défilante) ne peut passer devant.
    afterNextRender(() => document.body.appendChild(this.hote));
    effect(() => {
      const ouverte = this.ouverte();
      // La page derrière la fenêtre ne défile plus tant qu'une fenêtre est ouverte.
      this.verrouiller(ouverte);
      if (ouverte) {
        this.focusPrecedent = document.activeElement as HTMLElement | null;
        setTimeout(() => this.focusInitial());
      } else if (this.focusPrecedent) {
        const cible = this.focusPrecedent;
        this.focusPrecedent = null;
        setTimeout(() => cible.isConnected && cible.focus());
      }
    });
    inject(DestroyRef).onDestroy(() => { this.verrouiller(false); this.hote.remove(); });
  }

  /** Premier champ du formulaire, sinon le bouton de fermeture. */
  private focusInitial(): void {
    const champ = this.hote.querySelector<HTMLElement>(
      '.corps :is(input, select, textarea):not([disabled]):not([type=hidden]), .corps button:not([disabled]), footer button:not([disabled])');
    (champ ?? this.hote.querySelector<HTMLElement>('.fermer'))?.focus();
  }

  demanderFermeture(): void { if (!this.occupee()) this.fermee.emit(); }

  clicFond(evenement: MouseEvent): void {
    if (evenement.target === evenement.currentTarget) this.demanderFermeture();
  }

  /** Après un envoi refusé, le bouton grisé a perdu le focus : Échap doit quand même fermer la fenêtre du dessus. */
  @HostListener('document:keydown.escape')
  echapSansFocus(): void {
    if (this.ouverte() && document.activeElement === document.body && ModaleComponent.pile.at(-1) === this
      && !document.querySelector('.cdk-overlay-container .cdk-overlay-pane')) this.demanderFermeture();
  }

  private verrouiller(oui: boolean): void {
    if (oui === this.verrouille) return;
    this.verrouille = oui;
    if (oui) ModaleComponent.pile.push(this); else ModaleComponent.pile.splice(ModaleComponent.pile.indexOf(this), 1);
    ModaleComponent.ouvertes += oui ? 1 : -1;
    document.body.style.overflow = ModaleComponent.ouvertes > 0 ? 'hidden' : '';
    document.body.classList.toggle('modale-ouverte', ModaleComponent.ouvertes > 0);
  }
}
