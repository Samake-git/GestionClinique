import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { ModeReglement } from './caisse.service';

export type Specialite = 'ORTHOPEDIQUE' | 'NEUROLOGIQUE' | 'RHUMATOLOGIQUE' | 'RESPIRATOIRE' | 'PEDIATRIQUE' | 'SPORTIVE' | 'GERIATRIQUE'
  | 'POST_OPERATOIRE' | 'PERINEALE' | 'AUTRE';
export type Technique = 'MASSAGE' | 'MOBILISATION' | 'RENFORCEMENT' | 'ETIREMENTS' | 'REEDUCATION_MARCHE' | 'EQUILIBRE' | 'ELECTROTHERAPIE'
  | 'ULTRASONS' | 'ONDES_CHOC' | 'THERMOTHERAPIE' | 'CRYOTHERAPIE' | 'KINE_RESPIRATOIRE' | 'DRAINAGE_LYMPHATIQUE' | 'BALNEOTHERAPIE'
  | 'TAPING' | 'PERINEALE' | 'ERGOTHERAPIE' | 'ORTHOPHONIE' | 'PSYCHOMOTRICITE';
export type StatutProgramme = 'EN_COURS' | 'SUSPENDU' | 'TERMINE' | 'ABANDONNE';
export type StatutSeance = 'PLANIFIEE' | 'REALISEE' | 'ABSENT' | 'ANNULEE';
export type Facturation = 'A_LA_SEANCE' | 'FORFAIT';
export type TypeBilan = 'INITIAL' | 'INTERMEDIAIRE' | 'FINAL';
export type Niveau = 'DANGER' | 'ATTENTION' | 'INFO';
export type Jour = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type Cote = 'DROIT' | 'GAUCHE' | 'BILATERAL' | 'SANS_OBJET';
export type MotifSortie = 'OBJECTIFS_ATTEINTS' | 'GUERISON' | 'PLATEAU' | 'ORIENTATION' | 'TRANSFERT' | 'ABANDON' | 'DECES' | 'AUTRE';
export type EtatSortie = 'GUERI' | 'AMELIORE' | 'STATIONNAIRE' | 'AGGRAVE';
export type StatutObjectif = 'EN_COURS' | 'ATTEINT' | 'PARTIELLEMENT_ATTEINT' | 'NON_ATTEINT' | 'ABANDONNE';
export type Horizon = 'COURT_TERME' | 'MOYEN_TERME' | 'LONG_TERME';
export type Groupe = 'DOULEUR' | 'MOBILITE' | 'FORCE' | 'AUTONOMIE' | 'MARCHE' | 'RESPIRATOIRE' | 'GLOBAL';
export type Tendance = 'PROGRES' | 'STABLE' | 'RECUL' | 'UNIQUE';
export type Priorite = 'ROUTINE' | 'PRIORITAIRE';
export type StatutPrescription = 'EN_ATTENTE' | 'ACCUEILLIE' | 'REFUSEE' | 'ANNULEE';

export interface Libelle { code: string; libelle: string; }
export interface CategorieCif { code: string; libelle: string; composante: 'b' | 's' | 'd' | 'e'; readaptation: boolean; }
export interface Qualificatif { valeur: number; libelle: string; etendue: string; }
export interface Choix { valeur: number; libelle: string; }
export interface Mesure {
  code: string; libelle: string; groupe: Groupe; unite: string; min: number; max: number; sens: 'HAUSSE' | 'BAISSE';
  normale: number | null; seuil: number | null; aide: string; choix: Choix[];
}
export interface ReferencesReeducation {
  specialites: Libelle[]; techniques: Libelle[]; cotes: Libelle[]; cif: CategorieCif[]; qualificatifs: Qualificatif[]; groupes: Libelle[];
  mesures: Mesure[]; itemsBarthel: string[]; gas: Choix[]; motifsSortie: {code: MotifSortie; libelle: string; bilanFinalExige: boolean}[];
  etatsSortie: Libelle[]; statutsObjectif: Libelle[];
}
export interface CotationCif { code: string; qualificatif: number; facilitateur: boolean | null; note: string | null; }
export interface Objectif {
  id: number; libelle: string; codeCif: string | null; libelleCif: string | null; qualificatifInitial: number | null;
  qualificatifCible: number | null; horizon: Horizon | null; echeance: string | null; statut: StatutObjectif; statutLibelle: string;
  gas: number | null; qualificatifAtteint: number | null; evalueLe: string | null; commentaire: string | null; echu: boolean;
}
export interface PointEvolution { bilanId: number; type: TypeBilan; date: string; valeur: number; }
export interface LigneMesure {
  code: string; libelle: string; groupe: Groupe; groupeLibelle: string; unite: string; sens: 'HAUSSE' | 'BAISSE'; normale: number | null;
  initiale: number; actuelle: number; ecart: number; tendance: Tendance; pourcentNormale: number | null; aRisque: boolean;
  lecture: string | null; points: PointEvolution[];
}
export interface LigneCif {
  code: string; libelle: string; composante: string; readaptation: boolean; initial: number; actuel: number; facilitateur: boolean | null;
  tendance: Tendance;
}
export interface Evolution {
  mesures: LigneMesure[]; cif: LigneCif[];
  objectifs: {total: number; evalues: number; atteints: number; partiels: number; nonAtteints: number; tauxAtteinte: number | null; scoreT: number | null};
  barthelInitial: number | null; barthelActuel: number | null; douleurInitiale: number | null; douleurActuelle: number | null;
  progres: number; reculs: number;
}
export interface Sortie {
  motif: MotifSortie; motifLibelle: string; etat: EtatSortie | null; etatLibelle: string | null; recommandations: string | null;
  programmeDomicile: string | null; orientation: string | null;
}
export interface Prescription {
  id: number; patient: PatientReeducation; consultationId: number | null; consultationNumero?: number; prescripteur: string | null; specialite: Specialite;
  specialiteLibelle: string; diagnosticCode: string | null; diagnosticLibelle: string | null; indication: string; zone: string | null;
  cote: Cote | null; seances: number | null; seancesParSemaine: number | null; techniques: Technique[]; objectifs: string | null;
  precautions: string | null; priorite: Priorite; statut: StatutPrescription; programmeId: number | null; motifRefus: string | null;
  creeLe: string; traiteeLe: string | null; heuresAttente: number;
}
export interface FichePrescription {
  patientId: number; consultationId: number | null; consultationNumero?: number; specialite: Specialite; diagnosticCode: string | null; indication: string;
  zone: string | null; cote: Cote | null; seances: number | null; seancesParSemaine: number | null; techniques: Technique[];
  objectifs: string | null; precautions: string | null; priorite: Priorite;
}
export interface Pilotage {
  du: string; au: string; programmesOuverts: number; programmesClos: number; tauxAmeliores: number | null; tauxObjectifsAtteints: number | null;
  objectifsEvalues: number; gainBarthelMoyen: number | null; patientsBarthel: number; baisseDouleurMoyenne: number | null;
  patientsDouleur: number; dureeMoyenneJours: number | null; seancesMoyennes: number | null; tauxBilanFinal: number | null;
  tauxPresence: number | null; seancesFaites: number; prescriptionsEnAttente: number; delaiAccueilJours: number | null;
  motifsSortie: Record<string, number>; etatsSortie: Record<string, number>; specialites: Record<string, number>;
}
export interface FicheObjectif {
  libelle: string; codeCif: string | null; qualificatifInitial: number | null; qualificatifCible: number | null; horizon: Horizon | null;
  echeance: string | null;
}
export interface FicheSortie {
  motif: MotifSortie | null; etat: EtatSortie | null; conclusion: string; recommandations: string; programmeDomicile: string; orientation: string;
}

export interface Alerte { niveau: Niveau; message: string; }
export interface PatientReeducation { id: number; nom: string; numeroDossier: string | null; age: number | null; sexe: string | null; telephone: string | null; }
export interface Compteurs { prevues: number; realisees: number; planifiees: number; absents: number; annulees: number; restantes: number; aPlanifier: number; }
export interface Therapeute { id: number; nom: string; role: string; }
export interface Seance {
  id: number; numero: number; debut: string; dureeMinutes: number; therapeuteId: number | null; therapeuteNom: string | null;
  statut: StatutSeance; techniques: Technique[]; douleurAvant: number | null; douleurApres: number | null; observations: string | null;
  exercicesDomicile: string | null; montant: number; motif: string | null; realiseeLe: string | null;
}
export interface Bilan {
  id: number; type: TypeBilan; faitLe: string; auteur: string | null; douleur: number | null; amplitude: number | null; force: number | null;
  autonomie: number | null; perimetreMarche: number | null; testFonctionnel: string | null; commentaire: string | null;
  mesures: Record<string, number>; cotations: CotationCif[]; synthese: string | null; attentesPatient: string | null;
  modifieLe: string | null; barthel: number | null;
}
export interface Recu {
  id: number; numero?: number; montant: number; mode: ModeReglement; datePaiement: string; caissierId: number | null; caissierAffiche?: string; referenceExterne: string | null;
  annuleLe: string | null; annulePar: number | null; motifAnnulation: string | null;
}
export interface VueFacturation {
  mode: Facturation; tarifSeance: number; forfait: number | null; totalPrevu: number; du: number; encaisse: number; reste: number;
  avance: number; encaissable: number; paiements: Recu[];
}
export interface DossierProgramme {
  id: number; numero?: number; patient: PatientReeducation; specialite: Specialite; specialiteLibelle: string; indication: string; zone: string | null;
  prescripteur: string | null; prescriptionRecue: boolean; datePrescription: string | null; therapeuteId: number | null;
  therapeuteNom: string | null; objectifs: string | null; seancesParSemaine: number | null; dureeSeanceMinutes: number;
  statut: StatutProgramme; dateDebut: string | null; dateFin: string | null; motifStatut: string | null; conclusion: string | null;
  compteurs: Compteurs; facturation: VueFacturation; seances: Seance[]; bilans: Bilan[]; alertes: Alerte[]; prochaineSeance: string | null;
  creeLe: string; diagnosticCode: string | null; diagnosticLibelle: string | null; cote: Cote | null; coteLibelle: string | null;
  precautions: string | null; prescriptionId: number | null; sortie: Sortie | null; objectifsSuivis: Objectif[]; evolution: Evolution;
  assiduite: number | null;
}
export interface ResumeProgramme {
  id: number; patient: PatientReeducation; specialite: Specialite; indication: string; therapeuteNom: string | null; statut: StatutProgramme;
  dateDebut: string | null; compteurs: Compteurs; reste: number; prochaineSeance: string | null; douleurInitiale: number | null;
  douleurActuelle: number | null; alertes: Alerte[];
}
export interface SeanceDuJour {
  id: number; programmeId: number; patient: PatientReeducation; indication: string; specialite: Specialite; debut: string;
  dureeMinutes: number; therapeuteId: number | null; therapeuteNom: string | null; statut: StatutSeance; numero: number; prevues: number;
  statutProgramme: StatutProgramme;
}
export interface TableauReeducation {
  jour: string;
  indicateurs: {programmesEnCours: number; seancesDuJour: number; realiseesDuJour: number; absentsDuJour: number; realiseesDuMois: number;
    tauxPresence: number | null; encaisseDuMois: number; resteAPayer: number};
  aujourdhui: SeanceDuJour[]; aSuivre: ResumeProgramme[]; charges: {therapeute: string; seances: number; realisees: number}[];
}
export interface ListeProgrammes { contenu: ResumeProgramme[]; page: number; pages: number; total: number; }
export interface FicheProgramme {
  patientId?: number; specialite: Specialite; indication: string; zone: string | null; prescripteur: string | null; prescriptionRecue: boolean;
  datePrescription: string | null; therapeuteId: number | null; objectifs: string | null; seancesPrevues: number | null;
  seancesParSemaine: number | null; dureeSeanceMinutes: number | null; tarifSeance: number | null; facturation: Facturation;
  montantForfait: number | null; dateDebut: string | null; diagnosticCode?: string | null; cote?: Cote | null; precautions?: string | null;
}
export interface FicheSeance { debut: string; dureeMinutes?: number | null; therapeuteId?: number | null; }
export interface Planification {
  aPartirDu: string; jours: Jour[]; heure: string; nombre: number | null; dureeMinutes?: number | null; therapeuteId?: number | null;
}
export interface Realisation {
  techniques: Technique[]; douleurAvant: number | null; douleurApres: number | null; observations: string | null; exercicesDomicile: string | null;
}
export interface FicheBilan {
  type: TypeBilan; douleur?: number | null; amplitude?: number | null; force?: number | null; autonomie?: number | null;
  perimetreMarche?: number | null; testFonctionnel: string | null; commentaire: string | null;
  mesures: Record<string, number>; cotations: CotationCif[]; synthese: string | null; attentesPatient: string | null;
}

export const libellesSpecialites: Record<Specialite, string> = {
  ORTHOPEDIQUE: 'Orthopédie et traumatologie', NEUROLOGIQUE: 'Neurologie (AVC, paralysies)', RHUMATOLOGIQUE: 'Rhumatologie (lombalgies, arthrose)',
  RESPIRATOIRE: 'Respiratoire', PEDIATRIQUE: 'Pédiatrie (retard moteur, IMC)', SPORTIVE: 'Sport', GERIATRIQUE: 'Gériatrie (chutes, autonomie)',
  POST_OPERATOIRE: 'Post-opératoire', PERINEALE: 'Périnéale (post-partum)', AUTRE: 'Autre',
};
export const libellesTechniques: Record<Technique, string> = {
  MASSAGE: 'Massage', MOBILISATION: 'Mobilisation articulaire', RENFORCEMENT: 'Renforcement musculaire', ETIREMENTS: 'Étirements',
  REEDUCATION_MARCHE: 'Rééducation à la marche', EQUILIBRE: 'Équilibre et proprioception', ELECTROTHERAPIE: 'Électrothérapie (TENS)',
  ULTRASONS: 'Ultrasons', ONDES_CHOC: 'Ondes de choc', THERMOTHERAPIE: 'Chaleur', CRYOTHERAPIE: 'Froid (glace)',
  KINE_RESPIRATOIRE: 'Kiné respiratoire', DRAINAGE_LYMPHATIQUE: 'Drainage lymphatique', BALNEOTHERAPIE: 'Balnéothérapie', TAPING: 'Taping',
  PERINEALE: 'Rééducation périnéale', ERGOTHERAPIE: 'Ergothérapie', ORTHOPHONIE: 'Orthophonie', PSYCHOMOTRICITE: 'Psychomotricité',
};
export const libellesStatutsProgramme: Record<StatutProgramme, string> = {
  EN_COURS: 'En cours', SUSPENDU: 'Suspendu', TERMINE: 'Terminé', ABANDONNE: 'Abandonné',
};
export const libellesStatutsSeance: Record<StatutSeance, string> = {
  PLANIFIEE: 'Planifiée', REALISEE: 'Faite', ABSENT: 'Absent', ANNULEE: 'Annulée',
};
export const libellesCotes: Record<Cote, string> = {DROIT: 'Droit', GAUCHE: 'Gauche', BILATERAL: 'Bilatéral', SANS_OBJET: 'Sans objet'};
export const libellesHorizons: Record<Horizon, string> = {COURT_TERME: 'Court terme', MOYEN_TERME: 'Moyen terme', LONG_TERME: 'Long terme'};
export const libellesComposantes: Record<string, string> = {
  b: 'Fonctions organiques', s: 'Structures anatomiques', d: 'Activités et participation', e: 'Facteurs environnementaux',
};
export const libellesBilans: Record<TypeBilan, string> = {INITIAL: 'Bilan initial', INTERMEDIAIRE: 'Bilan intermédiaire', FINAL: 'Bilan final'};
export const libellesJours: [Jour, string][] = [
  ['MONDAY', 'Lun'], ['TUESDAY', 'Mar'], ['WEDNESDAY', 'Mer'], ['THURSDAY', 'Jeu'], ['FRIDAY', 'Ven'], ['SATURDAY', 'Sam'], ['SUNDAY', 'Dim'],
];

/** Date du jour à Bamako (UTC+0) au format AAAA-MM-JJ. */
export function aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

/** Message d'erreur lisible renvoyé par le serveur. */
export function messageErreur(e: {status?: number; error?: {detail?: unknown}}, defaut: string): string {
  if (e.status === 0) return 'Hors connexion : cette action a besoin du réseau. Réessayez quand il revient.';
  if (e.status === 403) return 'Votre compte ne permet pas cette opération.';
  return typeof e.error?.detail === 'string' ? e.error.detail : defaut;
}

@Injectable({providedIn: 'root'})
export class ReeducationService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/reeducation';
  private referencesCache?: Observable<ReferencesReeducation>;

  /** Référentiels communs (CIF, échelles, motifs de sortie) : chargés une fois par session. */
  references(): Observable<ReferencesReeducation> {
    this.referencesCache ??= this.http.get<ReferencesReeducation>(`${this.base}/references`, this.options()).pipe(shareReplay(1));
    return this.referencesCache;
  }
  prescriptions() { return this.http.get<{enAttente: Prescription[]; traitees: Prescription[]}>(`${this.base}/prescriptions`, this.options()); }
  prescriptionsDuPatient(patientId: number) {
    return this.http.get<Prescription[]>(`${this.base}/patients/${patientId}/prescriptions`, this.options());
  }
  prescrire(fiche: FichePrescription) { return this.http.post<Prescription>(`${this.base}/prescriptions`, fiche, this.options()); }
  accueillir(id: number, fiche: Partial<FicheProgramme>) {
    return this.http.post<DossierProgramme>(`${this.base}/prescriptions/${id}/accueillir`, fiche, this.options());
  }
  refuser(id: number, motif: string) { return this.http.post<Prescription>(`${this.base}/prescriptions/${id}/refuser`, {motif}, this.options()); }
  annulerPrescription(id: number) { return this.http.post<Prescription>(`${this.base}/prescriptions/${id}/annuler`, {}, this.options()); }
  pilotage(du?: string, au?: string) {
    const params: Record<string, string> = {};
    if (du) params['du'] = du;
    if (au) params['au'] = au;
    return this.http.get<Pilotage>(`${this.base}/pilotage`, {...this.options(), params});
  }
  modifierBilan(id: number, fiche: FicheBilan) { return this.http.put<DossierProgramme>(`${this.base}/bilans/${id}`, fiche, this.options()); }
  ajouterObjectif(programme: number, fiche: FicheObjectif) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${programme}/objectifs`, fiche, this.options());
  }
  modifierObjectif(id: number, fiche: FicheObjectif) { return this.http.put<DossierProgramme>(`${this.base}/objectifs/${id}`, fiche, this.options()); }
  evaluerObjectif(id: number, fiche: {gas?: number | null; qualificatifAtteint?: number | null; commentaire?: string | null; abandon?: boolean; rouvrir?: boolean}) {
    return this.http.post<DossierProgramme>(`${this.base}/objectifs/${id}/evaluer`, fiche, this.options());
  }
  sortie(id: number, fiche: FicheSortie) { return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/sortie`, fiche, this.options()); }

  tableau() { return this.http.get<TableauReeducation>(`${this.base}/tableau`, this.options()); }
  therapeutes() { return this.http.get<Therapeute[]>(`${this.base}/therapeutes`, this.options()); }
  planning(jour: string, therapeute: number | null) {
    const params: Record<string, string> = {jour};
    if (therapeute) params['therapeute'] = String(therapeute);
    return this.http.get<SeanceDuJour[]>(`${this.base}/planning`, {...this.options(), params});
  }
  /** Caisse : patients qui doivent encore de l'argent (programme en cours ou terminé). */
  aRegler() { return this.http.get<ResumeProgramme[]>(`${this.base}/programmes/a-regler`, this.options()); }

  programmes(statut: StatutProgramme | null, q: string, page: number) {
    const params: Record<string, string> = {page: String(page)};
    if (statut) params['statut'] = statut;
    if (q.trim()) params['q'] = q.trim();
    return this.http.get<ListeProgrammes>(`${this.base}/programmes`, {...this.options(), params});
  }
  duPatient(patientId: number) { return this.http.get<ResumeProgramme[]>(`${this.base}/patients/${patientId}/programmes`, this.options()); }
  dossier(id: number) { return this.http.get<DossierProgramme>(`${this.base}/programmes/${id}`, this.options()); }
  ouvrir(fiche: FicheProgramme) { return this.http.post<DossierProgramme>(`${this.base}/programmes`, fiche, this.options()); }
  modifier(id: number, fiche: FicheProgramme) { return this.http.put<DossierProgramme>(`${this.base}/programmes/${id}`, fiche, this.options()); }
  statut(id: number, statut: StatutProgramme, motif: string | null, conclusion: string | null) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/statut`, {statut, motif, conclusion}, this.options());
  }
  bilan(id: number, fiche: FicheBilan) { return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/bilans`, fiche, this.options()); }
  planifier(id: number, fiche: FicheSeance) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/seances`, fiche, this.options());
  }
  serie(id: number, demande: Planification) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/seances/serie`, demande, this.options());
  }
  realiser(seance: number, fiche: Realisation) {
    return this.http.post<DossierProgramme>(`${this.base}/seances/${seance}/realiser`, fiche, this.options());
  }
  absence(seance: number, motif: string | null) {
    return this.http.post<DossierProgramme>(`${this.base}/seances/${seance}/absence`, {motif}, this.options());
  }
  annuler(seance: number, motif: string | null) {
    return this.http.post<DossierProgramme>(`${this.base}/seances/${seance}/annuler`, {motif}, this.options());
  }
  deplacer(seance: number, fiche: FicheSeance) {
    return this.http.post<DossierProgramme>(`${this.base}/seances/${seance}/deplacer`, fiche, this.options());
  }
  encaisser(id: number, reglement: {montant: number; mode: ModeReglement; reference: string; referenceExterne: string | null}) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/paiements`, reglement, this.options());
  }
  annulerReglement(id: number, reglement: number, motif: string) {
    return this.http.post<DossierProgramme>(`${this.base}/programmes/${id}/paiements/${reglement}/annuler`, {motif}, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
