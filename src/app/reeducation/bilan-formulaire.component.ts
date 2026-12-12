import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  CategorieCif, CotationCif, FicheBilan, libellesComposantes, Mesure, ReferencesReeducation,
} from '../service/reeducation.service';

type Section = 'douleur' | 'autonomie' | 'marche' | 'mobilite' | 'force' | 'global' | 'cif' | 'synthese';

interface Articulation { code: string; libelle: string; mouvements: {code: string; libelle: string; normale: number | null}[]; }
interface Muscle { code: string; libelle: string; }

/**
 * Formulaire du bilan kinésithérapique : échelles validées (EVA, Barthel, TUG, test de marche, Berg, goniométrie, testing MRC,
 * Rankin, GMFCS, Borg) et cotation du fonctionnement selon la CIF de l'OMS. Remplit la fiche passée par le parent.
 */
@Component({
  selector: 'app-bilan-formulaire',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  templateUrl: './bilan-formulaire.component.html',
  styleUrl: './bilan-formulaire.component.css',
})
export class BilanFormulaireComponent implements OnChanges {
  @Input({required: true}) references!: ReferencesReeducation;
  @Input({required: true}) fiche!: FicheBilan;

  readonly sections: {cle: Section; libelle: string; icone: string}[] = [
    {cle: 'douleur', libelle: 'Douleur', icone: 'sentiment_dissatisfied'},
    {cle: 'autonomie', libelle: 'Autonomie (Barthel)', icone: 'accessibility_new'},
    {cle: 'marche', libelle: 'Marche et équilibre', icone: 'directions_walk'},
    {cle: 'mobilite', libelle: 'Mobilité articulaire', icone: 'open_with'},
    {cle: 'force', libelle: 'Force musculaire', icone: 'fitness_center'},
    {cle: 'global', libelle: 'Handicap global', icone: 'insights'},
    {cle: 'cif', libelle: 'Fonctionnement (CIF)', icone: 'hub'},
    {cle: 'synthese', libelle: 'Synthèse', icone: 'edit_note'},
  ];
  readonly composantes = ['d', 'b', 'e', 's'] as const;
  readonly libellesComposantes = libellesComposantes;
  readonly eva = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly qualifs = [0, 1, 2, 3, 4];

  section: Section = 'douleur';
  composante: 'b' | 's' | 'd' | 'e' = 'd';
  rechercheCif = '';
  articulations: Articulation[] = [];
  articulationsVisibles: string[] = [];
  muscles: Muscle[] = [];
  musclesVisibles: string[] = [];
  private parCode = new Map<string, Mesure>();
  private cifParCode = new Map<string, CategorieCif>();
  private ajoutes = new Set<string>();

  ngOnChanges(): void {
    if (!this.references) return;
    this.parCode = new Map(this.references.mesures.map(m => [m.code, m]));
    this.cifParCode = new Map(this.references.cif.map(c => [c.code, c]));
    const articulations = new Map<string, Articulation>();
    const muscles = new Map<string, Muscle>();
    for (const m of this.references.mesures) {
      const p = m.code.split('.');
      if (p[0] === 'GONIO' && p.length === 4 && p[3] === 'D') {
        const [art, mvt] = m.libelle.split(' · ');
        const a = articulations.get(p[1]) ?? {code: p[1], libelle: art, mouvements: []};
        a.mouvements.push({code: p[2], libelle: mvt, normale: m.normale});
        articulations.set(p[1], a);
      }
      if (p[0] === 'MRC' && p[2] === 'D') muscles.set(p[1], {code: p[1], libelle: m.libelle.split(' · ')[0]});
    }
    this.articulations = [...articulations.values()];
    this.muscles = [...muscles.values()];
    const saisis = Object.keys(this.fiche.mesures);
    this.articulationsVisibles = this.articulations.map(a => a.code).filter(a => saisis.some(c => c.startsWith(`GONIO.${a}.`)));
    this.musclesVisibles = this.muscles.map(m => m.code).filter(m => saisis.some(c => c.startsWith(`MRC.${m}.`)));
    this.fiche.cotations.forEach(c => this.ajoutes.add(c.code));
  }

  // ---------------------------------------------------------------- Mesures

  mesure(code: string): Mesure | undefined { return this.parCode.get(code); }
  valeur(code: string): number | null { return this.fiche.mesures[code] ?? null; }

  definir(code: string, valeur: number | null | string): void {
    const v = valeur === '' || valeur === null || valeur === undefined ? null : Number(valeur);
    if (v === null || Number.isNaN(v)) delete this.fiche.mesures[code];
    else this.fiche.mesures[code] = v;
  }

  basculer(code: string, valeur: number): void {
    this.definir(code, this.valeur(code) === valeur ? null : valeur);
  }

  horsLimites(code: string): boolean {
    const m = this.parCode.get(code), v = this.valeur(code);
    return !!m && v !== null && (v < m.min || v > m.max);
  }

  aRisque(code: string): boolean {
    const m = this.parCode.get(code), v = this.valeur(code);
    if (!m || v === null || m.seuil === null) return false;
    return m.sens === 'BAISSE' ? v > m.seuil : v < m.seuil;
  }

  pourcent(code: string): number | null {
    const m = this.parCode.get(code), v = this.valeur(code);
    return !m || v === null || !m.normale ? null : Math.min(100, Math.round(v / m.normale * 100));
  }

  get barthel(): {total: number; cotes: number; lecture: string} {
    const items = this.references?.itemsBarthel ?? [];
    let total = 0, cotes = 0;
    for (const i of items) {
      const v = this.valeur(i);
      if (v !== null) { total += v; cotes++; }
    }
    const lecture = cotes < items.length ? `${items.length - cotes} item(s) à coter`
      : total >= 100 ? 'Indépendant' : total >= 91 ? 'Dépendance légère' : total >= 61 ? 'Dépendance modérée'
        : total >= 21 ? 'Dépendance sévère' : 'Dépendance totale';
    return {total, cotes, lecture};
  }

  /** Tout l'indice de Barthel coté « autonome » d'un clic (patient sans problème d'autonomie). */
  barthelAutonome(): void {
    for (const i of this.references.itemsBarthel) {
      const m = this.parCode.get(i);
      if (m) this.definir(i, m.max);
    }
  }

  basculerArticulation(code: string): void {
    if (this.articulationsVisibles.includes(code)) {
      this.articulationsVisibles = this.articulationsVisibles.filter(a => a !== code);
      Object.keys(this.fiche.mesures).filter(c => c.startsWith(`GONIO.${code}.`)).forEach(c => delete this.fiche.mesures[c]);
    } else {
      this.articulationsVisibles = [...this.articulationsVisibles, code];
    }
  }

  basculerMuscle(code: string): void {
    if (this.musclesVisibles.includes(code)) {
      this.musclesVisibles = this.musclesVisibles.filter(m => m !== code);
      Object.keys(this.fiche.mesures).filter(c => c.startsWith(`MRC.${code}.`)).forEach(c => delete this.fiche.mesures[c]);
    } else {
      this.musclesVisibles = [...this.musclesVisibles, code];
    }
  }

  articulation(code: string): Articulation | undefined { return this.articulations.find(a => a.code === code); }
  muscle(code: string): Muscle | undefined { return this.muscles.find(m => m.code === code); }

  // ---------------------------------------------------------------- CIF

  get categoriesVisibles(): CategorieCif[] {
    const q = this.rechercheCif.trim().toLowerCase();
    return this.references.cif.filter(c => c.composante === this.composante
      && (q ? (c.code + ' ' + c.libelle).toLowerCase().includes(q) : c.readaptation || this.ajoutes.has(c.code)));
  }

  get autresCategories(): CategorieCif[] {
    return this.references.cif.filter(c => c.composante === this.composante && !c.readaptation && !this.ajoutes.has(c.code));
  }

  ajouterCategorie(code: string): void {
    if (!code) return;
    this.ajoutes.add(code);
  }

  cotation(code: string): CotationCif | undefined { return this.fiche.cotations.find(c => c.code === code); }

  coter(code: string, qualificatif: number): void {
    const existante = this.cotation(code);
    if (existante?.qualificatif === qualificatif) {
      this.fiche.cotations = this.fiche.cotations.filter(c => c.code !== code);
      return;
    }
    const facilitateur = this.cifParCode.get(code)?.composante === 'e' ? (existante?.facilitateur ?? false) : null;
    this.fiche.cotations = [...this.fiche.cotations.filter(c => c.code !== code),
      {code, qualificatif, facilitateur, note: existante?.note ?? null}];
  }

  basculerFacilitateur(code: string): void {
    const c = this.cotation(code);
    if (c) c.facilitateur = !c.facilitateur;
  }

  cotees(composante: string): number {
    return this.fiche.cotations.filter(c => this.cifParCode.get(c.code)?.composante === composante).length;
  }

  // ---------------------------------------------------------------- Avancement

  rempli(section: Section): number {
    const codes = Object.keys(this.fiche.mesures);
    switch (section) {
      case 'douleur': return codes.includes('EVA') ? 1 : 0;
      case 'autonomie': return codes.filter(c => c.startsWith('BARTHEL.')).length;
      case 'marche': return ['TUG', 'TM6', 'PERIMETRE', 'BERG'].filter(c => codes.includes(c)).length;
      case 'mobilite': return codes.filter(c => c.startsWith('GONIO.') || c === 'DDS').length;
      case 'force': return codes.filter(c => c.startsWith('MRC.')).length;
      case 'global': return ['RANKIN', 'GMFCS', 'BORG'].filter(c => codes.includes(c)).length;
      case 'cif': return this.fiche.cotations.length;
      case 'synthese': return [this.fiche.synthese, this.fiche.attentesPatient, this.fiche.commentaire].filter(t => !!t?.trim()).length;
    }
  }
}
