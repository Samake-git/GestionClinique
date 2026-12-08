import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  Admission, DossierGrossesse, libelle, libellesIssues, libellesLiquide, libellesModes, libellesRisques, libellesSexes, MaterniteService,
  Referentiels, sa, SuiviTravail,
} from '../service/maternite.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { alerte, GROUPES, heureDepuis, ligneLimite } from './partographe';

/** Un graphique du partogramme : zone de tracé de LARGEUR × hauteur, axe vertical de min à max. */
interface Echelle { min: number; max: number; hauteur: number; }

const LARGEUR = 1000;
const GAUCHE = 46;
const HEURE = 3_600_000;

/**
 * Partogramme imprimable, généré à partir de l'admission et des contrôles saisis en salle de naissance : courbes du RCF,
 * de la dilatation (avec la limite du guide GGTA) et de la descente, contractions, pouls et tension, puis la grille complète
 * avec les cases en alerte, les décisions prises et l'issue de l'accouchement.
 */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  templateUrl: './partogramme.component.html',
  styleUrl: './partogramme.component.css',
})
export class PartogrammeComponent implements OnInit, OnDestroy {
  private readonly service = inject(MaterniteService);
  private readonly structures = inject(StructureService);
  readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;

  readonly sa = sa;
  readonly libelle = libelle;
  readonly groupes = GROUPES;
  readonly alerte = alerte;
  readonly l = {risques: libellesRisques, modes: libellesModes, sexes: libellesSexes, issues: libellesIssues, liquides: libellesLiquide};
  readonly imprimeLe = new Date();
  readonly largeur = LARGEUR;
  readonly gauche = GAUCHE;

  dossier?: DossierGrossesse;
  ref?: Referentiels;
  structure?: StructureOfficielle;
  erreur = '';

  readonly rcf: Echelle = {min: 80, max: 200, hauteur: 95};
  readonly col: Echelle = {min: 0, max: 10, hauteur: 150};
  readonly cu: Echelle = {min: 0, max: 5, hauteur: 60};
  readonly mere: Echelle = {min: 40, max: 180, hauteur: 95};

  get a(): Admission | null { return this.dossier?.admission ?? null; }
  get colonnes(): SuiviTravail[] { return this.dossier?.partographe ?? []; }

  /** Début de l'axe du temps : la première colonne, arrondie à l'heure. */
  get debut(): number {
    const t = Date.parse(this.colonnes[0]?.faiteLe ?? new Date().toISOString());
    return Math.floor(t / HEURE) * HEURE;
  }

  /** Nombre d'heures couvertes : jusqu'au dernier contrôle ou à l'accouchement, au moins 8 h, au plus 24 h. */
  get heures(): number {
    const fin = Math.max(...this.colonnes.map(c => Date.parse(c.faiteLe)),
      this.dossier?.accouchement ? Date.parse(this.dossier.accouchement.survenuLe) : 0);
    return Math.min(24, Math.max(8, Math.ceil((fin - this.debut) / HEURE) + 1));
  }

  get graduations(): {x: number; texte: string; heure: string}[] {
    return Array.from({length: this.heures + 1}, (_, i) => ({x: this.x(this.debut + i * HEURE), texte: `H${i}`,
      heure: new Date(this.debut + i * HEURE).toISOString().slice(11, 16)}));
  }

  x(t: number | string): number {
    const ms = typeof t === 'string' ? Date.parse(t) : t;
    return GAUCHE + (ms - this.debut) / (this.heures * HEURE) * (LARGEUR - GAUCHE - 10);
  }

  y(e: Echelle, v: number): number { return 8 + (e.max - Math.min(e.max, Math.max(e.min, v))) / (e.max - e.min) * (e.hauteur - 16); }

  lignesY(e: Echelle, pas: number): number[] {
    const l: number[] = [];
    for (let v = e.min; v <= e.max; v += pas) l.push(v);
    return l;
  }

  trace(e: Echelle, valeur: (s: SuiviTravail) => number | null): string {
    return this.colonnes.filter(s => valeur(s) != null).map(s => `${this.x(s.faiteLe).toFixed(1)},${this.y(e, valeur(s)!).toFixed(1)}`).join(' ');
  }

  points(valeur: (s: SuiviTravail) => number | null): SuiviTravail[] { return this.colonnes.filter(s => valeur(s) != null); }

  readonly rcfDe = (s: SuiviTravail) => s.rcfBase;
  readonly dilatationDe = (s: SuiviTravail) => s.dilatation;
  /** Descente en cinquièmes, tracée sur l'échelle de la dilatation : 5/5 en haut, 0/5 en bas. */
  readonly descenteDe = (s: SuiviTravail) => s.descente == null ? null : s.descente * 2;
  readonly poulsDe = (s: SuiviTravail) => s.pouls;
  readonly contractionsDe = (s: SuiviTravail) => s.contractions;

  /** Limite du guide, coupée au bord du graphique par un clipPath. */
  get limite(): string {
    return ligneLimite(this.colonnes).map(p => `${this.x(p.t).toFixed(1)},${this.y(this.col, p.cm).toFixed(1)}`).join(' ');
  }

  dilatationEnRetard(s: SuiviTravail): boolean { return alerte('dilatation', s, s.alertes); }

  /** Largeur d'une barre de contraction : un quart d'heure. */
  get barre(): number { return Math.max(6, (LARGEUR - GAUCHE - 10) / this.heures / 4 - 2); }

  intensite(s: SuiviTravail): string {
    const d = s.dureeContractions;
    return d == null ? 'cu-inconnue' : d < 20 ? 'cu-faible' : d <= 40 ? 'cu-moyenne' : 'cu-forte';
  }

  heure(s: SuiviTravail): string { return heureDepuis(s, this.colonnes[0]?.faiteLe); }

  get alertesTotales(): number { return this.colonnes.filter(s => s.alertes.length).length; }

  get duree(): string {
    const c = this.colonnes;
    if (!c.length) return '—';
    const fin = this.dossier?.accouchement ? Date.parse(this.dossier.accouchement.survenuLe) : Date.parse(c.at(-1)!.faiteLe);
    const m = Math.round((fin - Date.parse(c[0].faiteLe)) / 60_000);
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  }

  initiales(nom: string | null): string {
    return (nom ?? '').split(/[\s-]+/).filter(Boolean).map(m => m[0].toUpperCase()).join('').slice(0, 4);
  }

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A4 landscape; margin: 8mm; }';
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.referentiels().subscribe({next: r => this.ref = r});
    this.service.dossier(id).subscribe({
      next: d => this.dossier = d,
      error: e => this.erreur = e.status === 404 ? 'Cette grossesse n’existe pas.' : 'Impossible de charger le partogramme.',
    });
    this.structures.lire().subscribe({next: s => this.structure = s});
  }

  ngOnDestroy(): void { this.stylePage?.remove(); }

  imprimer(): void { window.print(); }
}
