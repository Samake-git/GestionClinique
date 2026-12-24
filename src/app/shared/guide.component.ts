import { jetonWeb } from '../service/session-web';
import { Component, computed, DestroyRef, effect, HostListener, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { canAccess, staffNavigation } from '../staff-access';
import { AuthService } from '../service/auth.service';
import { GUIDES } from './guides';

/**
 * Bouton « Guide » placé dans l’en-tête d’une page : ouvre, sur le côté, la marche à suivre de la page
 * (à quoi elle sert, étapes numérotées à cocher, bon à savoir, pages liées). Comme le panneau « Info »
 * d’une console cloud : la page reste utilisable pendant la lecture. Il s’ouvre seul à la première visite, sauf sur un écran
 * trop étroit où il cacherait la page : le bouton est alors mis en valeur jusqu’à la première lecture.
 *
 * <app-guide cle="pharmacie" />
 */
@Component({
  selector: 'app-guide',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
    @if (guide(); as g) {
      <button type="button" class="ui-button declencheur" [class.a-lire]="aLire()" (click)="basculer()" [attr.aria-expanded]="ouvert()"
        [attr.aria-controls]="'guide-' + cle()">
        <mat-icon aria-hidden="true">help_outline</mat-icon> Guide
        @if (restantes() > 0 && restantes() < g.etapes.length) { <span class="reste">{{ restantes() }}</span> }
      </button>
      @if (ouvert()) {
        <aside class="panneau" [id]="'guide-' + cle()" role="complementary" [attr.aria-label]="'Guide : ' + g.titre">
          <header>
            <span class="pastille"><mat-icon aria-hidden="true">{{ g.icone }}</mat-icon></span>
            <div><small>Guide</small><h2>{{ g.titre }}</h2></div>
            <button type="button" class="fermer" (click)="fermer()" aria-label="Fermer le guide"><mat-icon aria-hidden="true">close</mat-icon></button>
          </header>
          <div class="corps">
            <p class="resume">{{ g.resume }}</p>
            @if (g.prerequis?.length) {
              <section class="encart">
                <h3><mat-icon aria-hidden="true">checklist</mat-icon> Avant de commencer</h3>
                <ul>@for (p of g.prerequis; track p) { <li>{{ p }}</li> }</ul>
              </section>
            }
            <section>
              <div class="titre-etapes">
                <h3>Étapes</h3>
                <span class="avancement">{{ g.etapes.length - restantes() }} / {{ g.etapes.length }}</span>
              </div>
              <div class="barre" aria-hidden="true"><span [style.width.%]="(g.etapes.length - restantes()) / g.etapes.length * 100"></span></div>
              <ol class="etapes">
                @for (e of g.etapes; track e.titre; let i = $index) {
                  <li [class.faite]="faites().has(i)">
                    <label class="coche" [attr.aria-label]="'Étape ' + (i + 1) + ' faite'">
                      <input type="checkbox" [checked]="faites().has(i)" (change)="cocher(i)">
                      <span>{{ i + 1 }}</span>
                    </label>
                    <div>
                      <strong>{{ e.titre }}</strong>
                      <p>{{ e.texte }}</p>
                      @if (e.lien && accessible(e.lien.route)) { <a [routerLink]="e.lien.route" (click)="naviguer()">{{ e.lien.libelle }} <mat-icon aria-hidden="true">arrow_forward</mat-icon></a> }
                    </div>
                  </li>
                }
              </ol>
            </section>
            @if (g.astuces?.length) {
              <section class="encart astuces">
                <h3><mat-icon aria-hidden="true">lightbulb</mat-icon> Bon à savoir</h3>
                <ul>@for (a of g.astuces; track a) { <li>{{ a }}</li> }</ul>
              </section>
            }
            @if (g.automatique?.length) {
              <section class="encart auto">
                <h3><mat-icon aria-hidden="true">bolt</mat-icon> Ce que Keneyaso fait pour vous</h3>
                <ul>@for (a of g.automatique; track a) { <li>{{ a }}</li> }</ul>
              </section>
            }
            @if (liensAccessibles(g.liens).length) {
              <section>
                <h3>Pages liées</h3>
                <nav class="liens" aria-label="Pages liées">
                  @for (l of liensAccessibles(g.liens); track l.route) {
                    <a [routerLink]="l.route" (click)="naviguer()"><mat-icon aria-hidden="true">{{ l.icone || 'chevron_right' }}</mat-icon>{{ l.libelle }}</a>
                  }
                </nav>
              </section>
            }
          </div>
          <footer>
            <button type="button" class="ui-button" (click)="reinitialiser()" [disabled]="!faites().size">Recommencer les étapes</button>
            <button type="button" class="ui-button primary" (click)="fermer()">J’ai compris</button>
          </footer>
        </aside>
      }
    }
  `,
  styles: [`
    :host { display: contents; }
    .declencheur { gap: .35rem; }
    .declencheur.a-lire { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
    .declencheur mat-icon { font-size: 1.15rem; width: 1.15rem; height: 1.15rem; }
    .reste { display: grid; place-items: center; min-width: 1.25rem; height: 1.25rem; padding: 0 .3rem; border-radius: 99px;
      background: var(--accent); color: #fff; font-size: .72rem; font-weight: 700; }
    .panneau { position: fixed; top: 0; right: 0; bottom: 0; z-index: 950; display: flex; flex-direction: column;
      width: min(26rem, 100vw); background: #fff; border-left: 1px solid var(--line); box-shadow: -18px 0 40px #0b2b2922;
      animation: entree .18s ease-out; color: var(--ink); text-align: left; }
    @keyframes entree { from { transform: translateX(24px); opacity: 0; } }
    header { display: flex; align-items: center; gap: .75rem; padding: 1rem 1rem .9rem 1.2rem;
      background: linear-gradient(135deg, var(--accent-soft), #fff 75%); border-bottom: 1px solid var(--line); }
    header > div { flex: 1; min-width: 0; }
    header small { color: var(--accent); font-weight: 700; text-transform: uppercase; letter-spacing: .06em; font-size: .7rem; }
    h2 { margin: .1rem 0 0; font: 700 1.15rem/1.25 var(--title-font); }
    .pastille { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 12px; background: #fff; color: var(--accent);
      box-shadow: 0 4px 12px #0f2b2a17; flex: none; }
    .fermer { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border: 0; border-radius: 50%; background: transparent;
      color: var(--muted); cursor: pointer; }
    .fermer:hover { background: #0f2b2a10; color: var(--ink); }
    .corps { flex: 1; overflow: auto; display: grid; align-content: start; gap: 1.1rem; padding: 1.1rem 1.2rem; }
    .resume { margin: 0; color: var(--ink); line-height: 1.5; }
    h3 { display: flex; align-items: center; gap: .4rem; margin: 0 0 .5rem; font-size: .95rem; }
    h3 mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; color: var(--accent); }
    .titre-etapes { display: flex; justify-content: space-between; align-items: baseline; }
    .avancement { color: var(--muted); font-size: .85rem; font-weight: 600; }
    .barre { height: 6px; border-radius: 99px; background: #e8eeec; overflow: hidden; margin-bottom: .7rem; }
    .barre span { display: block; height: 100%; background: var(--accent); transition: width .2s; }
    .etapes { display: grid; gap: .55rem; margin: 0; padding: 0; list-style: none; }
    .etapes li { display: grid; grid-template-columns: auto 1fr; gap: .7rem; padding: .7rem .75rem; border: 1px solid var(--line);
      border-radius: 12px; background: #fff; }
    .etapes li.faite { background: #f4faf8; }
    .etapes li.faite strong { color: var(--muted); text-decoration: line-through; }
    .etapes p { margin: .2rem 0 0; color: var(--muted); font-size: .88rem; line-height: 1.45; }
    .etapes a, .liens a { display: inline-flex; align-items: center; gap: .25rem; margin-top: .35rem; color: var(--accent); font-weight: 600;
      font-size: .88rem; text-decoration: none; }
    .etapes a mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .coche { position: relative; display: grid; place-items: center; width: 1.8rem; height: 1.8rem; cursor: pointer; }
    .coche input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .coche span { display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border-radius: 50%; border: 2px solid var(--accent);
      color: var(--accent); font-weight: 700; font-size: .85rem; }
    .faite .coche span { background: var(--accent); color: #fff; font-size: 0; }
    .faite .coche span::after { content: '✓'; font-size: .95rem; }
    .coche input:focus-visible + span { outline: 3px solid #09665c55; outline-offset: 2px; }
    .encart { padding: .8rem .9rem; border-radius: 12px; background: var(--surface-muted, #f5f8f7); }
    .encart ul { display: grid; gap: .35rem; margin: 0; padding-left: 1.1rem; font-size: .88rem; line-height: 1.45; }
    .astuces { background: #fff8e8; }
    .astuces h3 mat-icon { color: #9a6200; }
    .auto { background: #eef4ff; }
    .auto h3 mat-icon { color: #2a5bd7; }
    .liens { display: grid; gap: .2rem; }
    .liens a { margin: 0; padding: .35rem 0; }
    .liens mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    footer { display: flex; justify-content: space-between; gap: .5rem; padding: .8rem 1.2rem 1rem; border-top: 1px solid var(--line); }
    @media print { .panneau, .declencheur { display: none; } }
  `],
})
export class GuideComponent {
  readonly cle = input.required<string>();
  /** Vrai quand la page est ouverte pour une action précise (ex. encaisser) : le guide ne s’ouvre pas de lui-même. */
  readonly discret = input(false);
  readonly guide = computed(() => GUIDES[this.cle()]);
  private readonly auth = inject(AuthService);

  /** Un lien vers une page que la personne ne peut pas ouvrir n'est pas proposé (elle tomberait sur « accès indisponible »). */
  accessible(route: string): boolean {
    const chemin = route.split('?')[0].replace(/^\//, '');
    const entree = staffNavigation.find(n => n.path === chemin);
    return !entree || canAccess(this.auth, entree.access);
  }

  liensAccessibles<T extends {route: string}>(liens?: readonly T[]): T[] { return (liens ?? []).filter(l => this.accessible(l.route)); }
  readonly ouvert = signal(false);
  readonly aLire = signal(false);
  readonly faites = signal(new Set<number>());
  readonly restantes = computed(() => (this.guide()?.etapes.length ?? 0) - this.faites().size);

  constructor() {
    effect(() => {
      const cle = this.cle();
      this.faites.set(new Set(this.lire<number[]>(`faites.${cle}`) ?? []));
      // Première visite de la page : le guide s’ouvre de lui-même, une seule fois, si la page peut se décaler à côté (voir styles.css).
      if (this.guide() && !this.discret() && !this.lire<boolean>(`vu.${cle}`)) {
        if (window.innerWidth >= 1280) this.basculer(); else this.aLire.set(true);
      }
    }, {allowSignalWrites: true});
  }

  private readonly decalage = effect(() => document.body.classList.toggle('guide-ouvert', this.ouvert()));
  private readonly nettoyage = inject(DestroyRef).onDestroy(() => document.body.classList.remove('guide-ouvert'));

  @HostListener('document:keydown.escape')
  echap(): void { this.fermer(); }

  basculer(): void {
    this.ouvert.update(v => !v);
    this.aLire.set(false);
    this.ecrire(`vu.${this.cle()}`, true);
  }
  fermer(): void { this.ouvert.set(false); }

  /** Sur petit écran, le panneau couvre la page : il se ferme quand on suit un lien. */
  naviguer(): void { if (window.innerWidth < 900) this.fermer(); }

  cocher(index: number): void {
    const faites = new Set(this.faites());
    if (faites.has(index)) faites.delete(index); else faites.add(index);
    this.faites.set(faites);
    this.ecrire(`faites.${this.cle()}`, [...faites]);
  }

  reinitialiser(): void {
    this.faites.set(new Set());
    this.ecrire(`faites.${this.cle()}`, []);
  }

  /** Avancement propre à chaque compte : deux personnes sur le même poste ne partagent pas leurs coches. */
  private prefixe(): string {
    const jeton = jetonWeb() ?? '';
    let compte = 'anonyme';
    try { compte = JSON.parse(atob(jeton.split('.')[1] ?? ''))?.sub ?? compte; } catch { /* jeton absent */ }
    return `keneyaso.guide.${compte}.`;
  }

  private lire<T>(cle: string): T | null {
    try { return JSON.parse(localStorage.getItem(this.prefixe() + cle) ?? 'null') as T | null; } catch { return null; }
  }

  private ecrire(cle: string, valeur: unknown): void {
    try { localStorage.setItem(this.prefixe() + cle, JSON.stringify(valeur)); } catch { /* stockage plein ou interdit */ }
  }
}
