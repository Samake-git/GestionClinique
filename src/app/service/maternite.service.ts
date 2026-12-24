import { DemandeAnalyse } from './laboratoire.service';
import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

export type StatutGrossesse = 'EN_COURS' | 'ACCOUCHEE' | 'INTERROMPUE';
export type Niveau = 'DANGER' | 'ATTENTION' | 'INFO';
export type Risque = 'AGE_EXTREME' | 'GRANDE_MULTIPARE' | 'UTERUS_CICATRICIEL' | 'IIG_COURT' | 'ANTECEDENT_MORT_NE' | 'ANTECEDENT_HEMORRAGIE'
  | 'HTA' | 'DIABETE' | 'DREPANOCYTOSE' | 'ASTHME' | 'CARDIOPATHIE' | 'VIH' | 'GROSSESSE_MULTIPLE' | 'PETITE_TAILLE' | 'ANEMIE';
export type Presentation = 'CEPHALIQUE' | 'CEPHALIQUE_SOMMET' | 'CEPHALIQUE_FACE' | 'CEPHALIQUE_FRONT' | 'CEPHALIQUE_BREGMA' | 'SIEGE'
  | 'SIEGE_COMPLET' | 'SIEGE_DECOMPLETE' | 'SIEGE_MODE_PIEDS' | 'SIEGE_MODE_GENOUX' | 'TRANSVERSE' | 'INDETERMINEE';
export type Proteinurie = 'NEGATIVE' | 'TRACES' | 'UNE_CROIX' | 'DEUX_CROIX' | 'TROIS_CROIX';
export type ModeAccouchement = 'VOIE_BASSE' | 'VENTOUSE' | 'FORCEPS' | 'CESARIENNE';
export type Delivrance = 'DIRIGEE' | 'NATURELLE' | 'ARTIFICIELLE' | 'CESARIENNE';
export type Perinee = 'INTACT' | 'EPISIOTOMIE' | 'DECHIRURE_SIMPLE' | 'DECHIRURE_COMPLETE';
export type EtatMere = 'BON' | 'SURVEILLANCE' | 'TRANSFEREE' | 'DECEDEE';
export type Liquide = 'CLAIR' | 'MECONIAL' | 'SANGLANT' | 'PURULENT' | 'ABSENT';
export type Qualification = 'MEDECIN' | 'SAGE_FEMME' | 'INFIRMIER' | 'MATRONE' | 'AUTRE';
export type Uterotonique = 'OCYTOCINE' | 'MISOPROSTOL' | 'ERGOMETRINE' | 'AUCUN';
export type Anesthesie = 'RACHIANESTHESIE' | 'GENERALE' | 'LOCALE' | 'AUCUNE';
export type Sexe = 'M' | 'F' | 'INDETERMINE';
export type Issue = 'VIVANT' | 'MORT_NE_FRAIS' | 'MORT_NE_MACERE' | 'DECEDE_NEONATAL';
export type Lochies = 'NORMALES' | 'ABONDANTES' | 'FETIDES';
export type Allaitement = 'EXCLUSIF' | 'MIXTE' | 'ARTIFICIEL' | 'DIFFICULTES';
export type Seins = 'NORMAUX' | 'ENGORGEMENT' | 'CREVASSES' | 'ABCES';
export type Cicatrice = 'BONNE' | 'INFECTEE' | 'DESUNIE' | 'NON_CONCERNEE';
export type Cordon = 'PROPRE' | 'INFECTE' | 'TOMBE';
export type Globe = 'BIEN_FORME' | 'MOU' | 'NON_EVALUE';
export type Saignement = 'NORMAL' | 'ABONDANT' | 'TRES_ABONDANT';
export type Interpretation = 'NORMAL' | 'ANORMAL' | 'POSITIF' | 'NEGATIF' | 'EN_ATTENTE';
export type StatutVih = 'NON_TESTEE' | 'NEGATIVE' | 'POSITIVE_CONNUE' | 'POSITIVE_DEPISTEE' | 'REFUS';
export type ResultatPtme = 'NON_FAIT' | 'NEGATIF' | 'POSITIF' | 'EN_ATTENTE';
export type Observance = 'BONNE' | 'MOYENNE' | 'MAUVAISE';
export type AlimentationEnfant = 'ALLAITEMENT_EXCLUSIF' | 'ALIMENTATION_ARTIFICIELLE' | 'MIXTE';
export type TypePf = 'PREMIERE' | 'RENOUVELLEMENT' | 'CHANGEMENT' | 'CONTROLE' | 'ARRET' | 'CONSEIL';
export type MethodePf = string;

export interface Alerte { niveau: Niveau; texte: string; }
export interface Choix { code: string; libelle: string; groupe: string | null; }
export interface ChoixBilan { code: string; libelle: string; moment: string; essentiel: boolean; }
export interface ChoixMethode { code: string; libelle: string; jours: number; annees: number; parUnite: boolean; }
export interface Referentiels {
  risques: Choix[]; antecedents: Choix[]; plaintes: Choix[]; conseils: Choix[]; presentations: Choix[]; complications: Choix[];
  bilans: ChoixBilan[]; methodesPf: ChoixMethode[]; typesPf: Choix[]; statutsVih: Choix[]; calendrierCpn: number[];
}
export interface ResumeGrossesse {
  id: number; patientId: number; patiente: string | null; numeroDossier: string | null; age: number | null; telephone: string | null;
  statut: StatutGrossesse; termePrevu: string; ageGestationnel: number; gestite: number; parite: number; consultations: number;
  derniereConsultation: string | null; prochainRendezVous: string | null; risques: Risque[]; alertes: Alerte[]; finLe: string | null;
  modeAccouchement: ModeAccouchement | null; enfantsVivants: number;
}
export interface RendezVousPf {
  patientId: number; patiente: string; numeroDossier: string | null; telephone: string | null; methode: MethodePf; methodeLibelle: string;
  derniereVisite: string; prochainRendezVous: string; joursDeRetard: number;
}
export interface TableauMaternite {
  jour: string;
  indicateurs: {enCours: number; termeProche: number; aRisque: number; rendezVousDuJour: number; accouchementsDuMois: number;
    naissancesVivantes: number; cesariennesDuMois: number; pfDuMois: number; pfEnRetard: number};
  pf: RendezVousPf[];
}
export interface Cpn {
  id: number; numero: number; faiteLe: string; ageGestationnel: number; plaintes: string[]; plaintesDetail: string | null;
  poids: number | null; tensionSystolique: number | null; tensionDiastolique: number | null; pouls: number | null; temperature: number | null;
  hauteurUterine: number | null; bruitsCoeur: number | null; mouvementsActifs: boolean | null; presentation: Presentation | null;
  oedemes: boolean | null; proteinurie: Proteinurie | null; glycosurie: boolean | null; hemoglobine: number | null;
  dosePaludisme: number | null; doseTetanos: number | null; ferAcideFolique: boolean; moustiquaire: boolean; deparasitage: boolean;
  conseils: string[]; conseilsTexte: string | null; examens: string | null; observations: string | null; prochainRendezVous: string | null;
  auteur: string | null;
  modifieLe: string | null; annuleLe: string | null; motifAnnulation: string | null;
}
export interface Examen {
  id: number; code: string; libelle: string; faitLe: string; resultat: string | null; interpretation: Interpretation;
  commentaire: string | null; auteur: string | null;
}
export interface Ptme {
  conseilPreTest: boolean; statut: StatutVih; dateDepistage: string | null; resultatAnnonce: boolean; partenaire: ResultatPtme | null;
  sousArv: boolean; debutArv: string | null; schemaArv: string | null; observance: Observance | null; chargeVirale: number | null;
  dateChargeVirale: string | null; prophylaxieEnfant: string | null; debutProphylaxie: string | null; cotrimoxazoleEnfant: boolean | null;
  alimentation: AlimentationEnfant | null; pcrEnfant: ResultatPtme | null; datePcr: string | null; serologie18Mois: ResultatPtme | null;
  observations: string | null; modifieLe: string | null; modifiePar: string | null;
}
export interface Enfant {
  id: number; rang: number; sexe: Sexe; issue: Issue; poids: number | null; taille: number | null; perimetreCranien: number | null;
  temperature: number | null; apgar1: number | null; apgar5: number | null; apgar10: number | null; reanimation: boolean;
  allaitementPrecoce: boolean; vitamineK: boolean; vaccinsNaissance: boolean; sechage: boolean | null; peauAPeau: boolean | null;
  soinsCordon: boolean | null; soinsYeux: boolean | null; bcg: boolean | null; polio0: boolean | null; hepatiteB0: boolean | null;
  prophylaxieArv: boolean | null; refere: boolean | null; malformation: string | null; observations: string | null;
  patientId: number | null; patient: string | null; numeroDossier: string | null;
}
export interface VueAccouchement {
  id: number; survenuLe: string; ageGestationnel: number; mode: ModeAccouchement; presentation: Presentation | null;
  debutTravail: string | null; ruptureMembranes: string | null; liquide: Liquide | null; dilatationAdmission: number | null;
  partogramme: boolean | null; dureeTravail: number | null; dureeExpulsion: number | null; delivrance: Delivrance | null;
  uterotonique: Uterotonique | null; tractionCordon: boolean | null; massageUterin: boolean | null; clampageTardif: boolean | null;
  placentaComplet: boolean | null; revisionUterine: boolean | null; gatpa: boolean; perteSanguine: number | null; perinee: Perinee | null;
  dechirureDegre: number | null; suture: boolean | null; indicationCesarienne: string | null; anesthesie: Anesthesie | null;
  complicationsCochees: string[]; sulfateMagnesium: boolean | null; antibiotiques: boolean | null; transfusion: boolean | null;
  etatMere: EtatMere; complications: string | null; accoucheur: string | null; qualification: Qualification | null; sejourId: number | null;
  enfants: Enfant[];
}
export interface Surveillance {
  id: number; faiteLe: string; minutesApres: number; tensionSystolique: number | null; tensionDiastolique: number | null; pouls: number | null;
  temperature: number | null; globe: Globe | null; saignement: Saignement | null; miction: boolean | null; teteeEnfant: boolean | null;
  etatEnfant: string | null; observations: string | null; danger: boolean; auteur: string | null;
}
export interface Cpon {
  id: number; numero: number; faiteLe: string; joursApres: number; tensionSystolique: number | null; tensionDiastolique: number | null;
  pouls: number | null; temperature: number | null; hemoglobine: number | null; involutionNormale: boolean | null; lochies: Lochies | null;
  seins: Seins | null; cicatrice: Cicatrice | null; signesDepression: boolean | null; allaitement: Allaitement | null; ferDonne: boolean | null;
  vitamineA: boolean | null; planification: string | null; methodePf: MethodePf | null; poidsEnfant: number | null;
  temperatureEnfant: number | null; cordon: Cordon | null; ictere: boolean | null; vaccinsEnfantAJour: boolean | null;
  etatEnfant: string | null; observations: string | null; prochainRendezVous: string | null; auteur: string | null;
}
export interface Pf {
  id: number; grossesseId: number | null; faiteLe: string; type: TypePf; methode: MethodePf; quantite: number | null; poids: number | null;
  tensionSystolique: number | null; tensionDiastolique: number | null; prochainRendezVous: string | null; retraitPrevu: string | null;
  effetsSecondaires: string | null; observations: string | null; auteur: string | null; annuleLe: string | null; motifAnnulation: string | null;
}
export interface Calendrier {
  cpnFaites: number; cpnAttendues: number; prochainContactSa: number | null; tpiDonnees: number; vatRecues: number;
  vatAvantGrossesse: number; bilansManquants: string[];
}
export interface DossierGrossesse {
  id: number; patientId: number; patiente: string; numeroDossier: string | null; age: number | null; dateNaissance: string | null;
  telephone: string | null; adresse: string | null; contactUrgence: string | null; groupeSanguin: string | null; statut: StatutGrossesse;
  ddr: string | null; termePrevu: string; debut: string; ageGestationnel: number; gestite: number; parite: number; enfantsVivants: number;
  avortements: number; cesariennes: number; risques: Risque[]; antecedentsCoches: string[]; antecedents: string | null;
  dernierAccouchement: string | null; intervalleMois: number | null; vatAnterieures: number | null; tailleMere: number | null;
  finLe: string | null; motifInterruption: string | null; alertes: Alerte[]; calendrier: Calendrier; consultations: Cpn[];
  examens: Examen[]; ptme: Ptme | null; accouchement: VueAccouchement | null; surveillances: Surveillance[]; suites: Cpon[];
  planification: Pf[]; autresGrossesses: ResumeGrossesse[]; ouverteLe: string; admission: Admission | null; partographe: SuiviTravail[];
}
export interface FicheGrossesse {
  patientId?: number; ddr: string | null; termePrevu: string | null; gestite: number | null; parite: number | null;
  enfantsVivants: number | null; avortements: number | null; cesariennes: number | null; risques: Risque[]; antecedents: string | null;
  antecedentsCoches: string[]; dernierAccouchement: string | null; vatAnterieures: number | null; tailleMere: number | null;
}
export type FicheCpn = Partial<Omit<Cpn, 'id' | 'numero' | 'ageGestationnel' | 'auteur' | 'modifieLe' | 'annuleLe' | 'motifAnnulation'>>
  & {antecedents?: string[] | null};
export type FicheExamen = {code: string | null; faitLe: string | null; resultat: string | null; interpretation: Interpretation | null; commentaire: string | null};
export type FichePtme = Omit<Ptme, 'modifieLe' | 'modifiePar'>;
export type FicheEnfant = Omit<Enfant, 'id' | 'rang' | 'patientId' | 'patient' | 'numeroDossier' | 'sexe'> & {sexe: Sexe | null; creerDossier: boolean; prenom: string | null};
export type FicheAccouchement = Omit<VueAccouchement, 'id' | 'ageGestationnel' | 'gatpa' | 'enfants' | 'mode'> & {mode: ModeAccouchement | null; enfants: FicheEnfant[]};
export type FicheSurveillance = Omit<Surveillance, 'id' | 'minutesApres' | 'danger' | 'auteur'>;
export type FicheCpon = Partial<Omit<Cpon, 'id' | 'numero' | 'joursApres' | 'auteur'>>;
export type FichePf = Omit<Pf, 'id' | 'auteur' | 'annuleLe' | 'motifAnnulation' | 'type'> & {type: TypePf | null};

export const libellesStatuts: Record<StatutGrossesse, string> = {EN_COURS: 'En cours', ACCOUCHEE: 'Accouchée', INTERROMPUE: 'Interrompue'};
export const libellesRisques: Record<Risque, string> = {
  AGE_EXTREME: 'Âge < 18 ou > 35 ans', GRANDE_MULTIPARE: 'Grande multiparité (≥ 5)', UTERUS_CICATRICIEL: 'Utérus cicatriciel',
  IIG_COURT: 'Intervalle intergénésique < 2 ans', ANTECEDENT_MORT_NE: 'Antécédent de mort-né', ANTECEDENT_HEMORRAGIE: 'Antécédent d’hémorragie',
  HTA: 'Hypertension', DIABETE: 'Diabète', DREPANOCYTOSE: 'Drépanocytose', ASTHME: 'Asthme', CARDIOPATHIE: 'Cardiopathie', VIH: 'VIH',
  GROSSESSE_MULTIPLE: 'Grossesse multiple', PETITE_TAILLE: 'Taille < 1,50 m', ANEMIE: 'Anémie sévère',
};
export const libellesProteinurie: Record<Proteinurie, string> = {NEGATIVE: 'Négative', TRACES: 'Traces', UNE_CROIX: '+', DEUX_CROIX: '++', TROIS_CROIX: '+++'};
export const libellesModes: Record<ModeAccouchement, string> = {VOIE_BASSE: 'Voie basse', VENTOUSE: 'Ventouse', FORCEPS: 'Forceps', CESARIENNE: 'Césarienne'};
export const libellesDelivrance: Record<Delivrance, string> = {
  DIRIGEE: 'Dirigée (GATPA)', NATURELLE: 'Naturelle', ARTIFICIELLE: 'Artificielle (manuelle)', CESARIENNE: 'Pendant la césarienne',
};
export const libellesPerinee: Record<Perinee, string> = {
  INTACT: 'Intact', EPISIOTOMIE: 'Épisiotomie', DECHIRURE_SIMPLE: 'Déchirure simple', DECHIRURE_COMPLETE: 'Déchirure complète',
};
export const libellesEtatMere: Record<EtatMere, string> = {BON: 'Bon', SURVEILLANCE: 'Sous surveillance', TRANSFEREE: 'Transférée', DECEDEE: 'Décédée'};
export const libellesLiquide: Record<Liquide, string> = {CLAIR: 'Clair', MECONIAL: 'Méconial', SANGLANT: 'Sanglant', PURULENT: 'Purulent', ABSENT: 'Absent'};
export const libellesQualification: Record<Qualification, string> = {
  MEDECIN: 'Médecin', SAGE_FEMME: 'Sage-femme', INFIRMIER: 'Infirmier(ère) obstétricien(ne)', MATRONE: 'Matrone', AUTRE: 'Autre',
};
export const libellesUterotonique: Record<Uterotonique, string> = {
  OCYTOCINE: 'Ocytocine 10 UI IM', MISOPROSTOL: 'Misoprostol 600 µg', ERGOMETRINE: 'Ergométrine', AUCUN: 'Aucun',
};
export const libellesAnesthesie: Record<Anesthesie, string> = {RACHIANESTHESIE: 'Rachianesthésie', GENERALE: 'Générale', LOCALE: 'Locale', AUCUNE: 'Aucune'};
export const libellesSexes: Record<Sexe, string> = {M: 'Garçon', F: 'Fille', INDETERMINE: 'Indéterminé'};
export const libellesIssues: Record<Issue, string> = {
  VIVANT: 'Vivant', MORT_NE_FRAIS: 'Mort-né frais', MORT_NE_MACERE: 'Mort-né macéré', DECEDE_NEONATAL: 'Décès néonatal',
};
export const libellesLochies: Record<Lochies, string> = {NORMALES: 'Normales', ABONDANTES: 'Abondantes', FETIDES: 'Fétides'};
export const libellesAllaitement: Record<Allaitement, string> = {
  EXCLUSIF: 'Maternel exclusif', MIXTE: 'Mixte', ARTIFICIEL: 'Artificiel', DIFFICULTES: 'Difficultés',
};
export const libellesSeins: Record<Seins, string> = {NORMAUX: 'Normaux', ENGORGEMENT: 'Engorgement', CREVASSES: 'Crevasses', ABCES: 'Abcès'};
export const libellesCicatrice: Record<Cicatrice, string> = {BONNE: 'Bonne', INFECTEE: 'Infectée', DESUNIE: 'Désunie', NON_CONCERNEE: 'Non concernée'};
export const libellesCordon: Record<Cordon, string> = {PROPRE: 'Propre', INFECTE: 'Infecté', TOMBE: 'Tombé'};
export const libellesGlobe: Record<Globe, string> = {BIEN_FORME: 'Bien formé', MOU: 'Mou', NON_EVALUE: 'Non évalué'};
export const libellesSaignement: Record<Saignement, string> = {NORMAL: 'Normal', ABONDANT: 'Abondant', TRES_ABONDANT: 'Très abondant'};
export const libellesInterpretation: Record<Interpretation, string> = {
  NORMAL: 'Normal', ANORMAL: 'Anormal', POSITIF: 'Positif', NEGATIF: 'Négatif', EN_ATTENTE: 'En attente',
};
export const libellesResultat: Record<ResultatPtme, string> = {NON_FAIT: 'Non fait', NEGATIF: 'Négatif', POSITIF: 'Positif', EN_ATTENTE: 'En attente'};
export const libellesObservance: Record<Observance, string> = {BONNE: 'Bonne', MOYENNE: 'Moyenne', MAUVAISE: 'Mauvaise'};
export const libellesAlimentation: Record<AlimentationEnfant, string> = {
  ALLAITEMENT_EXCLUSIF: 'Allaitement maternel exclusif', ALIMENTATION_ARTIFICIELLE: 'Alimentation artificielle', MIXTE: 'Mixte (déconseillée)',
};

/** « 30 SA + 2 j » à partir d'un âge gestationnel en jours. */
export function sa(jours: number): string {
  const s = Math.floor(jours / 7);
  const j = jours % 7;
  return `${s} SA${j ? ` + ${j} j` : ''}`;
}

/** Libellé d'un code d'après une liste de choix. */
export function libelle(liste: {code: string; libelle: string}[] | undefined, code: string | null | undefined): string {
  if (!code) return '—';
  return liste?.find(c => c.code === code)?.libelle ?? code;
}

export function messageErreur(e: {status?: number; error?: {detail?: unknown}}, defaut: string): string {
  if (e.status === 0) return 'Hors connexion : cette action a besoin du réseau. Réessayez quand il revient.';
  if (e.status === 403) return 'Votre compte ne permet pas cette opération.';
  return typeof e.error?.detail === 'string' ? e.error.detail : defaut;
}

@Injectable({providedIn: 'root'})
export class MaterniteService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/maternite';
  private referentiels$?: Observable<Referentiels>;

  referentiels(): Observable<Referentiels> {
    this.referentiels$ ??= this.http.get<Referentiels>(`${this.base}/referentiels`, this.options()).pipe(shareReplay(1));
    return this.referentiels$;
  }
  tableau() { return this.http.get<TableauMaternite>(`${this.base}/tableau`, this.options()); }
  dossier(id: number) { return this.http.get<DossierGrossesse>(`${this.base}/grossesses/${id}`, this.options()); }
  /** Consultation de la visite du jour où prescrire le bilan au laboratoire (créée si besoin sur le ticket ouvert). */
  consultationLaboratoire(id: number) {
    return this.http.post<{consultationId: number; ticketId: number | null; creee: boolean}>(
      `${this.base}/grossesses/${id}/laboratoire`, {}, this.options());
  }
  /** Analyses demandées pour cette patiente et leur avancement (résultat lisible une fois validé et payé). */
  demandesLaboratoire(id: number) {
    return this.http.get<DemandeAnalyse[]>(`${this.base}/grossesses/${id}/laboratoire`, this.options());
  }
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
  modifierConsultation(id: number, fiche: FicheCpn) {
    return this.http.put<DossierGrossesse>(`${this.base}/consultations/${id}`, fiche, this.options());
  }
  annulerConsultation(id: number, motif: string) {
    return this.http.post<DossierGrossesse>(`${this.base}/consultations/${id}/annuler`, {motif}, this.options());
  }
  ajouterExamen(id: number, fiche: FicheExamen) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/examens`, fiche, this.options());
  }
  modifierExamen(id: number, fiche: FicheExamen) { return this.http.put<DossierGrossesse>(`${this.base}/examens/${id}`, fiche, this.options()); }
  supprimerExamen(id: number) { return this.http.delete<DossierGrossesse>(`${this.base}/examens/${id}`, this.options()); }
  ptme(id: number, fiche: FichePtme) { return this.http.put<DossierGrossesse>(`${this.base}/grossesses/${id}/ptme`, fiche, this.options()); }
  admettre(id: number, fiche: FicheAdmission) {
    return this.http.put<DossierGrossesse>(`${this.base}/grossesses/${id}/admission`, fiche, this.options());
  }
  suivreTravail(id: number, fiche: FicheSuiviTravail) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/partographe`, fiche, this.options());
  }
  modifierSuiviTravail(id: number, fiche: FicheSuiviTravail) {
    return this.http.put<DossierGrossesse>(`${this.base}/partographe/${id}`, fiche, this.options());
  }
  supprimerSuiviTravail(id: number) { return this.http.delete<DossierGrossesse>(`${this.base}/partographe/${id}`, this.options()); }
  accoucher(id: number, fiche: FicheAccouchement) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/accouchement`, fiche, this.options());
  }
  modifierAccouchement(id: number, fiche: FicheAccouchement) {
    return this.http.put<DossierGrossesse>(`${this.base}/accouchements/${id}`, fiche, this.options());
  }
  modifierEnfant(id: number, fiche: FicheEnfant) { return this.http.put<DossierGrossesse>(`${this.base}/nouveau-nes/${id}`, fiche, this.options()); }
  surveiller(id: number, fiche: FicheSurveillance) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/surveillances`, fiche, this.options());
  }
  modifierSurveillance(id: number, fiche: FicheSurveillance) {
    return this.http.put<DossierGrossesse>(`${this.base}/surveillances/${id}`, fiche, this.options());
  }
  supprimerSurveillance(id: number) { return this.http.delete<DossierGrossesse>(`${this.base}/surveillances/${id}`, this.options()); }
  suites(id: number, fiche: FicheCpon) {
    return this.http.post<DossierGrossesse>(`${this.base}/grossesses/${id}/suites`, fiche, this.options());
  }
  modifierCpon(id: number, fiche: FicheCpon) { return this.http.put<DossierGrossesse>(`${this.base}/suites/${id}`, fiche, this.options()); }
  planification(patientId: number) { return this.http.get<Pf[]>(`${this.base}/patients/${patientId}/pf`, this.options()); }
  consultationPf(patientId: number, fiche: FichePf) {
    return this.http.post<Pf[]>(`${this.base}/patients/${patientId}/pf`, fiche, this.options());
  }
  modifierPf(id: number, fiche: FichePf) { return this.http.put<Pf[]>(`${this.base}/pf/${id}`, fiche, this.options()); }
  annulerPf(id: number, motif: string) { return this.http.post<Pf[]>(`${this.base}/pf/${id}/annuler`, {motif}, this.options()); }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}

// ------------------------------------------------------------ Salle de naissance : admission et partographe GGTA

export type Classe = 'NORMAL' | 'ALERTE' | 'REFERENCE' | 'NON_RENSEIGNE';
export interface Controle { groupe: 'RISQUE' | 'EXAMEN'; parametre: string; valeur: string; classe: Classe; conduite: string | null; }
export interface FicheAdmission {
  admiseLe: string | null; motif: string | null; debutTravail: string | null; travailInduit: boolean | null; ruptureMembranes: string | null;
  phaseActiveLe: string | null; hemorragie: boolean | null; dernierEnfantMortNe: boolean | null; presentation: Presentation | null;
  tensionSystolique: number | null; tensionDiastolique: number | null; pouls: number | null; temperature: number | null;
  hauteurUterine: number | null; bruitsCoeur: number | null; contractions: number | null; liquide: Liquide | null; dilatation: number | null;
  observations: string | null;
}
export interface Admission extends FicheAdmission {
  id: number; admiseLe: string; ageGestationnel: number; agentAccueil: string | null; controles: Controle[]; prochainControle: string | null;
}
export type Posture = 'MOBILE' | 'DECUBITUS_DORSAL' | 'AUTRE';
export type Ralentissement = 'AUCUN' | 'PRECOCE' | 'TARDIF' | 'VARIABLE';
export type LiquideTravail = 'INTACT' | 'CLAIR' | 'MECONIAL_1' | 'MECONIAL_2' | 'MECONIAL_3' | 'SANGLANT';
export type PositionTete = 'ANTERIEURE' | 'POSTERIEURE' | 'TRANSVERSE';
export interface FicheSuiviTravail {
  faiteLe: string | null; deuxiemeStade: boolean; accompagnant: boolean | null; antiDouleur: boolean | null; liquidesOraux: boolean | null;
  posture: Posture | null; rcfBase: number | null; ralentissement: Ralentissement | null; liquide: LiquideTravail | null;
  position: PositionTete | null; bosse: number | null; modelage: number | null; pouls: number | null; tensionSystolique: number | null;
  tensionDiastolique: number | null; temperature: number | null; proteinurie: number | null; acetonurie: number | null;
  contractions: number | null; dureeContractions: number | null; dilatation: number | null; descente: number | null;
  ocytocine: string | null; medicaments: string | null; liquidesIv: string | null; evaluation: string | null; planSoins: string | null;
}
export interface SuiviTravail extends FicheSuiviTravail { id: number; faiteLe: string; auteur: string | null; alertes: string[]; }

export const libellesPosture: Record<Posture, string> = {MOBILE: 'Mobile / au choix', DECUBITUS_DORSAL: 'Décubitus dorsal (DD)', AUTRE: 'Autre'};
export const libellesRalentissement: Record<Ralentissement, string> = {AUCUN: 'Aucun', PRECOCE: 'Précoces', TARDIF: 'Tardifs (TD)', VARIABLE: 'Variables'};
export const libellesLiquideTravail: Record<LiquideTravail, string> = {INTACT: 'I · intacte', CLAIR: 'C · clair', MECONIAL_1: 'M+', MECONIAL_2: 'M++',
  MECONIAL_3: 'M+++ (épais)', SANGLANT: 'S · sanglant'};
export const libellesPositionTete: Record<PositionTete, string> = {ANTERIEURE: 'A · antérieure', POSTERIEURE: 'P · postérieure', TRANSVERSE: 'T · transverse'};
export const libellesClasse: Record<Classe, string> = {NORMAL: 'Normal', ALERTE: 'Alerte', REFERENCE: 'Référence / évacuation', NON_RENSEIGNE: 'Non renseigné'};
/** Durée maximale (minutes) à chaque dilatation pendant la phase active, selon le guide GGTA. */
export const LIMITE_DILATATION: Record<number, number> = {5: 360, 6: 300, 7: 180, 8: 150, 9: 120};
