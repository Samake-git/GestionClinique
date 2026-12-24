import { AuthService } from '../service/auth.service';
import { libelleSexe } from '../shared/identite';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Constante, FeuilleTemperature, LigneTraitement, libellesVoies, SoinsService } from '../service/soins.service';
import { coordonnees, PapierService } from '../shared/papier.service';

/** Un traitement sur une feuille : son nom à gauche, puis les jours où il est donné. */
interface Bande { actifs: boolean[]; ligne: LigneTraitement | null; }
interface Page { jours: string[]; bandes: Bande[]; trace: Trace; }
interface Point { x: number; y: number; bulle: string; }
interface Barre extends Point { hauteur: number; }
/** Tout ce qui est dessiné sur une feuille, rangé par case matin / soir. */
interface Trace {
  temperature: Point[]; pouls: Point[]; respiration: Point[]; tension: Barre[];
  diurese: (Barre & {ml: number})[]; montee: Point | null;
}

/** Modèle homologué : 19 jours par feuille, chaque jour en matin (M) et soir (S). */
const JOURS_PAR_PAGE = 19;
const LIGNES_TRAITEMENT = 5;    // lignes de traitement minimales (les vides restent à remplir à la main)
const COL = 16;                 // largeur d'une demi-journée dans le graphique
const ETIQ = 19;                // largeur d'une des 5 colonnes d'échelle (Diurèse, T.A., R, Pls, T°)
const SOUS = 10;                // hauteur d'un cinquième de degré
const ENTETE = 14;              // bandeau des titres d'échelle au-dessus du graphique
const JOUR = 86_400_000;

/**
 * Feuille de température du séjour sur le modèle homologué : même en-tête, 19 jours en matin / soir, lignes de traitement,
 * puis un graphique unique à cinq échelles (T° 35–41, pouls 40–160, respiration 5–35, T.A. 0–30 cmHg, diurèse 0–3000 mL)
 * où 1 °C = 20 pulsations = 5 respirations = 5 cmHg = 500 mL. Tout est tracé depuis les relevés infirmiers : rien à recopier.
 * Tracé en usage au Mali : T° en bleu, pouls en rouge, respiration en vert, un point au milieu de chaque case M ou S ;
 * T.A. en barre rouge hachurée ; diurèse en colonne jaune sur toute la journée ; valeurs normales entourées à gauche.
 */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  templateUrl: './feuille-temperature.component.html',
  styleUrl: './feuille-temperature.component.css',
})
export class FeuilleTemperatureComponent implements OnInit, OnDestroy {
  readonly libelleSexe = libelleSexe;
  readonly auth = inject(AuthService);
  private readonly service = inject(SoinsService);
  readonly papier = inject(PapierService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  readonly col = COL;
  readonly voies = libellesVoies;
  readonly demiJournees = Array.from({length: JOURS_PAR_PAGE * 2}, (_, i) => i);
  readonly degres = [41, 40, 39, 38, 37, 36, 35];
  readonly cinquiemes = Array.from({length: 31}, (_, i) => 35 + i * 0.2);
  /** Colonnes d'échelle de gauche, valeur lue à chaque degré (de 35 à 41). */
  readonly normale = 37;   // ligne des valeurs normales : 37 °C, pouls 80, respiration 15, T.A. 10, diurèse 1000 mL
  readonly echelles = [
    {nom: 'Diur.', repere: 'diurese', valeur: (t: number) => (t - 35) * 500},
    {nom: 'T.A.', repere: 'ta', valeur: (t: number) => (t - 35) * 5},
    {nom: 'R', repere: 'resp', valeur: (t: number) => 5 + (t - 35) * 5},
    {nom: 'Pls.', repere: 'pouls', valeur: (t: number) => 40 + (t - 35) * 20},
    {nom: 'T°', repere: 'temperature', valeur: (t: number) => t},
  ];

  feuille?: FeuilleTemperature;
  pages: Page[] = [];
  erreur = '';

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A4 landscape; margin: 7mm; }';
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.feuilleTemperature(id).subscribe({
      next: f => { this.feuille = f; this.pages = this.decouper(f); },
      error: e => this.erreur = e.status === 404 ? 'Ce séjour n’existe pas.' : 'Impossible de charger la feuille de température.',
    });
    void this.papier.charger();
  }

  ngOnDestroy(): void { this.stylePage?.remove(); }

  imprimer(): void { window.print(); }

  // ---------------------------------------------------------------- découpage en feuilles de 19 jours

  private decouper(f: FeuilleTemperature): Page[] {
    const premier = Date.parse(f.entreeLe.slice(0, 10) + 'T00:00:00Z');
    const fin = Math.max(f.sortieLe ? Date.parse(f.sortieLe) : Date.now(), ...f.constantes.map(c => Date.parse(c.priseLe)));
    const nombre = Math.max(1, Math.floor((fin - premier) / JOUR) + 1);
    const pages: Page[] = [];
    for (let debut = 0; debut < nombre; debut += JOURS_PAR_PAGE) {
      // Une feuille partielle garde ses 19 colonnes : les jours suivants restent vides, comme sur le papier.
      const jours = Array.from({length: JOURS_PAR_PAGE}, (_, i) =>
        debut + i < nombre ? new Date(premier + (debut + i) * JOUR).toISOString().slice(0, 10) : '');
      const bandes = f.lignes.map(l => this.bande(l, jours)).filter((b): b is Bande => !!b);
      while (bandes.length < LIGNES_TRAITEMENT) bandes.push({actifs: jours.map(() => false), ligne: null});
      pages.push({jours, bandes, trace: this.tracer(f, jours, debut === 0)});
    }
    return pages;
  }

  /** Un traitement est actif ce jour-là entre son début et sa fin (ou son arrêt). */
  private actif(l: LigneTraitement, jour: string): boolean {
    if (!jour) return false;
    const fin = l.arreteLe ? l.arreteLe.slice(0, 10) : l.fin;
    return l.debut <= jour && (!fin || jour <= fin);
  }

  private bande(l: LigneTraitement, jours: string[]): Bande | null {
    const actifs = jours.map(j => this.actif(l, j));
    return actifs.some(Boolean) ? {actifs, ligne: l} : null;
  }

  horaires(l: LigneTraitement): string { return l.siBesoin ? 'SB' : l.horaires.map(h => h.replace(':00', 'h')).join(' '); }

  detail(l: LigneTraitement): string {
    return [l.dose, l.voie ? this.voies[l.voie] : null, l.siBesoin ? 'si besoin' : l.horaires.join(' – '), l.arreteLe ? 'arrêté' : null]
      .filter(Boolean).join(' · ');
  }

  // ---------------------------------------------------------------- graphique

  readonly gauche = ETIQ * 5;
  readonly largeur = JOURS_PAR_PAGE * 2 * COL;
  readonly hauteur = ENTETE + 30 * SOUS + 4;
  readonly etiq = ETIQ;
  readonly entete = ENTETE;
  /** Part de la colonne des échelles dans la largeur, pour aligner le tableau au-dessus sur le graphique. */
  readonly partEtiquettes = this.gauche / (this.gauche + this.largeur) * 100;
  readonly partDemi = (100 - this.partEtiquettes) / (JOURS_PAR_PAGE * 2);

  /** Toutes les échelles se ramènent à des degrés : 35 °C en bas, 41 °C en haut. */
  y(t: number): number { return ENTETE + (41 - Math.min(41, Math.max(35, t))) * 5 * SOUS; }
  yPouls(p: number): number { return this.y(35 + (p - 40) / 20); }
  yResp(r: number): number { return this.y(35 + (r - 5) / 5); }
  yTa(mmHg: number): number { return this.y(35 + mmHg / 50); }
  yDiurese(ml: number): number { return this.y(35 + ml / 500); }

  /** Case M (avant midi) ou S du relevé dans la feuille (heure de Bamako = UTC) ; -1 s'il est d'une autre feuille. */
  private case(c: Constante, jours: string[]): number {
    const jour = jours.indexOf(c.priseLe.slice(0, 10));
    return jour < 0 ? -1 : jour * 2 + (Number(c.priseLe.slice(11, 13)) >= 12 ? 1 : 0);
  }

  /** Le dernier relevé de chaque case qui porte cette mesure : un relevé sans température n'efface pas celle d'avant. */
  private parCase(f: FeuilleTemperature, jours: string[], mesure: (c: Constante) => boolean): [number, Constante][] {
    const cases = new Map<number, Constante>();
    for (const c of f.constantes) {
      const i = this.case(c, jours), dejaLa = cases.get(i);
      if (i >= 0 && mesure(c) && (!dejaLa || dejaLa.priseLe <= c.priseLe)) cases.set(i, c);
    }
    return [...cases].sort((a, b) => a[0] - b[0]);
  }

  private tracer(f: FeuilleTemperature, jours: string[], premiere: boolean): Trace {
    const milieu = (i: number) => (i + .5) * COL;
    const courbe = (valeur: (c: Constante) => number | null, y: (v: number) => number): Point[] =>
      this.parCase(f, jours, c => valeur(c) != null).map(([i, c]) => ({x: milieu(i), y: y(valeur(c)!), bulle: this.bulle(c)}));
    const temperature = courbe(c => c.temperature, v => this.y(v));
    const diurese = jours.flatMap((jour, i) => {
      const notees = jour ? f.constantes.filter(c => c.priseLe.slice(0, 10) === jour && c.diurese != null) : [];
      if (!notees.length) return [];
      const ml = notees.reduce((total, c) => total + c.diurese!, 0), y = this.yDiurese(ml);
      return [{x: i * 2 * COL, y, hauteur: this.y(35) - y, ml, bulle: `Diurèse du jour : ${ml} mL`}];
    });
    return {
      temperature, diurese,
      pouls: courbe(c => c.pouls, v => this.yPouls(v)),
      respiration: courbe(c => c.frequenceRespiratoire, v => this.yResp(v)),
      tension: this.parCase(f, jours, c => c.tensionSystolique != null && c.tensionDiastolique != null).map(([i, c]) => {
        const y = this.yTa(c.tensionSystolique!);
        return {x: milieu(i), y, hauteur: this.yTa(c.tensionDiastolique!) - y, bulle: this.bulle(c)};
      }),
      // La courbe de température part de la ligne 37 au début du séjour, comme sur le papier.
      montee: premiere ? temperature[0] ?? null : null,
    };
  }

  ligne(points: Point[]): string { return points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '); }

  get coordonnees(): string { return coordonnees(this.papier.structure()).join(' · '); }

  /** Toutes les constantes du relevé, affichées au survol d'un point. */
  bulle(c: Constante): string {
    const quand = `${c.priseLe.slice(8, 10)}/${c.priseLe.slice(5, 7)} ${c.priseLe.slice(11, 16)}`;
    return [quand, c.temperature != null ? `T° ${c.temperature}` : null, c.pouls != null ? `Pouls ${c.pouls}` : null,
      c.frequenceRespiratoire != null ? `R ${c.frequenceRespiratoire}` : null,
      c.tensionSystolique != null ? `TA ${c.tensionSystolique}/${c.tensionDiastolique}` : null,
      c.diurese != null ? `Diurèse ${c.diurese} mL` : null, c.saturation != null ? `SpO₂ ${c.saturation} %` : null,
      c.glycemie != null ? `Glycémie ${c.glycemie} g/L` : null, c.douleur != null ? `Douleur ${c.douleur}/10` : null].filter(Boolean).join(' · ');
  }
}
