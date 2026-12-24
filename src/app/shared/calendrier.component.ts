import { Component, computed, DestroyRef, ElementRef, forwardRef, HostListener, inject, input, model, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const JOURS_COURTS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

interface Case { iso: string; numero: number; dansMois: boolean; aujourdhui: boolean; choisi: boolean; horsLimite: boolean; weekend: boolean; }

/** Date du jour à Bamako (UTC+0), au format AAAA-MM-JJ. */
export function isoAujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function versIso(a: number, m: number, j: number): string { return `${a}-${String(m + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`; }
function lire(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
  return new Date(a, m - 1, j, 12);
}
function ajouterJours(iso: string, n: number): string {
  const d = lire(iso) ?? new Date();
  d.setDate(d.getDate() + n);
  return versIso(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Calendrier complet : un clic sur la date ouvre le mois entier (changement de mois et d'année, « Aujourd'hui »,
 * clavier). Deux présentations :
 *  - « navigation » : ‹ Samedi 19 Décembre › pour passer d'un jour à l'autre (planning, journal, soins) ;
 *  - « champ » : un champ de saisie de date, pour les formulaires.
 * La valeur est une date AAAA-MM-JJ, liée par [(jour)], [(ngModel)] ou formControlName (remplace <input type="date">).
 */
@Component({
  selector: 'app-calendrier',
  standalone: true,
  imports: [MatIconModule],
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CalendrierComponent), multi: true}],
  host: {'[class.bloc]': "mode() === 'champ'"},
  template: `
<div class="cal" [class.champ]="mode() === 'champ'">
  @if (mode() === 'navigation') {
    <button type="button" class="fleche" (click)="decaler(-1)" [disabled]="desactive() || !peutDecaler(-1)" aria-label="Jour précédent"><mat-icon>chevron_left</mat-icon></button>
    <button type="button" class="date" (click)="basculer()" [disabled]="desactive()" [attr.aria-expanded]="ouvert()" aria-haspopup="dialog"
            [attr.aria-label]="(libelle() || 'Jour affiché') + ' : ' + texte() + '. Ouvrir le calendrier'">
      <mat-icon aria-hidden="true">calendar_month</mat-icon><span>{{ texte() }}</span>
      @if (estAujourdhui()) { <small class="pastille">Aujourd’hui</small> }
    </button>
    <button type="button" class="fleche" (click)="decaler(1)" [disabled]="desactive() || !peutDecaler(1)" aria-label="Jour suivant"><mat-icon>chevron_right</mat-icon></button>
    @if (!estAujourdhui() && boutonAujourdhui() && dansLimites(aujourdhui)) {
      <button type="button" class="retour" (click)="choisir(aujourdhui)">Aujourd’hui</button>
    }
  } @else {
    <button type="button" class="saisie" (click)="basculer()" [disabled]="desactive()" [attr.aria-expanded]="ouvert()" aria-haspopup="dialog"
            [attr.aria-label]="(libelle() || 'Date') + ' : ' + (jour() ? texte() : 'non renseignée') + '. Ouvrir le calendrier'">
      <span [class.vide]="!jour()">{{ jour() ? texteCourt() : (placeholder() || 'jj/mm/aaaa') }}</span>
      <mat-icon aria-hidden="true">calendar_month</mat-icon>
    </button>
    @if (jour() && effacable()) { <button type="button" class="effacer" (click)="poser(''); ouvert.set(false)" aria-label="Effacer la date"><mat-icon>close</mat-icon></button> }
  }

  @if (ouvert()) {
    <div class="popover" role="dialog" aria-label="Choisir une date" (keydown)="clavier($event)" [style.top.px]="position().top" [style.left.px]="position().left">
      @if (mode() === 'champ') {
        <label class="frappe">
          <span>Taper la date</span>
          <input #frappe type="text" inputmode="numeric" autocomplete="off" placeholder="jj/mm/aaaa" maxlength="10" [value]="texteCourt()"
                 (input)="taper($any($event.target).value)" (keydown.enter)="$event.preventDefault(); valider($any($event.target).value)"
                 [attr.aria-invalid]="!!erreurFrappe()" aria-describedby="frappe-aide">
          @if (erreurFrappe()) { <small class="erreur" id="frappe-aide">{{ erreurFrappe() }}</small> }
          @else { <small id="frappe-aide">Ex. 15031990, puis Entrée — ou choisissez ci-dessous.</small> }
        </label>
      }
      <div class="entete">
        <button type="button" class="nav" (click)="changerMois(-1)" aria-label="Mois précédent"><mat-icon>chevron_left</mat-icon></button>
        <div class="selects">
          <select [value]="vueMois()" (change)="vueMois.set(+$any($event.target).value)" aria-label="Mois">
            @for (m of mois; track $index) { <option [value]="$index" [selected]="$index === vueMois()">{{ m }}</option> }
          </select>
          <select [value]="vueAnnee()" (change)="vueAnnee.set(+$any($event.target).value)" aria-label="Année">
            @for (a of annees(); track a) { <option [value]="a" [selected]="a === vueAnnee()">{{ a }}</option> }
          </select>
        </div>
        <button type="button" class="nav" (click)="changerMois(1)" aria-label="Mois suivant"><mat-icon>chevron_right</mat-icon></button>
      </div>
      <div class="grille" role="grid">
        @for (j of joursCourts; track j) { <span class="tete" role="columnheader">{{ j }}</span> }
        @for (c of cases(); track c.iso) {
          <button type="button" class="jour" role="gridcell" [attr.data-iso]="c.iso"
                  [class.hors]="!c.dansMois" [class.auj]="c.aujourdhui" [class.choisi]="c.choisi" [class.we]="c.weekend"
                  [disabled]="c.horsLimite" [attr.aria-selected]="c.choisi" [attr.tabindex]="c.iso === focus() ? 0 : -1"
                  [attr.aria-label]="intitule(c.iso)" (click)="choisir(c.iso)">{{ c.numero }}</button>
        }
      </div>
      <div class="pied">
        <button type="button" class="lien" (click)="choisir(aujourdhui)" [disabled]="!dansLimites(aujourdhui)">Aujourd’hui</button>
        @if (mode() === 'navigation') {
          <button type="button" class="lien" (click)="choisir(ajouter(aujourdhui, -1))" [disabled]="!dansLimites(ajouter(aujourdhui, -1))">Hier</button>
        }
        <span class="espace"></span>
        <button type="button" class="lien" (click)="ouvert.set(false)">Fermer</button>
      </div>
    </div>
  }
</div>`,
  styles: [`
    :host { display: inline-block; position: relative; }
    :host(.bloc) { display: block; }
    .cal { display: inline-flex; align-items: center; gap: .4rem; position: relative; }
    .cal.champ { display: flex; width: 100%; }
    .fleche { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 12px; border: 1px solid var(--control-line, #829b98);
      background: #fff; cursor: pointer; color: var(--ink, #152b2c); }
    .fleche:hover:not(:disabled) { background: #e9f3f2; }
    .fleche:disabled { opacity: .35; cursor: default; }
    .date { display: inline-flex; align-items: center; gap: .45rem; min-width: 13rem; justify-content: center; padding: .55rem .9rem; border-radius: 12px;
      border: 1px solid transparent; background: transparent; cursor: pointer; font: 700 1.02rem var(--title-font, inherit); color: var(--ink, #152b2c); }
    .date:hover, .date[aria-expanded="true"] { border-color: var(--line, #d8e3e0); background: #fff; }
    .date mat-icon { color: var(--accent, #09665c); font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .pastille { font-weight: 600; font-size: .7rem; font-family: inherit; text-transform: none; background: var(--accent-soft, #e2f4ef); color: #14564e; border-radius: 100px; padding: .12rem .45rem; }
    .retour { border: 1px solid var(--line, #d8e3e0); background: #fff; border-radius: 100px; padding: .4rem .8rem; cursor: pointer; font-weight: 600; font-size: .85rem; font-family: inherit; color: var(--accent, #09665c); }
    .saisie { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 42px; padding: .45rem .7rem; text-align: left;
      border: 1px solid var(--control-line, #829b98); border-radius: 8px; background: #fff; cursor: pointer; font: inherit; color: inherit; }
    .saisie:focus-visible, .date:focus-visible, .fleche:focus-visible { outline: 2px solid var(--accent, #09665c); outline-offset: 2px; }
    .saisie mat-icon { color: var(--accent, #09665c); }
    .frappe { display: grid; gap: .2rem; margin-bottom: .6rem; font-size: .78rem; font-weight: 600; color: var(--muted, #5c6f6d); }
    .frappe input { min-height: 38px; padding: .35rem .6rem; border: 1px solid var(--control-line, #829b98); border-radius: 10px; font: 600 .95rem inherit; color: var(--ink, #152b2c); }
    .frappe input[aria-invalid="true"] { border-color: #b42335; }
    .frappe small { font-weight: 500; }
    .frappe .erreur { color: #b42335; }
    .saisie .vide { color: #7c8d8b; }
    .effacer { position: absolute; right: 2.4rem; top: 50%; transform: translateY(-50%); border: 0; background: none; cursor: pointer; color: #7c8d8b; display: grid; padding: .2rem; }
    .effacer mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .popover { position: fixed; z-index: 1200; width: 19.5rem; padding: .75rem;
      background: #fff; border: 1px solid var(--line, #d8e3e0); border-radius: 16px; box-shadow: 0 18px 48px #0f2b2a33; animation: apparait .12s ease-out; }
    .saisie:disabled, .date:disabled { opacity: .6; cursor: default; }
    @keyframes apparait { from { opacity: 0; margin-top: -4px; } to { opacity: 1; margin-top: 0; } }
    .entete { display: flex; align-items: center; gap: .3rem; margin-bottom: .5rem; }
    .selects { flex: 1; display: flex; gap: .3rem; justify-content: center; }
    .selects select { border: 1px solid var(--line, #d8e3e0); border-radius: 8px; padding: .3rem .35rem; font-weight: 600; font-size: .9rem; font-family: inherit; background: #fff; color: inherit; cursor: pointer; }
    .nav { display: grid; place-items: center; width: 2rem; height: 2rem; border: 0; border-radius: 8px; background: none; cursor: pointer; color: inherit; }
    .nav:hover { background: #eef4f3; }
    .grille { display: grid; grid-template-columns: repeat(7, 1fr); gap: .15rem; }
    .tete { text-align: center; font-size: .72rem; font-weight: 700; color: #7c8d8b; padding: .25rem 0; text-transform: uppercase; }
    .jour { aspect-ratio: 1; border: 0; border-radius: 10px; background: none; cursor: pointer; font-weight: 500; font-size: .9rem; font-family: inherit; color: var(--ink, #152b2c); }
    .jour.we { color: #8a4b4b; }
    .jour.hors { color: #b7c3c1; }
    .jour:hover:not(:disabled) { background: #eef4f3; }
    .jour.auj { box-shadow: inset 0 0 0 1.5px var(--accent, #09665c); font-weight: 700; }
    .jour.choisi { background: var(--accent, #09665c); color: #fff; font-weight: 700; }
    .jour:disabled { opacity: .3; cursor: default; text-decoration: line-through; }
    .jour:focus-visible { outline: 2px solid #f59e0b; outline-offset: 1px; }
    .pied { display: flex; gap: .4rem; align-items: center; border-top: 1px solid var(--line, #d8e3e0); margin-top: .5rem; padding-top: .5rem; }
    .espace { flex: 1; }
    .lien { border: 0; background: none; color: var(--accent, #09665c); font-weight: 600; font-size: .85rem; font-family: inherit; cursor: pointer; padding: .3rem .45rem; border-radius: 8px; }
    .lien:hover:not(:disabled) { background: var(--accent-soft, #e2f4ef); }
    .lien:disabled { opacity: .4; cursor: default; }
    /* Téléphone : la barre passe à la ligne au lieu de déborder. */
    @media (max-width: 600px) { .cal:not(.champ) { display: flex; flex-wrap: wrap; } .cal:not(.champ) .date { min-width: 0; flex: 1 1 9rem; } }
    @media print { .fleche, .retour, .popover, .pastille { display: none !important; } .date mat-icon { display: none; } }
  `],
})
export class CalendrierComponent implements ControlValueAccessor {
  private readonly hote = inject(ElementRef<HTMLElement>);
  /** Date choisie, AAAA-MM-JJ (chaîne vide : aucune). */
  readonly jour = model<string>('');
  readonly mode = input<'navigation' | 'champ'>('navigation');
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  readonly libelle = input<string>('');
  readonly placeholder = input<string>('');
  readonly boutonAujourdhui = input(true);
  readonly effacable = input(false);

  readonly ouvert = signal(false);
  readonly erreurFrappe = signal('');
  readonly desactive = signal(false);
  readonly position = signal({top: 0, left: 0});
  private auChangement: (v: string) => void = () => {};
  private auToucher: () => void = () => {};
  readonly vueMois = signal(new Date().getMonth());
  readonly vueAnnee = signal(new Date().getFullYear());
  readonly focus = signal('');
  readonly mois = MOIS;
  readonly joursCourts = JOURS_COURTS;
  readonly aujourdhui = isoAujourdhui();
  readonly ajouter = ajouterJours;

  readonly estAujourdhui = computed(() => this.jour() === this.aujourdhui);
  readonly texte = computed(() => {
    const d = lire(this.jour());
    if (!d) return '—';
    const annee = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
    return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()].toLowerCase()}${annee}`;
  });
  readonly texteCourt = computed(() => {
    const d = lire(this.jour());
    return d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : '';
  });
  readonly annees = computed(() => {
    const min = lire(this.min())?.getFullYear() ?? new Date().getFullYear() - 110;
    const max = lire(this.max())?.getFullYear() ?? new Date().getFullYear() + 5;
    const liste: number[] = [];
    for (let a = max; a >= min; a--) liste.push(a);
    if (!liste.includes(this.vueAnnee())) liste.push(this.vueAnnee());
    return liste;
  });
  readonly cases = computed<Case[]>(() => {
    const a = this.vueAnnee(), m = this.vueMois();
    const premier = new Date(a, m, 1, 12);
    const decalage = (premier.getDay() + 6) % 7; // lundi en premier
    const debut = new Date(a, m, 1 - decalage, 12);
    const choisi = this.jour();
    return Array.from({length: 42}, (_, i) => {
      const d = new Date(debut);
      d.setDate(debut.getDate() + i);
      const iso = versIso(d.getFullYear(), d.getMonth(), d.getDate());
      return {iso, numero: d.getDate(), dansMois: d.getMonth() === m, aujourdhui: iso === this.aujourdhui, choisi: iso === choisi,
        horsLimite: !this.dansLimites(iso), weekend: d.getDay() === 0 || d.getDay() === 6};
    });
  });

  dansLimites(iso: string): boolean {
    const min = this.min(), max = this.max();
    return (!min || iso >= min.slice(0, 10)) && (!max || iso <= max.slice(0, 10));
  }
  peutDecaler(n: number): boolean { return this.dansLimites(ajouterJours(this.jour() || this.aujourdhui, n)); }
  decaler(n: number): void {
    if (this.peutDecaler(n)) this.poser(ajouterJours(this.jour() || this.aujourdhui, n)); }

  basculer(): void {
    if (this.ouvert()) { this.ouvert.set(false); return; }
    const d = lire(this.jour()) ?? lire(this.aujourdhui)!;
    this.vueMois.set(d.getMonth());
    this.vueAnnee.set(d.getFullYear());
    this.focus.set(this.jour() || this.aujourdhui);
    this.placer();
    this.erreurFrappe.set('');
    this.ouvert.set(true);
    setTimeout(() => this.mode() === 'champ' ? (this.hote.nativeElement.querySelector('.frappe input') as HTMLInputElement | null)?.select() : this.focaliser());
  }

  /** Saisie au clavier : la date est retenue dès qu'elle est complète (8 chiffres). */
  taper(texte: string): void {
    this.erreurFrappe.set('');
    if (texte.replace(/\D/g, '').length === 8) this.valider(texte);
  }

  valider(texte: string): void {
    const c = texte.replace(/\D/g, '');
    if (c.length !== 8) { this.erreurFrappe.set('Tapez le jour, le mois et l’année : jj/mm/aaaa.'); return; }
    const j = +c.slice(0, 2), m = +c.slice(2, 4) - 1, a = +c.slice(4);
    const d = new Date(a, m, j, 12);
    if (d.getFullYear() !== a || d.getMonth() !== m || d.getDate() !== j) { this.erreurFrappe.set('Cette date n’existe pas.'); return; }
    const iso = versIso(a, m, j);
    if (!this.dansLimites(iso)) { this.erreurFrappe.set('Date hors des limites permises.'); return; }
    this.choisir(iso);
  }

  changerMois(n: number): void {
    const d = new Date(this.vueAnnee(), this.vueMois() + n, 1);
    this.vueMois.set(d.getMonth());
    this.vueAnnee.set(d.getFullYear());
  }

  choisir(iso: string): void {
    if (!this.dansLimites(iso)) return;
    this.poser(iso);
    this.ouvert.set(false);
  }

  intitule(iso: string): string {
    const d = lire(iso)!;
    return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()].toLowerCase()} ${d.getFullYear()}`;
  }

  clavier(e: KeyboardEvent): void {
    const pas: Record<string, number> = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, PageUp: -30, PageDown: 30};
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.ouvert.set(false); return; }
    if (!(e.key in pas) || !(e.target as HTMLElement).classList.contains('jour')) return;
    e.preventDefault();
    const suivant = ajouterJours(this.focus() || this.aujourdhui, pas[e.key]);
    const d = lire(suivant)!;
    this.vueMois.set(d.getMonth());
    this.vueAnnee.set(d.getFullYear());
    this.focus.set(suivant);
    setTimeout(() => this.focaliser());
  }

  private focaliser(): void {
    (this.hote.nativeElement.querySelector(`.jour[data-iso="${this.focus()}"]`) as HTMLElement | null)?.focus();
  }

  /** Valeur choisie par la personne : prévient [(jour)] et le formulaire. */
  poser(iso: string): void {
    this.jour.set(iso);
    this.auChangement(iso);
    this.auToucher();
  }

  writeValue(v: unknown): void { this.jour.set(typeof v === 'string' ? v.slice(0, 10) : ''); }
  registerOnChange(fn: (v: string) => void): void { this.auChangement = fn; }
  registerOnTouched(fn: () => void): void { this.auToucher = fn; }
  setDisabledState(d: boolean): void { this.desactive.set(d); }

  /** Le calendrier flotte au-dessus de tout (fenêtres, listes défilantes) : placé sous le bouton, ou au-dessus s'il manque de place. */
  private placer(): void {
    const ancre = this.hote.nativeElement.querySelector('.date, .saisie') as HTMLElement | null;
    if (!ancre) return;
    const r = ancre.getBoundingClientRect();
    const largeur = 312, hauteur = 380;
    let left = this.mode() === 'champ' ? r.left : r.left + r.width / 2 - largeur / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - largeur - 8));
    const top = r.bottom + 6 + hauteur > window.innerHeight && r.top - hauteur - 6 > 0 ? r.top - hauteur - 6 : r.bottom + 6;
    this.position.set({top, left});
  }

  @HostListener('window:resize')
  replacer(): void { if (this.ouvert()) this.placer(); }

  constructor() {
    // Défilement de n'importe quelle zone (page, fenêtre modale) : le calendrier suit son bouton.
    const suivre = () => { if (this.ouvert()) this.placer(); };
    window.addEventListener('scroll', suivre, true);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('scroll', suivre, true));
  }

  @HostListener('document:mousedown', ['$event'])
  dehors(e: MouseEvent): void {
    if (this.ouvert() && !this.hote.nativeElement.contains(e.target as Node)) this.ouvert.set(false);
  }
}
