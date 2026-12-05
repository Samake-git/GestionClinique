import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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
}
export interface Recu {
  id: number; montant: number; mode: ModeReglement; datePaiement: string; caissierId: number | null; referenceExterne: string | null;
  annuleLe: string | null; annulePar: number | null; motifAnnulation: string | null;
}
export interface VueFacturation {
  mode: Facturation; tarifSeance: number; forfait: number | null; totalPrevu: number; du: number; encaisse: number; reste: number;
  avance: number; encaissable: number; paiements: Recu[];
}
export interface DossierProgramme {
  id: number; patient: PatientReeducation; specialite: Specialite; specialiteLibelle: string; indication: string; zone: string | null;
  prescripteur: string | null; prescriptionRecue: boolean; datePrescription: string | null; therapeuteId: number | null;
  therapeuteNom: string | null; objectifs: string | null; seancesParSemaine: number | null; dureeSeanceMinutes: number;
  statut: StatutProgramme; dateDebut: string | null; dateFin: string | null; motifStatut: string | null; conclusion: string | null;
  compteurs: Compteurs; facturation: VueFacturation; seances: Seance[]; bilans: Bilan[]; alertes: Alerte[]; prochaineSeance: string | null;
  creeLe: string;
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
  montantForfait: number | null; dateDebut: string | null;
}
export interface FicheSeance { debut: string; dureeMinutes?: number | null; therapeuteId?: number | null; }
export interface Planification {
  aPartirDu: string; jours: Jour[]; heure: string; nombre: number | null; dureeMinutes?: number | null; therapeuteId?: number | null;
}
export interface Realisation {
  techniques: Technique[]; douleurAvant: number | null; douleurApres: number | null; observations: string | null; exercicesDomicile: string | null;
}
export interface FicheBilan {
  type: TypeBilan; douleur: number | null; amplitude: number | null; force: number | null; autonomie: number | null;
  perimetreMarche: number | null; testFonctionnel: string | null; commentaire: string | null;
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
export const libellesBilans: Record<TypeBilan, string> = {INITIAL: 'Bilan initial', INTERMEDIAIRE: 'Bilan intermédiaire', FINAL: 'Bilan final'};
export const libellesJours: [Jour, string][] = [
  ['MONDAY', 'Lun'], ['TUESDAY', 'Mar'], ['WEDNESDAY', 'Mer'], ['THURSDAY', 'Jeu'], ['FRIDAY', 'Ven'], ['SATURDAY', 'Sam'], ['SUNDAY', 'Dim'],
];

/** Date du jour à Bamako (UTC+0) au format AAAA-MM-JJ. */
export function aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

/** Message d'erreur lisible renvoyé par le serveur. */
export function messageErreur(e: {status?: number; error?: {detail?: unknown}}, defaut: string): string {
  if (e.status === 403) return 'Votre compte ne permet pas cette opération.';
  return typeof e.error?.detail === 'string' ? e.error.detail : defaut;
}

@Injectable({providedIn: 'root'})
export class ReeducationService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/reeducation';

  tableau() { return this.http.get<TableauReeducation>(`${this.base}/tableau`, this.options()); }
  therapeutes() { return this.http.get<Therapeute[]>(`${this.base}/therapeutes`, this.options()); }
  planning(jour: string, therapeute: number | null) {
    const params: Record<string, string> = {jour};
    if (therapeute) params['therapeute'] = String(therapeute);
    return this.http.get<SeanceDuJour[]>(`${this.base}/planning`, {...this.options(), params});
  }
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
    return {headers: {Authorization: `Bearer ${localStorage.getItem('jwt')}`}};
  }
}
