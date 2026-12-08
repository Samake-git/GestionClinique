import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export interface PointConstante {
  date: string;
  valeur: number;
  /** Borne basse d'une plage (diastolique pour la tension) : la mesure est alors dessinée en barre verticale. */
  bas?: number;
}

interface PointTrace extends PointConstante {
  x: number;
  y: number;
  yBas?: number;
  horsNorme: boolean;
}

const L = 320, H = 132, G = 34, D = 10, HAUT = 12, BAS = 22;

/**
 * Petite courbe d'une constante (une seule série, donc pas de légende : le titre la nomme).
 * Bande de normalité en fond, dernière valeur en grand avec son statut, info-bulle au survol,
 * points hors norme signalés par couleur ET par un anneau, tableau accessible en alternative.
 */
@Component({
  selector: 'app-courbe-constante',
  standalone: true,
  imports: [DatePipe, DecimalPipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="carte" [class.vide]="!points().length">
      <header>
        <span class="icone"><mat-icon aria-hidden="true">{{ icone() }}</mat-icon></span>
        <div class="titre">
          <h3>{{ titre() }}</h3>
          @if (norme(); as n) { <small>Norme {{ n[0] }}–{{ n[1] }} {{ unite() }}</small> }
        </div>
        @if (derniere(); as d) {
          <div class="valeur">
            <strong>{{ libelle(d) }}</strong><span>{{ unite() }}</span>
            @if (norme()) {
              <em class="statut" [attr.data-statut]="statut(d)">
                <mat-icon aria-hidden="true">{{ statut(d) === 'normal' ? 'check_circle' : statut(d) === 'haut' ? 'arrow_upward' : 'arrow_downward' }}</mat-icon>
                {{ statut(d) === 'normal' ? 'Dans la norme' : statut(d) === 'haut' ? 'Élevée' : 'Basse' }}
              </em>
            }
          </div>
        }
      </header>

      @if (points().length) {
        <div class="trace" (mouseleave)="survol.set(null)">
          <svg [attr.viewBox]="'0 0 ' + largeur + ' ' + hauteur" role="img" [attr.aria-label]="resume()">
            @if (bande(); as b) {
              <rect class="bande" [attr.x]="gauche" [attr.y]="b.y" [attr.width]="largeur - gauche - droite" [attr.height]="b.h" rx="4" />
            }
            @for (g of graduations(); track g.v) {
              <line class="grille" [attr.x1]="gauche" [attr.x2]="largeur - droite" [attr.y1]="g.y" [attr.y2]="g.y" />
              <text class="axe" [attr.x]="gauche - 6" [attr.y]="g.y + 3.5" text-anchor="end">{{ g.v | number:'1.0-1':'fr' }}</text>
            }
            @if (plage()) {
              @for (p of trace(); track p.date) {
                <line class="plage" [class.alerte]="p.horsNorme" [attr.x1]="p.x" [attr.x2]="p.x" [attr.y1]="p.y" [attr.y2]="p.yBas" />
              }
            } @else if (trace().length > 1) {
              <path class="aire" [attr.d]="aire()" />
              <path class="ligne" [attr.d]="chemin()" />
            }
            @for (p of trace(); track p.date; let i = $index) {
              <circle class="point" [class.alerte]="p.horsNorme" [class.actif]="survol() === i"
                [attr.cx]="p.x" [attr.cy]="p.y" [attr.r]="survol() === i ? 5.5 : 4" />
              @if (plage()) {
                <circle class="point" [class.alerte]="p.horsNorme" [attr.cx]="p.x" [attr.cy]="p.yBas" r="4" />
              }
            }
            @if (survol() !== null) {
              <line class="repere" [attr.x1]="trace()[survol()!].x" [attr.x2]="trace()[survol()!].x" [attr.y1]="haut" [attr.y2]="hauteur - bas" />
            }
            <text class="axe" [attr.x]="gauche" [attr.y]="hauteur - 6">{{ trace()[0].date | date:'dd/MM/yy' }}</text>
            @if (trace().length > 1) {
              <text class="axe" [attr.x]="largeur - droite" [attr.y]="hauteur - 6" text-anchor="end">{{ trace()[trace().length - 1].date | date:'dd/MM/yy' }}</text>
            }
            @for (p of trace(); track p.date; let i = $index) {
              <rect class="cible" [attr.x]="cible(i).x" y="0" [attr.width]="cible(i).l" [attr.height]="hauteur"
                (mouseenter)="survol.set(i)" (focus)="survol.set(i)" (blur)="survol.set(null)" tabindex="0"
                [attr.aria-label]="(p.date | date:'dd/MM/yyyy HH:mm') + ' : ' + libelle(p) + ' ' + unite()" />
            }
          </svg>
          @if (survol() !== null) {
            <div class="bulle" [style.left.%]="trace()[survol()!].x / largeur * 100" [style.top.%]="trace()[survol()!].y / hauteur * 100">
              <strong>{{ libelle(trace()[survol()!]) }} {{ unite() }}</strong>
              <span>{{ trace()[survol()!].date | date:'dd MMM yyyy · HH:mm' }}</span>
            </div>
          }
        </div>
        <footer>
          <span>{{ points().length }} mesure{{ points().length > 1 ? 's' : '' }}</span>
          @if (evolution(); as e) {
            <span class="evolution" [attr.data-sens]="e.sens">
              <mat-icon aria-hidden="true">{{ e.sens === 'hausse' ? 'trending_up' : e.sens === 'baisse' ? 'trending_down' : 'trending_flat' }}</mat-icon>
              {{ e.texte }}
            </span>
          }
        </footer>
      } @else {
        <p class="aucune">Aucune mesure enregistrée au triage.</p>
      }
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .carte { position: relative; display: grid; gap: .55rem; height: 100%; padding: 1rem 1.05rem .8rem; border: 1px solid var(--line);
      border-radius: 18px; background: linear-gradient(180deg, #fff, #fbfdfc); box-shadow: var(--panel-shadow); }
    header { display: flex; align-items: flex-start; gap: .65rem; }
    .icone { display: grid; place-items: center; flex: none; width: 2.2rem; height: 2.2rem; border-radius: 11px;
      background: var(--accent-soft); color: var(--accent); }
    .icone mat-icon { font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .titre { flex: 1; min-width: 0; }
    h3 { margin: 0; font-size: .95rem; font-weight: 700; color: var(--ink); }
    .titre small { color: var(--muted); font-size: .76rem; }
    .valeur { display: grid; justify-items: end; text-align: right; }
    .valeur strong { font-size: 1.55rem; line-height: 1; letter-spacing: -.03em; color: var(--ink); }
    .valeur > span { color: var(--muted); font-size: .75rem; margin-top: .1rem; }
    .statut { display: inline-flex; align-items: center; gap: .2rem; margin-top: .3rem; padding: .12rem .45rem; border-radius: 99px;
      font-style: normal; font-size: .72rem; font-weight: 700; background: #e2f4ef; color: #0d4c44; }
    .statut mat-icon { font-size: .85rem; width: .85rem; height: .85rem; }
    .statut[data-statut=haut], .statut[data-statut=bas] { background: #fde9ec; color: #8f1d2c; }
    .trace { position: relative; }
    svg { display: block; width: 100%; height: auto; overflow: visible; }
    .bande { fill: #e2f4ef; opacity: .75; }
    .grille { stroke: #e6eeec; stroke-width: 1; }
    .axe { fill: #6b7f7d; font-size: 9.5px; font-family: var(--title-font); }
    .ligne { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .aire { fill: #09665c12; }
    .plage { stroke: var(--accent); stroke-width: 6; stroke-linecap: round; opacity: .35; }
    .plage.alerte { stroke: #b42335; }
    .point { fill: var(--accent); stroke: #fff; stroke-width: 2; transition: r .12s; }
    .point.alerte { fill: #b42335; stroke: #fde9ec; stroke-width: 3; }
    .repere { stroke: #9fb3b0; stroke-width: 1; stroke-dasharray: 3 3; }
    .cible { fill: transparent; cursor: crosshair; outline: none; }
    .bulle { position: absolute; transform: translate(-50%, calc(-100% - 12px)); pointer-events: none; display: grid; gap: .05rem;
      padding: .4rem .6rem; border-radius: 9px; background: var(--nav, #102e2d); color: #fff; font-size: .78rem; white-space: nowrap;
      box-shadow: 0 8px 20px #0b2b2930; z-index: 2; }
    .bulle span { color: #b9d3cf; font-size: .7rem; }
    footer { display: flex; justify-content: space-between; align-items: center; gap: .5rem; color: var(--muted); font-size: .76rem; }
    .evolution { display: inline-flex; align-items: center; gap: .2rem; font-weight: 600; }
    .evolution mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .aucune { margin: .6rem 0 .3rem; color: var(--muted); font-size: .85rem; }
    .vide { background: var(--surface-muted); box-shadow: none; }
  `],
})
export class CourbeConstanteComponent {
  readonly titre = input.required<string>();
  readonly unite = input('');
  readonly icone = input('monitor_heart');
  /** Mesures, de la plus récente à la plus ancienne (ordre de l'API). */
  readonly mesures = input<PointConstante[]>([]);
  readonly norme = input<[number, number] | null>(null);
  readonly decimales = input(0);

  readonly largeur = L;
  readonly hauteur = H;
  readonly gauche = G;
  readonly droite = D;
  readonly haut = HAUT;
  readonly bas = BAS;
  readonly survol = signal<number | null>(null);

  readonly points = computed(() => [...this.mesures()].reverse());
  readonly derniere = computed(() => this.mesures()[0] ?? null);
  readonly plage = computed(() => this.points().some(p => p.bas !== undefined));

  private readonly domaine = computed<[number, number]>(() => {
    const valeurs = this.points().flatMap(p => p.bas !== undefined ? [p.valeur, p.bas] : [p.valeur]);
    const norme = this.norme();
    let min = Math.min(...valeurs, ...(norme ?? []));
    let max = Math.max(...valeurs, ...(norme ?? []));
    if (min === max) { min -= 1; max += 1; }
    const marge = (max - min) * .12;
    return [min - marge, max + marge];
  });

  private y(v: number): number {
    const [min, max] = this.domaine();
    return HAUT + (1 - (v - min) / (max - min)) * (H - HAUT - BAS);
  }

  readonly trace = computed<PointTrace[]>(() => {
    const pts = this.points();
    const temps = pts.map(p => new Date(p.date).getTime());
    const debut = Math.min(...temps), fin = Math.max(...temps);
    const norme = this.norme();
    return pts.map((p, i) => ({
      ...p,
      x: pts.length === 1 || fin === debut ? (G + L - D) / 2
        : G + 8 + (temps[i] - debut) / (fin - debut) * (L - G - D - 16),
      y: this.y(p.valeur),
      yBas: p.bas !== undefined ? this.y(p.bas) : undefined,
      horsNorme: !!norme && (p.valeur > norme[1] || p.valeur < norme[0]),
    }));
  });

  readonly chemin = computed(() => this.trace().map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
  readonly aire = computed(() => {
    const t = this.trace();
    if (t.length < 2) return '';
    const base = H - BAS;
    return `${this.chemin()} L${t[t.length - 1].x.toFixed(1)},${base} L${t[0].x.toFixed(1)},${base} Z`;
  });

  readonly bande = computed(() => {
    const n = this.norme();
    if (!n) return null;
    const y1 = this.y(n[1]), y2 = this.y(n[0]);
    return {y: y1, h: Math.max(0, y2 - y1)};
  });

  readonly graduations = computed(() => {
    const [min, max] = this.domaine();
    const pas = this.pas((max - min) / 3);
    const valeurs: {v: number; y: number}[] = [];
    for (let v = Math.ceil(min / pas) * pas; v <= max; v += pas) valeurs.push({v: Math.round(v * 100) / 100, y: this.y(v)});
    return valeurs;
  });

  readonly evolution = computed(() => {
    const m = this.mesures();
    if (m.length < 2) return null;
    const ecart = m[0].valeur - m[1].valeur;
    const seuil = Math.abs(m[1].valeur) * .02;
    const texte = (ecart > 0 ? '+' : '') + ecart.toFixed(this.decimales()).replace('.', ',') + ' ' + this.unite() + ' depuis la précédente';
    return {sens: Math.abs(ecart) <= seuil ? 'stable' : ecart > 0 ? 'hausse' : 'baisse', texte: Math.abs(ecart) <= seuil ? 'Stable' : texte};
  });

  readonly resume = computed(() => {
    const d = this.derniere();
    return `${this.titre()} : ${this.points().length} mesures` + (d ? `, dernière ${this.libelle(d)} ${this.unite()}` : '');
  });

  cible(i: number) {
    const t = this.trace();
    const gauche = i === 0 ? 0 : (t[i - 1].x + t[i].x) / 2;
    const droite = i === t.length - 1 ? L : (t[i].x + t[i + 1].x) / 2;
    return {x: gauche, l: Math.max(8, droite - gauche)};
  }

  libelle(p: PointConstante): string {
    const f = (v: number) => v.toFixed(this.decimales()).replace('.', ',');
    return p.bas !== undefined ? `${f(p.valeur)}/${f(p.bas)}` : f(p.valeur);
  }

  statut(p: PointConstante): 'normal' | 'haut' | 'bas' {
    const n = this.norme();
    if (!n) return 'normal';
    if (p.valeur > n[1]) return 'haut';
    if (p.valeur < n[0]) return 'bas';
    return 'normal';
  }

  private pas(brut: number): number {
    const puissance = Math.pow(10, Math.floor(Math.log10(brut)));
    const r = brut / puissance;
    return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * puissance;
  }
}
