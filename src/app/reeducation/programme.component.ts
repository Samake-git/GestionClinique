import { estGardee, GARDEE } from '../hors-ligne/hors-ligne.interceptor';
import { SaisiesGardeesComponent } from '../hors-ligne/saisies-gardees.component';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import { SituationCaisseComponent } from '../shared/situation-caisse.component';
import {
  aujourdhui, Bilan, DossierProgramme, FicheBilan, FicheObjectif, FicheProgramme, FicheSortie, Horizon, Jour, libellesBilans, libellesHorizons,
  libellesJours, libellesSpecialites, libellesStatutsProgramme, libellesStatutsSeance, libellesTechniques, messageErreur, Objectif, Recu,
  ReeducationService, ReferencesReeducation, Seance, StatutProgramme, Technique, Therapeute, TypeBilan,
} from '../service/reeducation.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { BilanFormulaireComponent } from './bilan-formulaire.component';
import { EvolutionKineComponent } from './evolution-kine.component';
import { ficheProgrammeNettoyee, ficheProgrammeValide, FormulaireProgrammeComponent } from './formulaire-programme.component';

type Onglet = 'seances' | 'bilans' | 'objectifs' | 'caisse';
type Modale = 'serie' | 'seance' | 'deplacer' | 'realiser' | 'bilan' | 'modifier' | 'statut' | 'encaissement' | 'objectif' | 'evaluer'
  | 'sortie' | null;

/** Programme de rééducation d'un patient : séances, bilans, progression de la douleur et encaissements. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [SaisiesGardeesComponent, CalendrierComponent, SituationCaisseComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, FormulaireProgrammeComponent,
    BilanFormulaireComponent, EvolutionKineComponent],
  templateUrl: './programme.component.html',
  styleUrls: ['./programme.component.css', './programme-suivi.component.css'],
})
export class ProgrammeComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(ReeducationService);
  private readonly route = inject(ActivatedRoute);
  /** Ouvert depuis la liste « Paiements » de la caisse : la fenêtre d’encaissement s’ouvre directement, sans guide. */
  readonly viaCaisse = !!this.route.snapshot.queryParamMap.get('encaisser');
  private readonly router = inject(Router);
  private readonly confirmations = inject(ConfirmationService);
  readonly specialites = libellesSpecialites;
  readonly statutsProgramme = libellesStatutsProgramme;
  readonly statutsSeance = libellesStatutsSeance;
  readonly techniques = libellesTechniques;
  readonly listeTechniques = Object.entries(libellesTechniques) as [Technique, string][];
  readonly bilansLibelles = libellesBilans;
  readonly jours = libellesJours;
  readonly modes: Record<ModeReglement, string> = {ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement'};
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
    {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  ];
  readonly echelle = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly horizons = Object.entries(libellesHorizons) as [Horizon, string][];
  readonly qualifs = [0, 1, 2, 3, 4];
  references?: ReferencesReeducation;
  bilanEdite: number | null = null;
  objectif: FicheObjectif = this.objectifVide();
  objectifEdite: number | null = null;
  techniquesPrescrites: Technique[] = [];
  evaluation = {gas: null as number | null, qualificatifAtteint: null as number | null, commentaire: ''};
  cibleObjectif?: Objectif;
  sortie: FicheSortie = {motif: null, etat: null, conclusion: '', recommandations: '', programmeDomicile: '', orientation: ''};

  dossier?: DossierProgramme;
  introuvable = false;
  onglet: Onglet = 'seances';
  modale: Modale = null;
  occupe = false;
  erreur = '';
  confirmation = '';
  /** Séances, bilans et objectifs saisis ici pendant une coupure. */
  get racinesGardees(): string[] {
    const d = this.dossier;
    return d ? [`/api/reeducation/programmes/${d.id}/`, ...d.seances.map(s => `/api/reeducation/seances/${s.id}/`), ...d.objectifsSuivis.map(o => `/api/reeducation/objectifs/${o.id}/`)] : [];
  }
  therapeutes: Therapeute[] = [];

  serie = {aPartirDu: aujourdhui(), jours: [] as Jour[], heure: '08:00', nombre: null as number | null, therapeuteId: null as number | null};
  seance = {date: aujourdhui(), heure: '08:00', dureeMinutes: null as number | null, therapeuteId: null as number | null};
  cible?: Seance;
  realisation = {techniques: [] as Technique[], douleurAvant: null as number | null, douleurApres: null as number | null,
    observations: '', exercicesDomicile: ''};
  bilan: FicheBilan = this.bilanVide('INITIAL');
  edition!: FicheProgramme;
  changement = {statut: 'TERMINE' as StatutProgramme, motif: '', conclusion: ''};
  montant: number | null = null;
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  private referencePaiement?: string;

  get actif(): boolean { return this.dossier?.statut === 'EN_COURS'; }
  get clos(): boolean { return this.dossier?.statut === 'TERMINE' || this.dossier?.statut === 'ABANDONNE'; }
  get peutSaisir(): boolean { return this.auth.hasPermission('REEDUCATION.CREATE'); }
  get peutGerer(): boolean { return this.auth.hasPermission('REEDUCATION.UPDATE'); }
  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }
  get peutAnnulerReglement(): boolean { return this.auth.hasPermission('CAISSE.UPDATE'); }
  get jour(): string { return aujourdhui(); }

  get seancesVisibles(): Seance[] { return this.dossier?.seances ?? []; }
  get faites(): Seance[] { return this.seancesVisibles.filter(s => s.statut === 'REALISEE'); }

  /** Courbe de la douleur (EVA 0 à 10), avant et après chaque séance faite. */
  get courbe(): {avant: {x: number; y: number; v: number}[]; apres: {x: number; y: number; v: number}[]; traitAvant: string; traitApres: string; n: number} {
    const liste = this.faites.filter(s => s.douleurAvant !== null || s.douleurApres !== null);
    const n = Math.max(liste.length, 2);
    const x = (i: number) => 30 + i * (260 / (n - 1));
    const y = (v: number) => 120 - v * 11;
    const avant = liste.map((s, i) => ({x: x(i), y: s.douleurAvant === null ? -1 : y(s.douleurAvant), v: s.douleurAvant ?? -1})).filter(p => p.v >= 0);
    const apres = liste.map((s, i) => ({x: x(i), y: s.douleurApres === null ? -1 : y(s.douleurApres), v: s.douleurApres ?? -1})).filter(p => p.v >= 0);
    const trait = (pts: {x: number; y: number}[]) => pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return {avant, apres, traitAvant: trait(avant), traitApres: trait(apres), n: liste.length};
  }

  get prochaine(): Seance | undefined {
    return this.seancesVisibles.find(s => s.statut === 'PLANIFIEE' && s.debut.slice(0, 10) >= this.jour);
  }

  get serieValide(): boolean {
    const n = this.serie.nombre;
    return this.serie.jours.length > 0 && !!this.serie.heure && !!this.serie.aPartirDu && this.serie.aPartirDu >= this.jour
      && (n === null || (Number.isSafeInteger(n) && n >= 1 && n <= (this.dossier?.compteurs.aPlanifier ?? 0)));
  }

  /** Dates que la série va produire, pour les montrer avant d'enregistrer. */
  get apercuSerie(): string[] {
    if (!this.serie.jours.length || !this.serie.aPartirDu) return [];
    const codes: Jour[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const total = Math.min(this.serie.nombre ?? this.dossier?.compteurs.aPlanifier ?? 0, 100);
    const dates: string[] = [];
    const d = new Date(`${this.serie.aPartirDu}T12:00:00Z`);
    for (let i = 0; i < 400 && dates.length < total; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      if (this.serie.jours.includes(codes[d.getUTCDay()])) dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  }

  get realisationValide(): boolean { return this.realisation.techniques.length > 0; }

  get bilanValide(): boolean {
    const b = this.bilan;
    const mesures = this.references?.mesures ?? [];
    const valides = Object.entries(b.mesures).every(([code, v]) => {
      const m = mesures.find(x => x.code === code);
      return !!m && v >= m.min && v <= m.max;
    });
    const une = Object.keys(b.mesures).length > 0 || b.cotations.length > 0 || !!b.testFonctionnel?.trim() || !!b.commentaire?.trim()
      || !!b.synthese?.trim();
    return une && valides;
  }

  get bilanResume(): string {
    const n = Object.keys(this.bilan.mesures).length, c = this.bilan.cotations.length;
    return `${n} mesure(s) · ${c} catégorie(s) CIF cotée(s)`;
  }

  get aBilanInitial(): boolean { return !!this.dossier?.bilans.some(b => b.type === 'INITIAL'); }
  get aBilanFinal(): boolean { return !!this.dossier?.bilans.some(b => b.type === 'FINAL'); }

  /** Le parcours du patient en 5 étapes : ce qui est fait, et ce qu’il faut faire maintenant. */
  get parcours(): {libelle: string; fait: boolean}[] {
    const d = this.dossier!;
    return [
      {libelle: 'Bilan initial', fait: this.aBilanInitial},
      {libelle: 'Objectifs', fait: d.objectifsSuivis.length > 0},
      {libelle: 'Séances', fait: d.compteurs.restantes <= 0},
      {libelle: 'Bilan final', fait: this.aBilanFinal},
      {libelle: 'Sortie', fait: this.clos},
    ];
  }

  /** Étape mise en avant : celle de l’action proposée, sinon la première qui n’est pas faite (les séances en cours). */
  get etapeCourante(): number { return this.etape?.numero ?? this.parcours.findIndex(p => !p.fait) + 1; }

  get etape(): {numero: number; titre: string; texte: string; bouton: string; icone: string; agir: () => void} | null {
    const d = this.dossier;
    if (!d || !this.actif || !this.peutSaisir) return null;
    const c = d.compteurs;
    if (!this.aBilanInitial) return {numero: 1, titre: 'Faites le bilan initial', icone: 'assignment',
      texte: 'Douleur, autonomie, marche, force, CIF : remplissez seulement ce qui concerne ce patient. Ce bilan sert de point de départ pour mesurer les progrès.',
      bouton: 'Faire le bilan initial', agir: () => { this.changerOnglet('bilans'); this.ouvrirBilan(); }};
    if (!d.objectifsSuivis.length) return {numero: 2, titre: 'Fixez les objectifs avec le patient', icone: 'flag',
      texte: 'Un à trois objectifs concrets et datés, par exemple « marcher jusqu’au marché sans canne ». Ils seront évalués à l’échéance.',
      bouton: 'Ajouter un objectif', agir: () => { this.changerOnglet('objectifs'); this.ouvrirObjectif(); }};
    const aNoter = d.seances.find(x => x.statut === 'PLANIFIEE' && !this.futur(x));
    if (aNoter) return {numero: 3, titre: `Notez la séance ${aNoter.numero} du ${this.dateCourte(aNoter.debut)}`, icone: 'edit_note',
      texte: 'Techniques faites, douleur au début et à la fin, exercices pour la maison. Si le patient n’est pas venu, marquez-le absent dans la liste.',
      bouton: 'Noter la séance', agir: () => { this.changerOnglet('seances'); this.ouvrirRealisation(aNoter); }};
    if (c.aPlanifier > 0 && c.planifiees === 0) return {numero: 3, titre: 'Planifiez les séances', icone: 'date_range',
      texte: `${c.aPlanifier} séance(s) à placer : choisissez les jours de la semaine et l’heure, toute la série est créée en une fois.`,
      bouton: 'Planifier les séances', agir: () => { this.changerOnglet('seances'); this.ouvrirSerie(); }};
    if (c.restantes <= 0 && !this.aBilanFinal) return {numero: 4, titre: 'Faites le bilan final', icone: 'assignment_turned_in',
      texte: 'Toutes les séances sont faites. Le bilan final reprend le précédent : corrigez seulement ce qui a changé.',
      bouton: 'Faire le bilan final', agir: () => { this.changerOnglet('bilans'); this.ouvrirBilan(); }};
    if (c.restantes <= 0 && this.peutGerer) return {numero: 5, titre: 'Clôturez la prise en charge', icone: 'task_alt',
      texte: 'Évaluez les objectifs, notez l’état du patient et le programme à faire à la maison : le compte rendu pour le médecin est prêt juste après.',
      bouton: 'Fin de prise en charge', agir: () => this.ouvrirSortie()};
    return null;
  }

  get montantValide(): boolean {
    return this.montant !== null && Number.isSafeInteger(this.montant) && this.montant > 0
      && this.montant <= (this.dossier?.facturation.encaissable ?? 0);
  }

  get monnaie(): number | null {
    return this.mode === 'ESPECES' && this.remis !== null && this.montant !== null ? this.remis - this.montant : null;
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { this.introuvable = true; return; }
    this.service.therapeutes().subscribe({next: t => this.therapeutes = t, error: () => undefined});
    this.service.references().subscribe({next: r => this.references = r, error: () => undefined});
    this.service.dossier(id).subscribe({
      next: d => {
        this.dossier = d;
        if (d.prescriptionId) this.service.prescriptionsDuPatient(d.patient.id).subscribe({
          next: l => this.techniquesPrescrites = l.find(p => p.id === d.prescriptionId)?.techniques ?? [], error: () => undefined});
        const params = this.route.snapshot.queryParamMap;
        const seance = d.seances.find(s => s.id === Number(params.get('seance')));
        if (seance?.statut === 'PLANIFIEE' && this.peutSaisir) this.ouvrirRealisation(seance);
        else if (params.get('encaisser') && this.peutEncaisser) { void this.router.navigate(['/caisse'], {queryParams: {patient: d.patient.id}}); return; }
        else if (params.get('nouveau')) this.confirmation = 'Programme ouvert. Faites le bilan initial puis planifiez les séances.';
        if (params.keys.length) this.router.navigate([], {queryParams: {}, replaceUrl: true});
      },
      error: e => { this.introuvable = true; this.erreur = e.status === 404 ? 'Ce programme n’existe pas.' : 'Impossible de charger le programme.'; },
    });
  }

  changerOnglet(o: Onglet): void { this.onglet = o; this.confirmation = ''; this.erreur = ''; }

  // ------------------------------------------------------------ Planification

  ouvrirSerie(): void {
    const d = this.dossier!;
    const parSemaine = d.seancesParSemaine ?? 3;
    const defaut: Jour[][] = [[], ['MONDAY'], ['MONDAY', 'THURSDAY'], ['MONDAY', 'WEDNESDAY', 'FRIDAY'], ['MONDAY', 'TUESDAY', 'THURSDAY', 'FRIDAY'],
      ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']];
    this.serie = {aPartirDu: this.jour, jours: defaut[Math.min(parSemaine, 5)] ?? [], heure: '08:00', nombre: null, therapeuteId: d.therapeuteId};
    this.ouvrir('serie');
  }

  basculerJour(j: Jour): void {
    this.serie.jours = this.serie.jours.includes(j) ? this.serie.jours.filter(x => x !== j) : [...this.serie.jours, j];
  }

  enregistrerSerie(): void {
    if (!this.serieValide) return;
    const nombre = this.apercuSerie.length;
    this.executer(this.service.serie(this.dossier!.id, {...this.serie, therapeuteId: this.serie.therapeuteId}),
      `${nombre} séance(s) planifiée(s).`, 'seances');
  }

  ouvrirSeance(): void {
    this.seance = {date: this.jour, heure: '08:00', dureeMinutes: null, therapeuteId: this.dossier!.therapeuteId};
    this.ouvrir('seance');
  }

  enregistrerSeance(): void {
    const s = this.seance;
    if (!s.date || !s.heure) return;
    this.executer(this.service.planifier(this.dossier!.id, {debut: `${s.date}T${s.heure}:00`, dureeMinutes: s.dureeMinutes,
      therapeuteId: s.therapeuteId}), 'Séance planifiée.', 'seances');
  }

  ouvrirDeplacement(s: Seance): void {
    this.cible = s;
    this.seance = {date: s.debut.slice(0, 10), heure: s.debut.slice(11, 16), dureeMinutes: s.dureeMinutes, therapeuteId: s.therapeuteId};
    this.ouvrir('deplacer');
  }

  enregistrerDeplacement(): void {
    const s = this.seance;
    if (!this.cible || !s.date || !s.heure) return;
    this.executer(this.service.deplacer(this.cible.id, {debut: `${s.date}T${s.heure}:00`, dureeMinutes: s.dureeMinutes,
      therapeuteId: s.therapeuteId}), 'Séance déplacée.', 'seances');
  }

  // ------------------------------------------------------------ Séance faite, absence, annulation

  ouvrirRealisation(s: Seance): void {
    this.cible = s;
    const derniere = [...this.faites].reverse()[0];
    // 1re séance : les techniques demandées par le médecin et la douleur notée au bilan sont déjà cochées.
    const eva = [...(this.dossier?.bilans ?? [])].reverse().find(b => b.mesures['EVA'] !== undefined)?.mesures['EVA'] ?? null;
    this.realisation = {techniques: derniere ? [...derniere.techniques] : [...this.techniquesPrescrites],
      douleurAvant: derniere?.douleurApres ?? eva, douleurApres: null,
      observations: '', exercicesDomicile: derniere?.exercicesDomicile ?? ''};
    this.ouvrir('realiser');
  }

  basculerTechnique(t: Technique): void {
    const liste = this.realisation.techniques;
    this.realisation.techniques = liste.includes(t) ? liste.filter(x => x !== t) : [...liste, t];
  }

  enregistrerRealisation(): void {
    if (!this.cible || !this.realisationValide) return;
    const r = this.realisation;
    this.executer(this.service.realiser(this.cible.id, {...r, observations: r.observations.trim() || null,
      exercicesDomicile: r.exercicesDomicile.trim() || null}), `Séance ${this.cible.numero} enregistrée comme faite.`, 'seances');
  }

  absence(s: Seance): void {
    this.confirmations.confirmer({titre: `Patient absent à la séance ${s.numero} ?`, bouton: 'Noter l’absence', icone: 'event_busy',
      texte: 'La séance n’est pas facturée et ne compte pas dans les séances faites. Pensez à replanifier.'}).subscribe(ok => {
      if (ok) this.executer(this.service.absence(s.id, null), 'Absence notée. Planifiez une séance de remplacement.', 'seances');
    });
  }

  annuler(s: Seance): void {
    const faite = s.statut === 'REALISEE';
    this.confirmations.motif({titre: faite ? `Annuler la séance ${s.numero} déjà faite ?` : 'Annuler cette séance ?', danger: true,
      bouton: 'Annuler la séance', icone: 'event_busy', motif: faite ? 'Motif de l’annulation' : 'Motif (patient empêché, kiné absent…)',
      texte: faite ? 'La séance ne sera plus facturée ; ce qui a déjà été payé reste au crédit du patient. L’annulation reste tracée.'
        : 'Le créneau est libéré. La séance reste visible, barrée.'}).subscribe(motif => {
      if (motif?.trim()) this.executer(this.service.annuler(s.id, motif.trim()), 'Séance annulée.', 'seances');
    });
  }

  // ------------------------------------------------------------ Bilans

  bilanVide(type: TypeBilan): FicheBilan {
    return {type, testFonctionnel: null, commentaire: null, mesures: {}, cotations: [], synthese: null, attentesPatient: null};
  }

  ouvrirBilan(): void {
    const d = this.dossier!;
    const type: TypeBilan = !this.aBilanInitial ? 'INITIAL' : d.compteurs.restantes <= 1 && !this.aBilanFinal ? 'FINAL' : 'INTERMEDIAIRE';
    this.bilan = this.bilanVide(type);
    // Le nouveau bilan reprend les mesures et la CIF du précédent : le kiné n'a qu'à corriger ce qui a changé.
    const precedent = d.bilans[d.bilans.length - 1];
    if (precedent) {
      this.bilan.mesures = {...precedent.mesures};
      this.bilan.cotations = precedent.cotations.map(c => ({...c}));
      this.bilan.attentesPatient = precedent.attentesPatient;
    }
    this.bilanEdite = null;
    this.ouvrir('bilan');
  }

  corrigerBilan(b: Bilan): void {
    this.bilan = {type: b.type, testFonctionnel: b.testFonctionnel, commentaire: b.commentaire, mesures: {...b.mesures},
      cotations: b.cotations.map(c => ({...c})), synthese: b.synthese, attentesPatient: b.attentesPatient};
    this.bilanEdite = b.id;
    this.ouvrir('bilan');
  }

  enregistrerBilan(): void {
    if (!this.bilanValide) return;
    const b = this.bilan;
    const fiche: FicheBilan = {...b, testFonctionnel: b.testFonctionnel?.trim() || null, commentaire: b.commentaire?.trim() || null,
      synthese: b.synthese?.trim() || null, attentesPatient: b.attentesPatient?.trim() || null};
    const requete = this.bilanEdite ? this.service.modifierBilan(this.bilanEdite, fiche) : this.service.bilan(this.dossier!.id, fiche);
    this.executer(requete, `${this.bilansLibelles[b.type]} ${this.bilanEdite ? 'corrigé' : 'enregistré'}.`, 'bilans');
  }

  peutTypeBilan(t: TypeBilan): boolean {
    if (this.bilanEdite) return t === this.bilan.type;
    return t === 'INTERMEDIAIRE' || !this.dossier?.bilans.some(b => b.type === t);
  }

  // ------------------------------------------------------------ Objectifs (CIF + GAS)

  objectifVide(): FicheObjectif {
    return {libelle: '', codeCif: null, qualificatifInitial: null, qualificatifCible: null, horizon: 'COURT_TERME', echeance: this.echeanceProposee('COURT_TERME')};
  }

  get objectifsEnCours(): Objectif[] { return (this.dossier?.objectifsSuivis ?? []).filter(o => o.statut === 'EN_COURS'); }

  /** Catégories CIF cotées au dernier bilan : elles servent de point de départ aux objectifs. */
  get categoriesCotees(): {code: string; libelle: string; qualificatif: number}[] {
    const dernier = this.dossier?.bilans[this.dossier.bilans.length - 1];
    const cif = this.references?.cif ?? [];
    return (dernier?.cotations ?? []).filter(c => c.qualificatif <= 4 && c.qualificatif > 0)
      .map(c => ({code: c.code, libelle: cif.find(x => x.code === c.code)?.libelle ?? c.code, qualificatif: c.qualificatif}));
  }

  /** Échéance proposée selon l’horizon : 3 semaines (court), 6 semaines (moyen), 3 mois (long). Le kiné peut la changer. */
  echeanceProposee(h: FicheObjectif['horizon']): string | null {
    const jours = h === 'COURT_TERME' ? 21 : h === 'MOYEN_TERME' ? 42 : h === 'LONG_TERME' ? 90 : 0;
    if (!jours) return null;
    const d = new Date(`${aujourdhui()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + jours);
    return d.toISOString().slice(0, 10);
  }

  proposerEcheance(): void {
    if (this.objectifEdite === null) this.objectif.echeance = this.echeanceProposee(this.objectif.horizon);
  }

  ouvrirObjectif(o?: Objectif): void {
    this.objectifEdite = o?.id ?? null;
    this.objectif = o ? {libelle: o.libelle, codeCif: o.codeCif, qualificatifInitial: o.qualificatifInitial, qualificatifCible: o.qualificatifCible,
      horizon: o.horizon, echeance: o.echeance} : this.objectifVide();
    this.ouvrir('objectif');
  }

  choisirCategorie(code: string | null): void {
    this.objectif.codeCif = code;
    const c = this.categoriesCotees.find(x => x.code === code);
    if (c) {
      this.objectif.qualificatifInitial = c.qualificatif;
      this.objectif.qualificatifCible = Math.max(0, c.qualificatif - 1);
      if (!this.objectif.libelle.trim()) this.objectif.libelle = c.libelle;
    }
  }

  get objectifValide(): boolean {
    const o = this.objectif;
    return o.libelle.trim().length >= 3 && (!o.echeance || o.echeance >= this.jour)
      && (o.qualificatifCible === null || o.qualificatifInitial === null || o.qualificatifCible <= o.qualificatifInitial
        || !!o.codeCif?.startsWith('e'));
  }

  enregistrerObjectif(): void {
    if (!this.objectifValide) return;
    const fiche = {...this.objectif, libelle: this.objectif.libelle.trim()};
    const requete = this.objectifEdite ? this.service.modifierObjectif(this.objectifEdite, fiche)
      : this.service.ajouterObjectif(this.dossier!.id, fiche);
    this.executer(requete, this.objectifEdite ? 'Objectif modifié.' : 'Objectif ajouté.', 'objectifs');
  }

  ouvrirEvaluation(o: Objectif): void {
    this.cibleObjectif = o;
    this.evaluation = {gas: null, qualificatifAtteint: null, commentaire: ''};
    this.ouvrir('evaluer');
  }

  enregistrerEvaluation(): void {
    if (!this.cibleObjectif || this.evaluation.gas === null) return;
    const e = this.evaluation;
    this.executer(this.service.evaluerObjectif(this.cibleObjectif.id, {gas: e.gas, qualificatifAtteint: e.qualificatifAtteint,
      commentaire: e.commentaire.trim() || null}), 'Objectif évalué.', 'objectifs');
  }

  abandonnerObjectif(o: Objectif): void {
    this.confirmations.motif({titre: 'Abandonner cet objectif ?', bouton: 'Abandonner', icone: 'flag', motif: 'Pourquoi ?',
      texte: `« ${o.libelle} » ne sera plus suivi ni compté dans le taux d’atteinte.`}).subscribe(motif => {
      if (motif?.trim()) this.executer(this.service.evaluerObjectif(o.id, {abandon: true, commentaire: motif.trim()}), 'Objectif abandonné.', 'objectifs');
    });
  }

  rouvrirObjectif(o: Objectif): void {
    this.executer(this.service.evaluerObjectif(o.id, {rouvrir: true}), 'Objectif remis en cours.', 'objectifs');
  }

  libelleGas(v: number | null): string {
    return this.references?.gas.find(g => g.valeur === v)?.libelle ?? '';
  }

  // ------------------------------------------------------------ Fin de prise en charge

  get motifSortie() { return this.references?.motifsSortie.find(m => m.code === this.sortie.motif); }

  /** Ce qui manque avant une sortie « normale » (bilan final, objectifs évalués, séances renseignées). */
  get manquesSortie(): string[] {
    const d = this.dossier;
    if (!d || !this.motifSortie?.bilanFinalExige) return [];
    const manques: string[] = [];
    if (!this.aBilanFinal) manques.push('faire le bilan final');
    const enCours = this.objectifsEnCours.length;
    if (enCours) manques.push(`évaluer ${enCours} objectif(s) encore en cours`);
    const aRenseigner = d.seances.filter(s => this.aRenseigner(s)).length;
    if (aRenseigner) manques.push(`renseigner ${aRenseigner} séance(s) passée(s)`);
    return manques;
  }

  ouvrirSortie(): void {
    const d = this.dossier!;
    const e = d.evolution;
    const etat = e.progres > e.reculs ? 'AMELIORE' : e.reculs > e.progres ? 'AGGRAVE' : null;
    this.sortie = {motif: d.objectifsSuivis.length && d.objectifsSuivis.every(o => o.statut === 'ATTEINT') ? 'OBJECTIFS_ATTEINTS' : null,
      etat, conclusion: d.conclusion ?? '', recommandations: '', programmeDomicile: '', orientation: ''};
    this.ouvrir('sortie');
  }

  get sortieValide(): boolean {
    const s = this.sortie;
    return !!s.motif && (!!s.etat || s.motif === 'DECES') && !this.manquesSortie.length && (!this.motifSortie?.bilanFinalExige || !!s.conclusion.trim())
      && (!['ORIENTATION', 'TRANSFERT'].includes(s.motif) || !!s.orientation.trim());
  }

  enregistrerSortie(): void {
    if (!this.sortieValide) return;
    const s = this.sortie;
    this.executer(this.service.sortie(this.dossier!.id, {...s, conclusion: s.conclusion.trim(), recommandations: s.recommandations.trim(),
      programmeDomicile: s.programmeDomicile.trim(), orientation: s.orientation.trim()}),
      'Fin de prise en charge enregistrée. Le compte rendu pour le prescripteur est prêt.', 'bilans');
  }

  /** Écart entre le premier et le dernier bilan, pour une mesure donnée. */
  evolution(cle: 'douleur' | 'amplitude' | 'force' | 'autonomie' | 'perimetreMarche'): {debut: number; fin: number} | null {
    const valeurs = (this.dossier?.bilans ?? []).map(b => b[cle]).filter((v): v is number => v !== null);
    return valeurs.length >= 2 ? {debut: valeurs[0], fin: valeurs[valeurs.length - 1]} : null;
  }

  // ------------------------------------------------------------ Programme

  ouvrirModification(): void {
    const d = this.dossier!;
    this.edition = {specialite: d.specialite, indication: d.indication, zone: d.zone, prescripteur: d.prescripteur,
      prescriptionRecue: d.prescriptionRecue, datePrescription: d.datePrescription, therapeuteId: d.therapeuteId, objectifs: d.objectifs,
      seancesPrevues: d.compteurs.prevues, seancesParSemaine: d.seancesParSemaine, dureeSeanceMinutes: d.dureeSeanceMinutes,
      tarifSeance: d.facturation.tarifSeance, facturation: d.facturation.mode, montantForfait: d.facturation.forfait, dateDebut: d.dateDebut,
      diagnosticCode: d.diagnosticCode, cote: d.cote, precautions: d.precautions};
    this.ouvrir('modifier');
  }

  get editionValide(): boolean { return !!this.edition && ficheProgrammeValide(this.edition); }

  enregistrerModification(): void {
    if (!this.editionValide) return;
    this.executer(this.service.modifier(this.dossier!.id, ficheProgrammeNettoyee(this.edition)), 'Programme mis à jour.');
  }

  ouvrirStatut(statut: StatutProgramme): void {
    if (statut === 'TERMINE') { this.ouvrirSortie(); return; }
    this.changement = {statut, motif: '', conclusion: this.dossier?.conclusion ?? ''};
    if (statut === 'EN_COURS') {
      this.executer(this.service.statut(this.dossier!.id, 'EN_COURS', null, null), 'Programme repris. Replanifiez les séances.');
      return;
    }
    this.ouvrir('statut');
  }

  get statutValide(): boolean {
    return this.changement.statut === 'TERMINE' || !!this.changement.motif.trim();
  }

  enregistrerStatut(): void {
    if (!this.statutValide) return;
    const c = this.changement;
    const messages: Record<StatutProgramme, string> = {EN_COURS: '', SUSPENDU: 'Programme suspendu ; les séances à venir sont annulées.',
      TERMINE: 'Programme terminé. Le compte rendu est prêt à imprimer.', ABANDONNE: 'Programme clos comme abandonné.'};
    this.executer(this.service.statut(this.dossier!.id, c.statut, c.motif.trim() || null, c.conclusion.trim() || null), messages[c.statut]);
  }

  // ------------------------------------------------------------ Caisse

  ouvrirEncaissement(): void {
    const f = this.dossier!.facturation;
    this.montant = f.reste > 0 ? f.reste : f.mode === 'A_LA_SEANCE' && f.tarifSeance ? Math.min(f.tarifSeance, f.encaissable) : f.encaissable;
    this.mode = 'ESPECES';
    this.referenceExterne = '';
    this.remis = null;
    this.referencePaiement = crypto.randomUUID();
    this.ouvrir('encaissement');
  }

  encaisser(): void {
    if (!this.montantValide || !this.montant) return;
    this.referencePaiement ??= crypto.randomUUID();
    const montant = this.montant;
    this.executer(this.service.encaisser(this.dossier!.id, {montant, mode: this.mode, reference: this.referencePaiement,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim() || null}), `Règlement de ${this.fcfa(montant)} enregistré.`,
      'caisse', () => this.referencePaiement = undefined);
  }

  annulerReglement(r: Recu): void {
    this.confirmations.motif({titre: `Annuler le règlement de ${this.fcfa(r.montant)} ?`, bouton: 'Annuler le règlement', danger: true,
      icone: 'undo', motif: 'Motif de l’annulation',
      texte: `${this.fcfa(r.montant)} en ${this.modes[r.mode].toLowerCase()} seront retirés de l’encaissé. L’annulation reste tracée.`})
      .subscribe(motif => {
        if (motif?.trim()) this.executer(this.service.annulerReglement(this.dossier!.id, r.id, motif.trim()), 'Règlement annulé.', 'caisse');
      });
  }

  // ------------------------------------------------------------ Outils

  /** Une séance passée encore « planifiée » doit être renseignée. */
  aRenseigner(s: Seance): boolean { return s.statut === 'PLANIFIEE' && s.debut.slice(0, 10) <= this.jour; }

  dateCourte(iso: string): string {
    return new Date(iso).toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'});
  }

  futur(s: Seance): boolean { return s.debut.slice(0, 10) > this.jour; }

  nomBilan(b: Bilan): string { return this.bilansLibelles[b.type]; }

  objetCompte(o: Record<string, unknown>): number { return Object.keys(o).length; }

  horizonLibelle(h: Horizon): string { return libellesHorizons[h]; }

  fcfa(n: number): string { return `${n.toLocaleString('fr-FR')} FCFA`; }

  compteRendu(): void { this.router.navigate(['/reeducation/programmes', this.dossier!.id, 'compte-rendu']); }

  fermer(): void { if (!this.occupe) this.modale = null; }

  private ouvrir(m: NonNullable<Modale>): void { this.erreur = ''; this.confirmation = ''; this.modale = m; }

  private executer(requete: Observable<DossierProgramme>, message: string, onglet?: Onglet, apres?: () => void): void {
    if (this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    requete.subscribe({
      next: d => {
        this.occupe = false;
        if (estGardee(d)) { this.modale = null; this.confirmation = GARDEE; apres?.(); return; }
        this.dossier = d;
        this.modale = null;
        if (onglet) this.onglet = onglet;
        this.confirmation = message;
        apres?.();
      },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'L’opération n’a pas pu être enregistrée.'); },
    });
  }
}
