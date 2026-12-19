import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin, Observable } from 'rxjs';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { AuthService } from '../service/auth.service';
import { LaboratoireService, ReferenceLaboratoire } from '../service/laboratoire.service';
import {
  Appareil, AppareilSaisie, Controle, ControleSaisie, EtatControle, etatsControle, Intervention, MesureControle,
  NatureIntervention, naturesIntervention, QualiteLaboService, reglesWestgard, Serie, statutsAppareil, statutsMesure,
} from '../service/qualite-labo.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { ModaleComponent } from '../shared/modale.component';

interface EditionAppareil { id?: number; saisie: AppareilSaisie; typeIds: Set<number>; recherche: string; }
interface EditionControle { id?: number; saisie: ControleSaisie; parametres: ReferenceLaboratoire[]; avecMesures: boolean; }
interface Passage { controle: Controle; valeur: number | null; commentaire: string; resultat?: MesureControle; }
interface EditionIntervention { appareil: Appareil; nature: NatureIntervention; date: string; description: string; intervenant: string; }
interface PointGraphique { x: number; y: number; mesure: MesureControle; hors: boolean; }
interface LigneGraphique { y: number; libelle: string; valeur: number; classe: string; }

const LARGEUR = 760, HAUTEUR = 270, GAUCHE = 86, DROITE = 18, HAUT = 14, BAS = 30;

/**
 * Contrôle interne de qualité et appareils : passages de contrôle avec les règles de Westgard, graphique de Levey-Jennings,
 * actions correctives, état des automates, pannes, maintenances et étalonnages.
 */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, DatePipe, DecimalPipe, FormsModule, MatIconModule, RouterLink, ModaleComponent],
  templateUrl: './qualite-labo.component.html',
  styleUrl: './qualite-labo.component.css',
})
export class QualiteLaboComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly qualite = inject(QualiteLaboService);
  private readonly labo = inject(LaboratoireService);
  private readonly typesService = inject(TypeAnalyseService);
  readonly statutsAppareil = statutsAppareil;
  readonly etatsControle = etatsControle;
  readonly statutsMesure = statutsMesure;
  readonly naturesIntervention = naturesIntervention;
  readonly natures = Object.keys(naturesIntervention) as NatureIntervention[];
  readonly reglesWestgard = reglesWestgard;
  readonly largeur = LARGEUR;
  readonly hauteur = HAUTEUR;
  readonly gauche = GAUCHE;
  readonly droite = DROITE;

  onglet: 'controles' | 'appareils' = 'controles';
  appareils: Appareil[] = [];
  controles: Controle[] = [];
  types: TypeAnalyse[] = [];
  afficherInactifs = false;
  chargement = false;
  envoi = false;
  erreur = '';
  message = '';
  erreurModale = '';

  passage: Passage | null = null;
  serie: Serie | null = null;
  serieControle: Controle | null = null;
  jours = 30;
  chargementSerie = false;
  actionMesure: MesureControle | null = null;
  texteAction = '';
  editionAppareil: EditionAppareil | null = null;
  editionControle: EditionControle | null = null;
  intervention: EditionIntervention | null = null;
  historique: {appareil: Appareil; liste: Intervention[]} | null = null;

  get peutGerer(): boolean { return this.auth.hasPermission('LABORATOIRE.VALIDER'); }
  get peutPasser(): boolean { return this.auth.hasPermission('LABORATOIRE.UPDATE'); }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    forkJoin({appareils: this.qualite.appareils(), controles: this.qualite.controles(), types: this.typesService.getAllTypeAnalyses()})
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({appareils, controles, types}) => {
          this.appareils = appareils;
          this.controles = controles;
          this.types = [...types].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        },
        error: () => this.erreur = 'Impossible de charger le contrôle de qualité.',
      });
  }

  // ------------------------------------------------------------ Indicateurs

  get actifs(): Controle[] { return this.controles.filter(c => c.actif); }
  get aPasser(): number { return this.actifs.filter(c => c.etat === 'A_FAIRE' || c.etat === 'A_REFAIRE').length; }
  get rejetes(): number { return this.actifs.filter(c => c.etat === 'REJETE').length; }
  get actionsAttendues(): number {
    return this.controles.filter(c => c.derniere && c.derniere.statut !== 'ACCEPTE' && !c.derniere.actionCorrective).length;
  }
  get arretes(): number { return this.appareils.filter(a => a.statut === 'EN_PANNE' || a.statut === 'MAINTENANCE').length; }
  get echeancesDepassees(): number { return this.appareils.filter(a => a.statut !== 'HORS_SERVICE' && (a.maintenanceEnRetard || a.etalonnageEnRetard)).length; }
  get lotsAPrevoir(): number { return this.actifs.filter(c => c.perime || c.peremptionProche).length; }

  /** Contrôles regroupés par appareil, dans l’ordre des appareils. */
  get groupes(): {appareil: string; statut: Appareil['statut'] | null; controles: Controle[]}[] {
    const liste = this.afficherInactifs ? this.controles : this.actifs;
    const groupes = new Map<number, Controle[]>();
    for (const controle of liste) groupes.set(controle.appareilId, [...(groupes.get(controle.appareilId) ?? []), controle]);
    return [...groupes.entries()].map(([id, controles]) => ({
      appareil: controles[0].appareil, statut: this.appareils.find(a => a.id === id)?.statut ?? null,
      controles: controles.sort((a, b) => a.examen.localeCompare(b.examen, 'fr') || a.niveau.localeCompare(b.niveau, 'fr')),
    })).sort((a, b) => a.appareil.localeCompare(b.appareil, 'fr'));
  }

  classeEtat(etat: EtatControle | null): string {
    switch (etat) {
      case 'CONFORME': return 'ok';
      case 'REJETE': return 'danger';
      case 'ALERTE': case 'A_FAIRE': case 'A_REFAIRE': return 'warning';
      default: return 'neutral';
    }
  }

  nomsExamens(appareil: Appareil): string { return appareil.examens.map(x => x.nom).join(', '); }

  regles(mesure: MesureControle | null): string[] {
    return (mesure?.regles ?? '').split(',').map(r => r.trim()).filter(Boolean);
  }

  // ------------------------------------------------------------ Passage d’un contrôle

  ouvrirPassage(controle: Controle): void {
    this.passage = {controle, valeur: null, commentaire: ''};
    this.erreurModale = '';
  }

  passer(): void {
    const passage = this.passage;
    if (!passage || passage.valeur === null || this.envoi) return;
    this.envoi = true;
    this.erreurModale = '';
    this.qualite.mesurer(passage.controle.id, passage.valeur, passage.commentaire).pipe(finalize(() => this.envoi = false)).subscribe({
      next: mesure => {
        passage.resultat = mesure;
        this.rafraichirControles();
      },
      error: erreur => this.erreurModale = erreur.error?.detail || 'Impossible d’enregistrer ce passage.',
    });
  }

  passerSuivant(): void {
    const actuel = this.passage?.controle;
    this.passage = null;
    const suivant = this.actifs.find(c => c.id !== actuel?.id && (c.etat === 'A_FAIRE' || c.etat === 'A_REFAIRE') && !c.perime);
    if (suivant) this.ouvrirPassage(suivant);
  }

  // ------------------------------------------------------------ Levey-Jennings

  ouvrirSerie(controle: Controle): void {
    this.serieControle = controle;
    this.serie = null;
    this.actionMesure = null;
    this.erreurModale = '';
    this.chargerSerie();
  }

  chargerSerie(): void {
    if (!this.serieControle) return;
    this.chargementSerie = true;
    this.qualite.serie(this.serieControle.id, this.jours).pipe(finalize(() => this.chargementSerie = false)).subscribe({
      next: serie => this.serie = serie,
      error: () => this.erreurModale = 'Impossible de charger la série de ce contrôle.',
    });
  }

  fermerSerie(): void {
    if (this.envoi) return;
    this.serie = null;
    this.serieControle = null;
    this.actionMesure = null;
  }

  private y(z: number): number {
    const borne = Math.max(-4, Math.min(4, z));
    return HAUT + (4 - borne) / 8 * (HAUTEUR - HAUT - BAS);
  }

  get lignes(): LigneGraphique[] {
    const c = this.serie?.controle;
    if (!c) return [];
    return [3, 2, 1, 0, -1, -2, -3].map(k => ({
      y: this.y(k), libelle: k === 0 ? 'Cible' : `${k > 0 ? '+' : '−'}${Math.abs(k)} ET`, valeur: c.cible + k * c.ecartType,
      classe: k === 0 ? 'cible' : Math.abs(k) === 3 ? 'limite3' : Math.abs(k) === 2 ? 'limite2' : 'limite1',
    }));
  }

  get points(): PointGraphique[] {
    const mesures = this.serie?.mesures ?? [];
    const utile = LARGEUR - GAUCHE - DROITE;
    return mesures.map((mesure, i) => ({
      x: GAUCHE + (mesures.length === 1 ? utile / 2 : i * utile / (mesures.length - 1)),
      y: this.y(mesure.z), mesure, hors: Math.abs(mesure.z) > 4,
    }));
  }

  get trace(): string { return this.points.map(p => `${p.x},${p.y}`).join(' '); }

  get datesAxe(): {x: number; texte: string}[] {
    const points = this.points;
    if (!points.length) return [];
    const choisis = points.length <= 2 ? points : [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]];
    return choisis.map(p => ({x: p.x, texte: new Date(p.mesure.mesureLe).toLocaleDateString('fr-FR', {day: '2-digit', month: '2-digit'})}));
  }

  ouvrirAction(mesure: MesureControle): void {
    this.actionMesure = mesure;
    this.texteAction = mesure.actionCorrective ?? '';
    this.erreurModale = '';
  }

  enregistrerAction(): void {
    const mesure = this.actionMesure;
    if (!mesure || this.envoi || this.texteAction.trim().length < 3) return;
    this.envoi = true;
    this.qualite.actionCorrective(mesure.id, this.texteAction.trim()).pipe(finalize(() => this.envoi = false)).subscribe({
      next: maj => {
        Object.assign(mesure, maj);
        this.actionMesure = null;
        this.rafraichirControles();
      },
      error: erreur => this.erreurModale = erreur.error?.detail || 'Impossible d’enregistrer l’action corrective.',
    });
  }

  // ------------------------------------------------------------ Matériels de contrôle

  nouveauControle(appareil?: Appareil): void {
    this.editionControle = {saisie: {appareilId: appareil?.id ?? null, typeId: null, parametre: '', unite: null, niveau: 'Normal', lot: '',
      fabricant: null, peremption: null, cible: null, ecartType: null, actif: true}, parametres: [], avecMesures: false};
    this.erreurModale = '';
  }

  modifierControle(controle: Controle): void {
    this.editionControle = {id: controle.id, saisie: {appareilId: controle.appareilId, typeId: controle.typeId, parametre: controle.parametre,
      unite: controle.unite, niveau: controle.niveau, lot: controle.lot, fabricant: controle.fabricant, peremption: controle.peremption,
      cible: controle.cible, ecartType: controle.ecartType, actif: controle.actif}, parametres: [], avecMesures: !!controle.derniere};
    this.erreurModale = '';
    this.chargerParametres();
  }

  get examensAppareil(): {id: number; nom: string}[] {
    const id = this.editionControle?.saisie.appareilId;
    return this.appareils.find(a => a.id === Number(id))?.examens ?? [];
  }

  get appareilsActifs(): Appareil[] { return this.appareils.filter(a => a.statut !== 'HORS_SERVICE'); }

  changerAppareilControle(): void {
    const e = this.editionControle;
    if (!e) return;
    if (!this.examensAppareil.some(x => x.id === Number(e.saisie.typeId))) {
      e.saisie.typeId = null;
      e.parametres = [];
      e.saisie.parametre = '';
    }
  }

  chargerParametres(): void {
    const e = this.editionControle;
    if (!e?.saisie.typeId) return;
    const typeId = Number(e.saisie.typeId);
    this.labo.references(typeId).subscribe({
      next: references => {
        if (Number(this.editionControle?.saisie.typeId) !== typeId) return;
        const vus = new Set<string>();
        e.parametres = references.filter(r => r.typeReference !== 'QUALITATIVE' && !r.calcul).filter(r => {
          const cle = r.parametre.toLowerCase();
          if (vus.has(cle)) return false;
          vus.add(cle);
          return true;
        });
        if (e.parametres.length && !e.parametres.some(p => p.parametre.toLowerCase() === e.saisie.parametre.toLowerCase())) {
          e.saisie.parametre = e.parametres.length === 1 ? e.parametres[0].parametre : '';
        }
        this.appliquerUnite();
      },
      error: () => e.parametres = [],
    });
  }

  appliquerUnite(): void {
    const e = this.editionControle;
    const reference = e?.parametres.find(p => p.parametre === e.saisie.parametre);
    if (e && reference) e.saisie.unite = reference.unite;
  }

  get controleValide(): boolean {
    const s = this.editionControle?.saisie;
    return !!s && !!s.appareilId && !!s.typeId && !!s.parametre.trim() && !!s.niveau.trim() && !!s.lot.trim()
      && s.cible !== null && s.ecartType !== null && s.ecartType > 0;
  }

  enregistrerControle(): void {
    const e = this.editionControle;
    if (!e || !this.controleValide || this.envoi) return;
    this.envoi = true;
    this.erreurModale = '';
    const saisie = {...e.saisie, appareilId: Number(e.saisie.appareilId), typeId: Number(e.saisie.typeId),
      fabricant: e.saisie.fabricant || null, peremption: e.saisie.peremption || null};
    this.qualite.enregistrerControle(saisie, e.id).pipe(finalize(() => this.envoi = false)).subscribe({
      next: controle => {
        this.message = `Contrôle ${controle.parametre} · ${controle.niveau} (lot ${controle.lot}) enregistré.`;
        this.editionControle = null;
        this.charger();
      },
      error: erreur => this.erreurModale = erreur.error?.detail || 'Impossible d’enregistrer ce contrôle.',
    });
  }

  // ------------------------------------------------------------ Appareils

  nouvelAppareil(): void {
    this.editionAppareil = {saisie: {nom: '', fabricant: null, modele: null, numeroSerie: null, section: null, miseEnService: null,
      frequenceMaintenance: 30, frequenceEtalonnage: null, notes: null, typeIds: []}, typeIds: new Set(), recherche: ''};
    this.erreurModale = '';
  }

  modifierAppareil(a: Appareil): void {
    this.editionAppareil = {id: a.id, saisie: {nom: a.nom, fabricant: a.fabricant, modele: a.modele, numeroSerie: a.numeroSerie,
      section: a.section, miseEnService: a.miseEnService, frequenceMaintenance: a.frequenceMaintenance,
      frequenceEtalonnage: a.frequenceEtalonnage, notes: a.notes, typeIds: []}, typeIds: new Set(a.examens.map(x => x.id)), recherche: ''};
    this.erreurModale = '';
  }

  get typesFiltres(): TypeAnalyse[] {
    const recherche = (this.editionAppareil?.recherche ?? '').trim().toLowerCase();
    return recherche ? this.types.filter(t => t.nom.toLowerCase().includes(recherche) || (t.discipline ?? '').toLowerCase().includes(recherche))
      : this.types;
  }

  basculerType(id: number): void {
    const e = this.editionAppareil;
    if (!e) return;
    if (e.typeIds.has(id)) e.typeIds.delete(id);
    else e.typeIds.add(id);
  }

  enregistrerAppareil(): void {
    const e = this.editionAppareil;
    if (!e || this.envoi || e.saisie.nom.trim().length < 2) return;
    this.envoi = true;
    this.erreurModale = '';
    const vide = (v: string | null) => v && v.trim() ? v.trim() : null;
    const saisie: AppareilSaisie = {...e.saisie, nom: e.saisie.nom.trim(), fabricant: vide(e.saisie.fabricant), modele: vide(e.saisie.modele),
      numeroSerie: vide(e.saisie.numeroSerie), section: vide(e.saisie.section), notes: vide(e.saisie.notes),
      miseEnService: e.saisie.miseEnService || null, frequenceMaintenance: e.saisie.frequenceMaintenance || null,
      frequenceEtalonnage: e.saisie.frequenceEtalonnage || null, typeIds: [...e.typeIds]};
    this.qualite.enregistrerAppareil(saisie, e.id).pipe(finalize(() => this.envoi = false)).subscribe({
      next: appareil => {
        this.message = `Appareil « ${appareil.nom} » enregistré.`;
        this.editionAppareil = null;
        this.charger();
      },
      error: erreur => this.erreurModale = erreur.error?.detail || 'Impossible d’enregistrer cet appareil.',
    });
  }

  ouvrirIntervention(appareil: Appareil, nature?: NatureIntervention): void {
    const defaut: NatureIntervention = appareil.statut === 'HORS_SERVICE' ? 'REMISE_EN_SERVICE'
      : appareil.statut === 'EN_PANNE' ? 'REPARATION' : 'MAINTENANCE';
    this.intervention = {appareil, nature: nature ?? defaut, date: this.aujourdhui(), description: '', intervenant: ''};
    this.erreurModale = '';
  }

  /** Natures possibles selon l’état : un appareil hors service ne peut qu’être remis en service. */
  get naturesPossibles(): NatureIntervention[] {
    return this.intervention?.appareil.statut === 'HORS_SERVICE' ? ['REMISE_EN_SERVICE'] : this.natures;
  }

  get exigeControle(): boolean {
    const nature = this.intervention?.nature;
    return (nature === 'REPARATION' || nature === 'REMISE_EN_SERVICE' || nature === 'ETALONNAGE') && !!this.intervention?.appareil.controlesActifs;
  }

  enregistrerIntervention(): void {
    const i = this.intervention;
    if (!i || this.envoi || i.description.trim().length < 3) return;
    this.envoi = true;
    this.erreurModale = '';
    this.qualite.intervenir(i.appareil.id, {nature: i.nature, date: i.date || null, description: i.description.trim(),
      intervenant: i.intervenant.trim() || null}).pipe(finalize(() => this.envoi = false)).subscribe({
      next: appareil => {
        this.message = `${naturesIntervention[i.nature]} enregistrée pour « ${appareil.nom} » · ${statutsAppareil[appareil.statut]}.`;
        this.intervention = null;
        this.charger();
      },
      error: erreur => this.erreurModale = erreur.error?.detail || 'Impossible d’enregistrer cette intervention.',
    });
  }

  ouvrirHistorique(appareil: Appareil): void {
    this.historique = {appareil, liste: []};
    this.qualite.interventions(appareil.id).subscribe({
      next: liste => { if (this.historique?.appareil.id === appareil.id) this.historique.liste = liste; },
      error: () => this.erreurModale = 'Impossible de charger l’historique.',
    });
  }

  private rafraichirControles(): void {
    const requetes: {controles: Observable<Controle[]>; appareils: Observable<Appareil[]>} = {
      controles: this.qualite.controles(), appareils: this.qualite.appareils()};
    forkJoin(requetes).subscribe(({controles, appareils}) => {
      this.controles = controles;
      this.appareils = appareils;
    });
  }

  private aujourdhui(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
