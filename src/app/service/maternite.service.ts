import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type StatutGrossesse = 'EN_COURS' | 'ACCOUCHEE' | 'INTERROMPUE';
export type Niveau = 'DANGER' | 'ATTENTION' | 'INFO';
export type Risque = 'AGE_EXTREME' | 'GRANDE_MULTIPARE' | 'UTERUS_CICATRICIEL' | 'ANTECEDENT_MORT_NE' | 'ANTECEDENT_HEMORRAGIE' | 'HTA'
  | 'DIABETE' | 'DREPANOCYTOSE' | 'VIH' | 'GROSSESSE_MULTIPLE' | 'PETITE_TAILLE' | 'ANEMIE';
export type Presentation = 'CEPHALIQUE' | 'SIEGE' | 'TRANSVERSE' | 'INDETERMINEE';
export type Proteinurie = 'NEGATIVE' | 'TRACES' | 'UNE_CROIX' | 'DEUX_CROIX' | 'TROIS_CROIX';
export type ModeAccouchement = 'VOIE_BASSE' | 'VENTOUSE' | 'FORCEPS' | 'CESARIENNE';
export type Delivrance = 'DIRIGEE' | 'NATURELLE' | 'ARTIFICIELLE' | 'CESARIENNE';
export type Perinee = 'INTACT' | 'EPISIOTOMIE' | 'DECHIRURE_SIMPLE' | 'DECHIRURE_COMPLETE';
export type EtatMere = 'BON' | 'SURVEILLANCE' | 'TRANSFEREE' | 'DECEDEE';
export type Sexe = 'M' | 'F' | 'INDETERMINE';
export type Issue = 'VIVANT' | 'MORT_NE_FRAIS' | 'MORT_NE_MACERE' | 'DECEDE_NEONATAL';
export type Lochies = 'NORMALES' | 'ABONDANTES' | 'FETIDES';
export type Allaitement = 'EXCLUSIF' | 'MIXTE' | 'ARTIFICIEL' | 'DIFFICULTES';

export interface Alerte { niveau: Niveau; texte: string; }
export interface ResumeGrossesse {
  id: number; patientId: number; patiente: string | null; numeroDossier: string | null; age: number | null; telephone: string | null;
  statut: StatutGrossesse; termePrevu: string; ageGestationnel: number; gestite: number; parite: number; consultations: number;
  derniereConsultation: string | null; prochainRendezVous: string | null; risques: Risque[]; alertes: Alerte[]; finLe: string | null;
  modeAccouchement: ModeAccouchement | null; enfantsVivants: number;
}
export interface TableauMaternite {
  jour: string;
  indicateurs: {enCours: number; termeProche: number; aRisque: number; rendezVousDuJour: number; accouchementsDuMois: number;
    naissancesVivantes: number; cesariennesDuMois: number};
  enCours: ResumeGrossesse[]; recentes: ResumeGrossesse[];
}
export interface Cpn {
  id: number; numero: number; faiteLe: string; ageGestationnel: number; poids: number | null; tensionSystolique: number | null;
  tensionDiastolique: number | null; hauteurUterine: number | null; bruitsCoeur: number | null; mouvementsActifs: boolean | null;
  presentation: Presentation | null; oedemes: boolean | null; proteinurie: Proteinurie | null; hemoglobine: number | null;
  dosePaludisme: number | null; doseTetanos: number | null; ferAcideFolique: boolean; moustiquaire: boolean; deparasitage: boolean;
  examens: string | null; observations: string | null; prochainRendezVous: string | null; auteur: string | null;
  annuleLe: string | null; motifAnnulation: string | null;
}
export interface Enfant {
  id: number; rang: number; sexe: Sexe; issue: Issue; poids: number | null; taille: number | null; perimetreCranien: number | null;
  apgar1: number | null; apgar5: number | null; apgar10: number | null; reanimation: boolean; allaitementPrecoce: boolean;
  vitamineK: boolean; vaccinsNaissance: boolean; observations: string | null; patientId: number | null; patient: string | null;
  numeroDossier: string | null;
}
export interface VueAccouchement {
  id: number; survenuLe: string; ageGestationnel: number; mode: ModeAccouchement; presentation: Presentation | null;
  dureeTravail: number | null; delivrance: Delivrance | null; perteSanguine: number | null; perinee: Perinee | null; etatMere: EtatMere;
  complications: string | null; accoucheur: string | null; sejourId: number | null; enfants: Enfant[];
}
export interface Cpon {
  id: number; faiteLe: string; joursApres: number; tensionSystolique: number | null; tensionDiastolique: number | null;
  temperature: number | null; involutionNormale: boolean | null; lochies: Lochies | null; allaitement: Allaitement | null;
  planification: string | null; etatEnfant: string | null; observations: string | null; auteur: string | null;
}
export interface DossierGrossesse {
  id: number; patientId: number; patiente: string; numeroDossier: string | null; age: number | null; telephone: string | null;
  groupeSanguin: string | null; statut: StatutGrossesse; ddr: string | null; termePrevu: string; debut: string; ageGestationnel: number;
  gestite: number; parite: number; enfantsVivants: number; avortements: number; cesariennes: number; risques: Risque[];
  antecedents: string | null; finLe: string | null; motifInterruption: string | null; alertes: Alerte[]; consultations: Cpn[];
  accouchement: VueAccouchement | null; suites: Cpon[]; autresGrossesses: ResumeGrossesse[]; ouverteLe: string;
}
export interface FicheGrossesse {
  patientId?: number; ddr: string | null; termePrevu: string | null; gestite: number | null; parite: number | null;
  enfantsVivants: number | null; avortements: number | null; cesariennes: number | null; risques: Risque[]; antecedents: string | null;
}
export type FicheCpn = Partial<Omit<Cpn, 'id' | 'numero' | 'ageGestationnel' | 'auteur' | 'annuleLe' | 'motifAnnulation'>>;
export interface FicheEnfant {
  sexe: Sexe | null; issue: Issue; poids: number | null; taille: number | null; perimetreCranien: number | null; apgar1: number | null;
  apgar5: number | null; apgar10: number | null; reanimation: boolean; allaitementPrecoce: boolean; vitamineK: boolean;
  vaccinsNaissance: boolean; observations: string | null; creerDossier: boolean; prenom: string | null;
}
export interface FicheAccouchement {
  survenuLe: string; mode: ModeAccouchement | null; presentation: Presentation | null; dureeTravail: number | null;
  delivrance: Delivrance | null; perteSanguine: number | null; perinee: Perinee | null; etatMere: EtatMere; complications: string | null;
  accoucheur: string | null; sejourId: number | null; enfants: FicheEnfant[];
}
export type FicheCpon = Partial<Omit<Cpon, 'id' | 'joursApres' | 'auteur'>>;

export const libellesRisques: Record<Risque, string> = {
  AGE_EXTREME: 'Âge < 18 ou > 35 ans', GRANDE_MULTIPARE: 'Grande multiparité (≥ 5)', UTERUS_CICATRICIEL: 'Utérus cicatriciel',
  ANTECEDENT_MORT_NE: 'Antécédent de mort-né', ANTECEDENT_HEMORRAGIE: 'Antécédent d’hémorragie', HTA: 'Hypertension',
  DIABETE: 'Diabète', DREPANOCYTOSE: 'Drépanocytose', VIH: 'VIH', GROSSESSE_MULTIPLE: 'Grossesse multiple',
  PETITE_TAILLE: 'Taille < 1,50 m', ANEMIE: 'Anémie sévère',
};
export const libellesStatuts: Record<StatutGrossesse, string> = {EN_COURS: 'En cours', ACCOUCHEE: 'Accouchée', INTERROMPUE: 'Interrompue'};
export const libellesPresentations: Record<Presentation, string> = {
  CEPHALIQUE: 'Céphalique', SIEGE: 'Siège', TRANSVERSE: 'Transverse', INDETERMINEE: 'Indéterminée',
};
export const libellesProteinurie: Record<Proteinurie, string> = {
  NEGATIVE: 'Négative', TRACES: 'Traces', UNE_CROIX: '+', DEUX_CROIX: '++', TROIS_CROIX: '+++',
};
export const libellesModes: Record<ModeAccouchement, string> = {
  VOIE_BASSE: 'Voie basse', VENTOUSE: 'Ventouse', FORCEPS: 'Forceps', CESARIENNE: 'Césarienne',
};
export const libellesDelivrance: Record<Delivrance, string> = {
  DIRIGEE: 'Dirigée (GATPA)', NATURELLE: 'Naturelle', ARTIFICIELLE: 'Artificielle', CESARIENNE: 'Pendant la césarienne',
};
export const libellesPerinee: Record<Perinee, string> = {
  INTACT: 'Intact', EPISIOTOMIE: 'Épisiotomie', DECHIRURE_SIMPLE: 'Déchirure simple', DECHIRURE_COMPLETE: 'Déchirure complète',
};
export const libellesEtatMere: Record<EtatMere, string> = {BON: 'Bon', SURVEILLANCE: 'Sous surveillance', TRANSFEREE: 'Transférée', DECEDEE: 'Décédée'};
export const libellesSexes: Record<Sexe, string> = {M: 'Garçon', F: 'Fille', INDETERMINE: 'Indéterminé'};
export const libellesIssues: Record<Issue, string> = {
  VIVANT: 'Vivant', MORT_NE_FRAIS: 'Mort-né frais', MORT_NE_MACERE: 'Mort-né macéré', DECEDE_NEONATAL: 'Décès néonatal',
};
export const libellesLochies: Record<Lochies, string> = {NORMALES: 'Normales', ABONDANTES: 'Abondantes', FETIDES: 'Fétides'};
export const libellesAllaitement: Record<Allaitement, string> = {
  EXCLUSIF: 'Maternel exclusif', MIXTE: 'Mixte', ARTIFICIEL: 'Artificiel', DIFFICULTES: 'Difficultés',
};

/** « 30 SA + 2 j » à partir d'un âge gestationnel en jours. */
export function sa(jours: number): string {
  const s = Math.floor(jours / 7);
  const j = jours % 7;
  return `${s} SA${j ? ` + ${j} j` : ''}`;
}

@Injectable({providedIn: 'root'})
export class MaterniteService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/maternite';

  tableau() { return this.http.get<TableauMaternite>(`${this.base}/tableau`, this.options()); }
  dossier(id: number) { return this.http.get<DossierGrossesse>(`${this.base}/grossesses/${id}`, this.options()); }
  dePatiente(patientId: number) {
    return this.http.get<ResumeGrossesse[]>(`${this.base}/patients/${patientId}/grossesses`, this.options());
  }
  ouvrir(fiche: FicheGrossesse) { return this.http.post<DossierGrossesse>(`${this.base}/grossesses`, fiche, this.options()); }
  modifier(id: number, fiche: FicheGrossesse) { return this.http.put<DossierGrossesse>(`${this.base}/grossesses/${id}`, fiche, this.options()); }
  interrompre(id: number, date: string, motif: string) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/interruption`, {date, motif}, this.options());
  }
  consultation(id: number, fiche: FicheCpn) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/consultations`, fiche, this.options());
  }
  annulerConsultation(id: number, motif: string) {
    return this.http.post<DossierGrossesse>(`${this.base}/consultations/${id}/annuler`, {motif}, this.options());
  }
  accoucher(id: number, fiche: FicheAccouchement) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/accouchement`, fiche, this.options());
  }
  suites(id: number, fiche: FicheCpon) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/suites`, fiche, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${localStorage.getItem('jwt')}`}};
  }
}
