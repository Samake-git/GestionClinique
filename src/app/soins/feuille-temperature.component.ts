import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Constante, FeuilleTemperature, LigneTraitement, libellesVoies, SoinsService } from '../service/soins.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';

/** Une demi-journée de la feuille : matin (0 h – 12 h) ou soir (12 h – 24 h). */
interface Colonne { jour: string; soir: boolean; mesures: Constante[]; }
interface Page { jours: {date: string; numero: number}[]; colonnes: Colonne[]; }

const JOURS_PAR_PAGE = 7;
const COL = 40;                 // largeur d'une demi-journée dans le graphique
const HAUT = 150;               // hauteur du graphique température / pouls
const HAUT_TA = 50;             // hauteur du graphique de la tension
const JOUR = 86_400_000;

/**
 * Feuille de température du séjour, remplie automatiquement à partir des constantes relevées par les infirmiers :
 * courbes de la température (bleu, 35–41 °C) et du pouls (rouge, 40–160/min) sur la même échelle que la feuille papier
 * (1 °C = 20 battements), tension en barres, puis les autres constantes et les traitements jour par jour.
 * Aucune recopie à la main : la feuille reflète exactement ce qui a été saisi.
 */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  templateUrl: './feuille-temperature.component.html',
  styleUrl: './feuille-temperature.component.css',
})
export class FeuilleTemperatureComponent implements OnInit, OnDestroy {
  private readonly service = inject(SoinsService);
  private readonly structures = inject(StructureService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  readonly col = COL;
  readonly haut = HAUT;
  readonly hautTa = HAUT_TA;
  readonly voies = libellesVoies;
  readonly imprimeLe = new Date();

  feuille?: FeuilleTemperature;
  structure?: StructureOfficielle;
  pages: Page[] = [];
  erreur = '';

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A4 landscape; margin: 8mm; }';
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.feuilleTemperature(id).subscribe({
      next: f => { this.feuille = f; this.pages = this.decouper(f); },
      error: e => this.erreur = e.status === 404 ? 'Ce séjour n’existe pas.' : 'Impossible de charger la feuille de température.',
    });
    this.structures.lire().subscribe({next: s => this.structure = s});
  }

  ngOnDestroy(): void { this.stylePage?.remove(); }

  imprimer(): void { window.print(); }

  /** Jours du séjour (de l'entrée à la sortie ou à aujourd'hui), par pages de 7 jours, chaque jour en matin / soir. */
  private decouper(f: FeuilleTemperature): Page[] {
    const premier = Date.parse(f.entreeLe.slice(0, 10) + 'T00:00:00Z');
    const fin = Math.max(f.sortieLe ? Date.parse(f.sortieLe) : Date.now(), ...f.constantes.map(c => Date.parse(c.priseLe)));
    const nombre = Math.max(1, Math.floor((fin - premier) / JOUR) + 1);
    const pages: Page[] = [];
    for (let debut = 0; debut < nombre; debut += JOURS_PAR_PAGE) {
      const jours = Array.from({length: Math.min(JOURS_PAR_PAGE, nombre - debut)}, (_, i) =>
        ({date: new Date(premier + (debut + i) * JOUR).toISOString().slice(0, 10), numero: debut + i + 1}));
      // Une page partielle garde 7 colonnes de jours pour que la grille ait toujours la même taille.
      while (jours.length < JOURS_PAR_PAGE) jours.push({date: '', numero: 0});
      const colonnes = jours.flatMap(j => [false, true].map(soir => ({jour: j.date, soir,
        mesures: j.date ? f.constantes.filter(c => c.priseLe.slice(0, 10) === j.date && (Number(c.priseLe.slice(11, 13)) >= 12) === soir) : []})));
      pages.push({jours, colonnes});
    }
    return pages;
  }

  get largeur(): number { return JOURS_PAR_PAGE * 2 * COL; }
  /** Colonne des libellés : 16 % de la largeur, comme dans le tableau sous le graphique (84 % pour les 14 demi-journées). */
  get etiquette(): number { return this.largeur * 16 / 84; }
  get demiJournees(): number[] { return Array.from({length: JOURS_PAR_PAGE * 2}, (_, i) => i); }

  /** Position horizontale exacte d'un relevé dans la page (heure de Bamako = UTC). */
  x(p: Page, c: Constante): number {
    const debut = Date.parse(p.jours[0].date + 'T00:00:00Z');
    return (Date.parse(c.priseLe) - debut) / JOUR * 2 * COL;
  }

  /** Échelle commune de la feuille papier : 35 °C ↔ 40/min en bas, 41 °C ↔ 160/min en haut. */
  yTemperature(t: number): number { return HAUT - 8 - (Math.min(41, Math.max(35, t)) - 35) / 6 * (HAUT - 26); }
  yPouls(p: number): number { return this.yTemperature(35 + (Math.min(160, Math.max(40, p)) - 40) / 20); }
  yTa(v: number): number { return HAUT_TA - 6 - (Math.min(220, Math.max(40, v)) - 40) / 180 * (HAUT_TA - 12); }

  readonly graduations = [35, 36, 37, 38, 39, 40, 41];
  readonly dixiemes = Array.from({length: 31}, (_, i) => 35 + i * 0.2);

  mesuresDe(p: Page): Constante[] { return p.colonnes.flatMap(c => c.mesures); }

  trace(p: Page, valeur: (c: Constante) => number | null, y: (v: number) => number): string {
    return this.mesuresDe(p).filter(c => valeur(c) != null).map(c => `${this.x(p, c).toFixed(1)},${y(valeur(c)!).toFixed(1)}`).join(' ');
  }

  readonly temperature = (c: Constante) => c.temperature;
  readonly pouls = (c: Constante) => c.pouls;
  readonly yT = (v: number) => this.yTemperature(v);
  readonly yP = (v: number) => this.yPouls(v);

  fievre(t: number | null): boolean { return t != null && (t >= 38 || t < 36); }
  tachycardie(p: number | null): boolean { return p != null && (p > 100 || p < 60); }
  hypertension(c: Constante): boolean { return (c.tensionSystolique ?? 0) >= 140 || (c.tensionDiastolique ?? 0) >= 90 || (c.tensionSystolique ?? 999) < 90; }

  /**
   * Valeur d'une ligne pour une demi-journée, comme sur la feuille papier : le dernier relevé de la demi-journée,
   * avec le nombre d'autres relevés (tous visibles sur la courbe et dans la fiche de soins).
   */
  valeur(col: Colonne, lire: (c: Constante) => string | null): {texte: string; autres: number} | null {
    const v = col.mesures.map(lire).filter((x): x is string => !!x);
    return v.length ? {texte: v[v.length - 1], autres: v.length - 1} : null;
  }

  readonly lignes: {nom: string; lire: (c: Constante) => string | null; alerte?: (c: Constante) => boolean}[] = [
    {nom: 'Tension (mmHg)', lire: c => c.tensionSystolique != null ? `${c.tensionSystolique}/${c.tensionDiastolique}` : null, alerte: c => this.hypertension(c)},
    {nom: 'Fréq. respiratoire', lire: c => c.frequenceRespiratoire != null ? String(c.frequenceRespiratoire) : null,
      alerte: c => c.frequenceRespiratoire != null && (c.frequenceRespiratoire > 24 || c.frequenceRespiratoire < 10)},
    {nom: 'SpO₂ (%)', lire: c => c.saturation != null ? String(c.saturation) : null, alerte: c => c.saturation != null && c.saturation < 92},
    {nom: 'Glycémie (g/L)', lire: c => c.glycemie != null ? String(c.glycemie) : null,
      alerte: c => c.glycemie != null && (c.glycemie < 0.6 || c.glycemie > 2)},
    {nom: 'Diurèse (mL)', lire: c => c.diurese != null ? String(c.diurese) : null},
    {nom: 'Douleur (/10)', lire: c => c.douleur != null ? String(c.douleur) : null, alerte: c => (c.douleur ?? 0) >= 4},
  ];

  readonly lireTemperature = (c: Constante) => c.temperature != null ? String(c.temperature) : null;
  readonly lirePouls = (c: Constante) => c.pouls != null ? String(c.pouls) : null;
  readonly fievreDe = (c: Constante) => this.fievre(c.temperature);
  readonly tachyDe = (c: Constante) => this.tachycardie(c.pouls);

  alerteDe(col: Colonne, alerte?: (c: Constante) => boolean): boolean { return !!alerte && col.mesures.some(alerte); }

  /** Un traitement est actif ce jour-là entre son début et sa fin (ou son arrêt). */
  actif(l: LigneTraitement, jour: string): boolean {
    if (!jour) return false;
    const fin = l.arreteLe ? l.arreteLe.slice(0, 10) : l.fin;
    return l.debut <= jour && (!fin || jour <= fin);
  }

  lignesDe(p: Page): LigneTraitement[] {
    const jours = p.jours.filter(j => j.date).map(j => j.date);
    return (this.feuille?.lignes ?? []).filter(l => jours.some(j => this.actif(l, j)));
  }

  detail(l: LigneTraitement): string {
    return [l.dose, l.voie ? this.voies[l.voie] : null, l.siBesoin ? 'si besoin' : l.horaires.join(', ')].filter(Boolean).join(' · ');
  }
}
