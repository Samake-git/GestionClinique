import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, model, OnDestroy, OnInit, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  Admission, Choix, Classe, Controle, DossierGrossesse, FicheAdmission, FicheSuiviTravail, libelle, libellesClasse, libellesLiquide,
  libellesLiquideTravail, libellesPositionTete, libellesPosture, libellesRalentissement, LIMITE_DILATATION, MaterniteService, messageErreur,
  Referentiels, sa, SuiviTravail,
} from '../service/maternite.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';

type Champ = keyof FicheSuiviTravail;

/** Une ligne du partographe : libellé, valeur d'alerte du guide et lecture de la cellule. */
interface Ligne { champ: Champ; nom: string; repere: string; groupe: string; texte: (s: SuiviTravail) => string; }

const CROIX = ['0', '+', '++', '+++'];

/**
 * Salle de naissance, selon le guide de gestion du travail d'accouchement (GGTA, OMS 2020) : admission préremplie depuis le dossier,
 * classement Normal / Alerte / Référence du premier examen, puis partographe colonne par colonne avec ses alertes et le rappel
 * des contrôles en retard.
 */
@Component({
  selector: 'app-salle-naissance',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ModaleComponent],
  templateUrl: './salle-naissance.component.html',
  styleUrl: './salle-naissance.component.css',
})
export class SalleNaissanceComponent implements OnInit, OnDestroy {
  private readonly service = inject(MaterniteService);
  private readonly confirmations = inject(ConfirmationService);
  readonly dossier = model.required<DossierGrossesse>();
  readonly ref = input<Referentiels>();
  readonly peutSaisir = input(false);
  readonly peutGerer = input(false);
  /** Demande d'ouverture du formulaire d'accouchement, prérempli depuis l'admission et le partographe. */
  readonly accoucher = output<void>();

  readonly sa = sa;
  readonly libelle = libelle;
  readonly classes = libellesClasse;
  readonly l = {liquides: libellesLiquide, liquidesTravail: libellesLiquideTravail, positions: libellesPositionTete, postures: libellesPosture,
    ralentissements: libellesRalentissement};
  readonly liste = <K extends string>(r: Record<K, string>) => Object.entries(r) as [K, string][];
  readonly croix = CROIX;
  readonly limites = LIMITE_DILATATION;

  modale: 'admission' | 'suivi' | null = null;
  occupe = false;
  erreur = '';
  editionId: number | null = null;
  admission!: FicheAdmission;
  suivi!: FicheSuiviTravail;
  /** Heure courante, rafraîchie chaque minute pour le rappel des contrôles. */
  maintenant = Date.now();
  private minuterie?: ReturnType<typeof setInterval>;

  readonly lignes: Ligne[] = [
    {groupe: 'Soins de soutien', champ: 'accompagnant', nom: 'Accompagnant(e)', repere: 'N', texte: s => this.on(s.accompagnant)},
    {groupe: 'Soins de soutien', champ: 'antiDouleur', nom: 'Anti-douleur', repere: 'N', texte: s => this.on(s.antiDouleur)},
    {groupe: 'Soins de soutien', champ: 'liquidesOraux', nom: 'Liquides per os', repere: 'N', texte: s => this.on(s.liquidesOraux)},
    {groupe: 'Soins de soutien', champ: 'posture', nom: 'Posture', repere: 'DD', texte: s => s.posture === 'DECUBITUS_DORSAL' ? 'DD' : s.posture === 'MOBILE' ? 'Mob' : s.posture ? 'Aut' : ''},
    {groupe: 'Bébé', champ: 'rcfBase', nom: 'RCF de base', repere: '<120, ≥160', texte: s => this.n(s.rcfBase)},
    {groupe: 'Bébé', champ: 'ralentissement', nom: 'Ralentissement du RCF', repere: 'TD', texte: s => s.ralentissement ? ({AUCUN: 'Non', PRECOCE: 'P', TARDIF: 'TD', VARIABLE: 'V'})[s.ralentissement] : ''},
    {groupe: 'Bébé', champ: 'liquide', nom: 'Liquide amniotique', repere: 'M+++, S', texte: s => s.liquide ? ({INTACT: 'I', CLAIR: 'C', MECONIAL_1: 'M+', MECONIAL_2: 'M++', MECONIAL_3: 'M+++', SANGLANT: 'S'})[s.liquide] : ''},
    {groupe: 'Bébé', champ: 'position', nom: 'Position', repere: 'P, T', texte: s => s.position ? s.position[0] : ''},
    {groupe: 'Bébé', champ: 'bosse', nom: 'Bosse séro-sanguine', repere: '+++', texte: s => s.bosse == null ? '' : CROIX[s.bosse]},
    {groupe: 'Bébé', champ: 'modelage', nom: 'Modelage de la tête', repere: '+++', texte: s => s.modelage == null ? '' : CROIX[s.modelage]},
    {groupe: 'Femme', champ: 'pouls', nom: 'Pouls', repere: '<60, ≥120', texte: s => this.n(s.pouls)},
    {groupe: 'Femme', champ: 'tensionSystolique', nom: 'TA systolique', repere: '<80, ≥140', texte: s => this.n(s.tensionSystolique)},
    {groupe: 'Femme', champ: 'tensionDiastolique', nom: 'TA diastolique', repere: '≥90', texte: s => this.n(s.tensionDiastolique)},
    {groupe: 'Femme', champ: 'temperature', nom: 'Température °C', repere: '<35, ≥37,5', texte: s => this.n(s.temperature)},
    {groupe: 'Femme', champ: 'proteinurie', nom: 'Urines', repere: 'P++, A++', texte: s => [s.proteinurie ? 'P' + CROIX[s.proteinurie] : '', s.acetonurie ? 'A' + CROIX[s.acetonurie] : ''].filter(Boolean).join(' ')},
    {groupe: 'Progression du travail', champ: 'contractions', nom: 'Contractions / 10 min', repere: '≤2, >5', texte: s => this.n(s.contractions)},
    {groupe: 'Progression du travail', champ: 'dureeContractions', nom: 'Durée des contractions (s)', repere: '<20, >60', texte: s => this.n(s.dureeContractions)},
    {groupe: 'Progression du travail', champ: 'dilatation', nom: 'Dilatation du col (cm)', repere: 'temps max.', texte: s => s.dilatation == null ? '' : s.dilatation + (s.deuxiemeStade ? ' P' : '')},
    {groupe: 'Progression du travail', champ: 'descente', nom: 'Descente (5es)', repere: '', texte: s => s.descente == null ? '' : s.descente + '/5'},
    {groupe: 'Médicaments', champ: 'ocytocine', nom: 'Ocytocine (UI/L, gttes/min)', repere: '', texte: s => s.ocytocine ?? ''},
    {groupe: 'Médicaments', champ: 'medicaments', nom: 'Médicament', repere: '', texte: s => s.medicaments ?? ''},
    {groupe: 'Médicaments', champ: 'liquidesIv', nom: 'Liquides IV', repere: '', texte: s => s.liquidesIv ?? ''},
    {groupe: 'Prise de décision partagée', champ: 'evaluation', nom: 'Évaluation', repere: '', texte: s => s.evaluation ?? ''},
    {groupe: 'Prise de décision partagée', champ: 'planSoins', nom: 'Plan de soins', repere: '', texte: s => s.planSoins ?? ''},
  ];

  readonly groupes = computed(() => {
    const groupes: {nom: string; lignes: Ligne[]}[] = [];
    for (const l of this.lignes) {
      let g = groupes.find(x => x.nom === l.groupe);
      if (!g) groupes.push(g = {nom: l.groupe, lignes: []});
      g.lignes.push(l);
    }
    return groupes;
  });

  get a(): Admission | null { return this.dossier().admission; }
  get colonnes(): SuiviTravail[] { return this.dossier().partographe; }
  get enTravail(): boolean { return this.dossier().statut === 'EN_COURS' && !this.dossier().accouchement; }
  get risques(): Controle[] { return this.a?.controles.filter(c => c.groupe === 'RISQUE') ?? []; }
  get examen(): Controle[] { return this.a?.controles.filter(c => c.groupe === 'EXAMEN') ?? []; }
  get references(): number { return this.a?.controles.filter(c => c.classe === 'REFERENCE').length ?? 0; }
  get statutVih(): string { const p = this.dossier().ptme; return p ? libelle(this.ref()?.statutsVih, p.statut) : 'Non renseigné'; }
  get vihPositive(): boolean { const s = this.dossier().ptme?.statut; return s === 'POSITIVE_CONNUE' || s === 'POSITIVE_DEPISTEE'; }

  /** Membranes rompues depuis 12 heures ou plus, travail en cours. */
  get ruptureLongue(): boolean {
    const r = this.a?.ruptureMembranes;
    return !!r && this.enTravail && this.maintenant - Date.parse(r) >= 12 * 3_600_000;
  }

  /** Minutes de retard sur le contrôle attendu (négatif : en avance). */
  get retard(): number | null {
    const p = this.a?.prochainControle;
    return p && this.enTravail ? Math.round((this.maintenant - Date.parse(p)) / 60_000) : null;
  }

  ngOnInit(): void { this.minuterie = setInterval(() => this.maintenant = Date.now(), 60_000); }

  ngOnDestroy(): void { clearInterval(this.minuterie); }

  // ------------------------------------------------------------ Admission

  ouvrirAdmission(): void {
    const a = this.a;
    const d = this.dossier();
    const derniereCpn = d.consultations.filter(c => !c.annuleLe).at(-1);
    this.admission = a ? {
      admiseLe: this.local(a.admiseLe), motif: a.motif, debutTravail: this.local(a.debutTravail), travailInduit: a.travailInduit,
      ruptureMembranes: this.local(a.ruptureMembranes), phaseActiveLe: this.local(a.phaseActiveLe), hemorragie: a.hemorragie,
      dernierEnfantMortNe: a.dernierEnfantMortNe, presentation: a.presentation, tensionSystolique: a.tensionSystolique,
      tensionDiastolique: a.tensionDiastolique, pouls: a.pouls, temperature: a.temperature, hauteurUterine: a.hauteurUterine,
      bruitsCoeur: a.bruitsCoeur, contractions: a.contractions, liquide: a.liquide, dilatation: a.dilatation, observations: a.observations,
    } : {
      // Préremplissage : heure d'entrée, présentation de la dernière CPN, dernier enfant d'après les antécédents cochés.
      admiseLe: this.maintenantLocal(), motif: 'Contractions utérines douloureuses', debutTravail: null, travailInduit: false,
      ruptureMembranes: null, phaseActiveLe: null, hemorragie: false,
      dernierEnfantMortNe: d.parite === 0 ? null : d.antecedentsCoches.includes('MORT_NE'), presentation: derniereCpn?.presentation ?? null,
      tensionSystolique: null, tensionDiastolique: null, pouls: null, temperature: null, hauteurUterine: null, bruitsCoeur: null,
      contractions: null, liquide: null, dilatation: null, observations: null,
    };
    this.editionId = a?.id ?? null;
    this.ouvrir('admission');
  }

  get presentationsGroupees(): {nom: string; choix: Choix[]}[] {
    const groupes: {nom: string; choix: Choix[]}[] = [];
    for (const c of this.ref()?.presentations ?? []) {
      let g = groupes.find(x => x.nom === c.groupe);
      if (!g) groupes.push(g = {nom: c.groupe ?? 'Autre', choix: []});
      g.choix.push(c);
    }
    return groupes;
  }

  /** Classement en direct du premier examen, avec les seuils du guide (le serveur refait le calcul). */
  classeExamen(champ: 'ta' | 'pouls' | 'temperature' | 'hu' | 'bcf' | 'contractions'): Classe {
    const a = this.admission;
    switch (champ) {
      case 'ta': {
        const s = a.tensionSystolique, d = a.tensionDiastolique ?? 0;
        if (s == null) return 'NON_RENSEIGNE';
        return s > 160 || d > 100 ? 'REFERENCE' : s >= 140 || d >= 90 ? 'ALERTE' : 'NORMAL';
      }
      case 'pouls': { const p = a.pouls; return p == null ? 'NON_RENSEIGNE' : p >= 120 ? 'REFERENCE' : p > 100 || p < 60 ? 'ALERTE' : 'NORMAL'; }
      case 'temperature': { const t = a.temperature; return t == null ? 'NON_RENSEIGNE' : t > 38 ? 'REFERENCE' : t >= 37.5 ? 'ALERTE' : 'NORMAL'; }
      case 'hu': { const h = a.hauteurUterine; return h == null ? 'NON_RENSEIGNE' : h > 36 ? 'REFERENCE' : h >= 36 ? 'ALERTE' : 'NORMAL'; }
      case 'bcf': { const b = a.bruitsCoeur; return b == null ? 'NON_RENSEIGNE' : b < 100 || b > 180 ? 'REFERENCE' : b < 120 || b > 160 ? 'ALERTE' : 'NORMAL'; }
      case 'contractions': { const c = a.contractions; return c == null ? 'NON_RENSEIGNE' : c > 5 ? 'REFERENCE' : c <= 2 ? 'ALERTE' : 'NORMAL'; }
    }
  }

  get admissionValide(): boolean {
    const a = this.admission;
    return !!a?.admiseLe && (a.tensionSystolique == null) === (a.tensionDiastolique == null)
      && !(a.phaseActiveLe && a.debutTravail && a.phaseActiveLe < a.debutTravail);
  }

  enregistrerAdmission(): void {
    if (!this.admissionValide) return;
    const a = this.admission;
    const fiche: FicheAdmission = {...a, admiseLe: this.instant(a.admiseLe), debutTravail: this.instant(a.debutTravail),
      ruptureMembranes: this.instant(a.ruptureMembranes), phaseActiveLe: this.instant(a.phaseActiveLe), motif: a.motif?.trim() || null,
      observations: a.observations?.trim() || null};
    this.executer(this.service.admettre(this.dossier().id, fiche));
  }

  // ------------------------------------------------------------ Partographe

  ouvrirSuivi(s?: SuiviTravail): void {
    this.editionId = s?.id ?? null;
    if (s) {
      const {id: _i, auteur: _a, alertes: _al, ...fiche} = s;
      this.suivi = {...fiche, faiteLe: this.local(s.faiteLe)};
    } else {
      // Préremplissage : ce qui change peu d'une colonne à l'autre est repris de la dernière colonne.
      const p = this.colonnes.at(-1);
      this.suivi = {faiteLe: this.maintenantLocal(), deuxiemeStade: p ? p.deuxiemeStade || p.dilatation === 10 : (this.a?.dilatation === 10),
        accompagnant: p?.accompagnant ?? true, antiDouleur: p?.antiDouleur ?? null, liquidesOraux: p?.liquidesOraux ?? true,
        posture: p?.posture ?? 'MOBILE', rcfBase: null, ralentissement: null, liquide: p?.liquide ?? (this.a?.ruptureMembranes ? 'CLAIR' : 'INTACT'),
        position: p?.position ?? null, bosse: null, modelage: null, pouls: null, tensionSystolique: null, tensionDiastolique: null,
        temperature: null, proteinurie: null, acetonurie: null, contractions: null, dureeContractions: null, dilatation: p?.dilatation ?? this.a?.dilatation ?? null,
        descente: p?.descente ?? null, ocytocine: p?.ocytocine ?? null, medicaments: null, liquidesIv: p?.liquidesIv ?? null, evaluation: null,
        planSoins: null};
    }
    this.ouvrir('suivi');
  }

  get suiviValide(): boolean {
    const s = this.suivi;
    return !!s?.faiteLe && (s.tensionSystolique == null) === (s.tensionDiastolique == null);
  }

  enregistrerSuivi(): void {
    if (!this.suiviValide) return;
    const s = this.suivi;
    const texte = (v: string | null) => v?.trim() || null;
    const fiche: FicheSuiviTravail = {...s, faiteLe: this.instant(s.faiteLe), ocytocine: texte(s.ocytocine), medicaments: texte(s.medicaments),
      liquidesIv: texte(s.liquidesIv), evaluation: texte(s.evaluation), planSoins: texte(s.planSoins)};
    this.executer(this.editionId ? this.service.modifierSuiviTravail(this.editionId, fiche) : this.service.suivreTravail(this.dossier().id, fiche));
  }

  supprimerSuivi(s: SuiviTravail): void {
    this.confirmations.confirmer({titre: `Supprimer le contrôle de ${s.faiteLe.slice(11, 16)} ?`, texte: 'La colonne sera retirée du partographe.',
      bouton: 'Supprimer', danger: true, icone: 'delete'})
      .subscribe(ok => { if (ok) this.executer(this.service.supprimerSuiviTravail(s.id)); });
  }

  /** Valeur dans la zone « ALERTE » du guide, pour colorer la cellule. */
  alerte(champ: Champ, s: FicheSuiviTravail, alertes: string[] = []): boolean {
    const hors = (v: number | null, bas: number, haut: number) => v != null && (v < bas || v >= haut);
    switch (champ) {
      case 'accompagnant': case 'antiDouleur': case 'liquidesOraux': return s[champ] === false;
      case 'posture': return s.posture === 'DECUBITUS_DORSAL';
      case 'rcfBase': return hors(s.rcfBase, 120, 160);
      case 'ralentissement': return s.ralentissement === 'TARDIF';
      case 'liquide': return s.liquide === 'MECONIAL_3' || s.liquide === 'SANGLANT';
      case 'position': return s.position === 'POSTERIEURE' || s.position === 'TRANSVERSE';
      case 'bosse': case 'modelage': return (s[champ] ?? 0) >= 3;
      case 'pouls': return hors(s.pouls, 60, 120);
      case 'tensionSystolique': return hors(s.tensionSystolique, 80, 140);
      case 'tensionDiastolique': return (s.tensionDiastolique ?? 0) >= 90;
      case 'temperature': return hors(s.temperature, 35, 37.5);
      case 'proteinurie': return (s.proteinurie ?? 0) >= 2 || (s.acetonurie ?? 0) >= 2;
      case 'contractions': return s.contractions != null && (s.contractions <= 2 || s.contractions > 5);
      case 'dureeContractions': return s.dureeContractions != null && (s.dureeContractions < 20 || s.dureeContractions > 60);
      case 'dilatation': return alertes.some(a => a.startsWith('Pas de progrès') || a.startsWith('Deuxième stade'));
      default: return false;
    }
  }

  /** Heures écoulées depuis la première colonne. */
  heure(s: SuiviTravail): string {
    const debut = this.colonnes[0]?.faiteLe;
    if (!debut) return '';
    const m = Math.round((Date.parse(s.faiteLe) - Date.parse(debut)) / 60_000);
    return `H${Math.floor(m / 60)}${m % 60 ? '+' + String(m % 60).padStart(2, '0') : ''}`;
  }

  depuis(i: string | null | undefined): string {
    if (!i) return '—';
    const m = Math.max(0, Math.round((this.maintenant - Date.parse(i)) / 60_000));
    return this.duree(m);
  }

  duree(m: number): string {
    const h = Math.floor(m / 60);
    return h ? `${h} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}` : `${m % 60} min`;
  }

  /** « Awa Traoré » → « AT » : la case du partographe ne prend que les initiales, le nom complet est en info-bulle. */
  initiales(nom: string | null): string {
    return (nom ?? '').split(/[\s-]+/).filter(Boolean).map(m => m[0].toUpperCase()).join('').slice(0, 4);
  }

  oui(v: boolean | null | undefined): string { return v == null ? '—' : v ? 'Oui' : 'Non'; }

  fermer(): void { if (!this.occupe) this.modale = null; }

  private on(v: boolean | null): string { return v == null ? '' : v ? 'O' : 'N'; }

  private n(v: number | null): string { return v == null ? '' : String(v); }

  private maintenantLocal(): string { const d = new Date(); d.setSeconds(0, 0); return d.toISOString().slice(0, 16); }

  /** « 2026-12-05T10:30:00Z » → « 2026-12-05T10:30 » (heure de Bamako, UTC+0). */
  private local(i: string | null | undefined): string | null { return i ? i.slice(0, 16) : null; }

  private instant(v: string | null | undefined): string | null { return v ? `${v.slice(0, 16)}:00Z` : null; }

  private ouvrir(m: 'admission' | 'suivi'): void { this.erreur = ''; this.modale = m; }

  private executer(requete: ReturnType<MaterniteService['admettre']>): void {
    if (this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    requete.subscribe({
      next: d => { this.occupe = false; this.modale = null; this.maintenant = Date.now(); this.dossier.set(d); },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'L’enregistrement a échoué.'); },
    });
  }
}
