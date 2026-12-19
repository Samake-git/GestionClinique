import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { jetonWeb } from '../service/session-web';
import { ResumeGrossesse } from '../service/maternite.service';

export type Etape = 'ADMISSION' | 'IDENTITE' | 'PROCREATEUR' | 'ANTECEDENTS' | 'GROSSESSE' | 'ENTREE' | 'TRAVAIL' | 'DELIVRANCE' | 'INTERVENTION';
export type NiveauAlerte = 'DANGER' | 'ATTENTION' | 'INFO';

/** Dossier obstétrical : toutes les rubriques de la fiche papier (CSRéf), chacune facultative tant que son étape n'est pas validée. */
export interface FicheObstetricale {
  id?: number | null; numero?: string | null;
  salle: string | null; lit: string | null; adresseePar: string | null; motifReference: string | null; resume: string | null;
  entreeLe: string | null; sortieLe: string | null;
  ethnie: string | null; profession: string | null; etatMatrimonial: string | null; nombreCoepouses: number | null; nationalite: string | null;
  groupeSanguin: string | null; rhesus: string | null; testEmmel: string | null; electrophorese: string | null; serologieVih: string | null;
  pereNom: string | null; perePrenom: string | null; pereAge: number | null; pereEthnie: string | null; pereAdresse: string | null;
  pereProfession: string | null; pereNationalite: string | null; pereTelephone: string | null; pereGroupeSanguin: string | null;
  pereRhesus: string | null; pereTestEmmel: string | null; pereElectrophorese: string | null; pereSerologieVih: string | null;
  atcdMedicaux: string | null; atcdChirurgicaux: string | null; atcdFamiliaux: string | null; atcdGynecologiques: string | null;
  interventionIntergenesique: string | null; poidsAvantGrossesse: number | null; tensionSystolique: number | null;
  tensionDiastolique: number | null; muqueuses: string | null; appareilCardio: string | null; appareilRespiratoire: string | null;
  appareilDigestif: string | null; appareilUrinaire: string | null; appareilLocomoteur: string | null;
  entreeSalleTravail: string | null; surveillancePar: string | null; accouchementPar: string | null; inspection: string | null;
  palpation: string | null; hauteurUterine: number | null; bruitsCoeur: number | null; presentationNature: string | null;
  presentationOrientation: string | null; presentationHauteur: string | null; colLongueur: string | null; colDirection: string | null;
  colDilatation: number | null; membranes: string | null; membranesRompuesLe: string | null; bassinBiCrete: number | null;
  bassinBitrochanterien: number | null; bassinConjugueeExterne: number | null; bassin: string | null; tailleEntree: number | null;
  poidsEntree: number | null; entreeSystolique: number | null; entreeDiastolique: number | null; temperatureEntree: number | null;
  oedemes: boolean | null; anemie: boolean | null; coeur: string | null; poumons: string | null; pronostic: string | null;
  dilatationDebut: string | null; dilatationFin: string | null; rupture: string | null; ruptureLe: string | null; liquide: string | null;
  hauteurPresentationTravail: string | null; expulsionDebut: string | null; expulsionFin: string | null; episiotomie: boolean | null;
  therapeutiques: string | null;
  delivranceLe: string | null; typeDelivrance: string | null; pertesSang: number | null; placentaIntegre: boolean | null;
  placentaPoids: number | null; placentaAnomalies: string | null; membranesIntegres: boolean | null; pointRupture: number | null;
  cordonLongueur: number | null; cordonInsertion: string | null; cordonAnomalies: string | null;
  interventionLe: string | null; interventionNature: string | null; interventionIndications: string | null; entreeBloc: string | null;
  debutIntervention: string | null; extractionFoetus: string | null; finIntervention: string | null; operateur: string | null;
  aide: string | null; anesthesiste: string | null; compteRenduOperatoire: string | null;
  etapesValidees?: string | null; creeLe?: string | null; modifieLe?: string | null; modifiePar?: string | null;
}
export interface AlerteFiche { niveau: NiveauAlerte; titre: string; conduite: string; }
export interface EtatEtape { code: Etape; libelle: string; validee: boolean; requise: boolean; }
export interface Durees {
  dilatationMinutes: number | null; expulsionMinutes: number | null; totalMinutes: number | null; delivranceMinutes: number | null;
  interventionMinutes: number | null; intervalleIntergenesiqueMois: number | null;
}
export interface VueFiche {
  grossesseId: number; creee: boolean; fiche: FicheObstetricale; etapes: EtatEtape[]; durees: Durees; alertes: AlerteFiche[];
  patiente: string; numeroDossierPatient: string | null; age: number | null; adresse: string | null; telephone: string | null;
  cesarienne: boolean; naissance: string | null;
}
export type IssueAnterieure = 'ACCOUCHEMENT' | 'AVORTEMENT_SPONTANE' | 'AVORTEMENT_PROVOQUE' | 'GROSSESSE_EXTRA_UTERINE' | 'MOLE';
export interface FicheAntecedent {
  rang: number | null; annee: number | null; issue: IssueAnterieure | null; termeSemaines: number | null; mode: string | null; lieu: string | null;
  enfantSexe: string | null; enfantPoids: number | null; enfantEtat: string | null; complications: string | null; observation: string | null;
}
export interface Antecedent extends FicheAntecedent { id: number; issue: IssueAnterieure; issueLibelle: string; }
export interface Antecedents {
  liste: Antecedent[]; gestite: number; parite: number; avortements: number; enfantsVivants: number; cesariennes: number; mortsNes: number;
}
export interface PageGrossesses { lignes: ResumeGrossesse[]; total: number; page: number; taille: number; pages: number; }
export interface EnfantNe {
  id: number; patientId: number | null; numeroDossier: string | null; rang: number; sexe: string; issue: string; poids: number | null;
  neLe: string; grossesseId: number; apgar5: number | null;
}
export interface DossierFemme {
  patientId: number; nom: string; numeroDossier: string | null; age: number | null; dateNaissance: string | null; telephone: string | null;
  adresse: string | null; profession: string | null; ethnie: string | null; contactUrgence: string | null;
  biologie: {groupeSanguin: string | null; rhesus: string | null; testEmmel: string | null; electrophorese: string | null; serologieVih: string | null;
    source: string | null};
  antecedents: Antecedents; grossesses: ResumeGrossesse[]; enfants: EnfantNe[]; consultationsPf: number; methodePf: string | null;
  prochainRendezVousPf: string | null; grossesseEnCours: boolean;
}
export interface DossierEnfant {
  id: number; patientId: number | null; nom: string; numeroDossier: string | null; rang: number; sexe: string; issue: string; neLe: string;
  ageGestationnelJours: number; modeAccouchement: string; presentation: string | null;
  mesures: {poids: number | null; taille: number | null; perimetreCranien: number | null; perimetreThoracique: number | null;
    temperature: number | null; apgar1: number | null; apgar5: number | null; apgar10: number | null};
  soins: {reanimation: boolean; allaitementPrecoce: boolean; vitamineK: boolean; sechage: boolean | null; peauAPeau: boolean | null;
    soinsCordon: boolean | null; soinsYeux: boolean | null; bcg: boolean | null; polio0: boolean | null; hepatiteB0: boolean | null;
    prophylaxieArv: boolean | null; refere: boolean | null};
  bosseSeroSanguine: boolean | null; lesionsTraumatiques: string | null; malformation: string | null; observations: string | null;
  mereId: number; mere: string; numeroDossierMere: string | null; telephoneMere: string | null; grossesseId: number;
  numeroDossierObstetrical: string | null; accoucheur: string | null; cordon: string | null;
  visites: {faiteLe: string; joursApres: number; poids: number | null; temperature: number | null; cordon: string | null; ictere: boolean | null;
    vaccinsAJour: boolean | null; etat: string | null}[];
  vaccins: {faites: number; enRetard: number; complet: boolean; prochainRendezVous: string | null} | null;
  pointsAttention: string[];
}

// ------------------------------------------------------------ Libellés

export const L = {
  etatMatrimonial: {CELIBATAIRE: 'Célibataire', MARIEE_MONOGAME: 'Mariée (monogame)', MARIEE_POLYGAME: 'Mariée (polygame)',
    UNION_LIBRE: 'Union libre', DIVORCEE: 'Divorcée', VEUVE: 'Veuve'} as Record<string, string>,
  groupe: {A: 'A', B: 'B', AB: 'AB', O: 'O'} as Record<string, string>,
  rhesus: {POSITIF: 'Positif (+)', NEGATIF: 'Négatif (−)'} as Record<string, string>,
  resultat: {NEGATIF: 'Négatif', POSITIF: 'Positif', NON_FAIT: 'Non fait'} as Record<string, string>,
  vih: {NEGATIF: 'Négative', POSITIF: 'Positive', INDETERMINE: 'Indéterminée', NON_FAIT: 'Non faite'} as Record<string, string>,
  muqueuses: {COLOREES: 'Bien colorées', PALES: 'Pâles', TRES_PALES: 'Très pâles', ICTERIQUES: 'Ictériques (jaunes)'} as Record<string, string>,
  hauteur: {MOBILE: 'Mobile', AMORCEE: 'Amorcée', FIXEE: 'Fixée', ENGAGEE: 'Engagée', PARTIE_BASSE: 'Partie basse (au détroit inférieur)'} as Record<string, string>,
  direction: {POSTERIEUR: 'Postérieur', CENTRE: 'Centré', ANTERIEUR: 'Antérieur'} as Record<string, string>,
  membranes: {INTACTES: 'Intactes', ROMPUES: 'Rompues'} as Record<string, string>,
  bassin: {NORMAL: 'Normal', LIMITE: 'Limite', RETRECI: 'Rétréci', ASYMETRIQUE: 'Asymétrique'} as Record<string, string>,
  pronostic: {VOIE_NATURELLE: 'Voie naturelle', EPREUVE_TRAVAIL: 'Épreuve du travail', CESARIENNE: 'Césarienne'} as Record<string, string>,
  rupture: {RSM: 'Spontanée (RSM)', RAM: 'Artificielle (RAM)'} as Record<string, string>,
  liquide: {CLAIR: 'Clair', TEINTE: 'Teinté (méconial)', SANGLANT: 'Sanglant'} as Record<string, string>,
  delivrance: {NATURELLE: 'Naturelle', ACTIVE: 'Active (GATPA)', ARTIFICIELLE: 'Artificielle'} as Record<string, string>,
  insertion: {CENTRALE: 'Centrale', PARACENTRALE: 'Paracentrale', MARGINALE: 'Marginale (en raquette)', VELAMENTEUSE: 'Vélamenteuse'} as Record<string, string>,
  issue: {ACCOUCHEMENT: 'Accouchement', AVORTEMENT_SPONTANE: 'Avortement spontané', AVORTEMENT_PROVOQUE: 'Avortement provoqué',
    GROSSESSE_EXTRA_UTERINE: 'Grossesse extra-utérine', MOLE: 'Môle hydatiforme'} as Record<string, string>,
  modeAnterieur: {VOIE_BASSE: 'Voie basse', INSTRUMENTAL: 'Ventouse ou forceps', CESARIENNE: 'Césarienne'} as Record<string, string>,
  etatEnfant: {VIVANT: 'Vivant', DECEDE: 'Décédé après la naissance', MORT_NE: 'Mort-né'} as Record<string, string>,
};

export function ficheVide(): FicheObstetricale {
  return Object.fromEntries(CHAMPS.map(c => [c, null])) as unknown as FicheObstetricale;
}

const CHAMPS = ['salle', 'lit', 'adresseePar', 'motifReference', 'resume', 'entreeLe', 'sortieLe', 'ethnie', 'profession', 'etatMatrimonial',
  'nombreCoepouses', 'nationalite', 'groupeSanguin', 'rhesus', 'testEmmel', 'electrophorese', 'serologieVih', 'pereNom', 'perePrenom', 'pereAge',
  'pereEthnie', 'pereAdresse', 'pereProfession', 'pereNationalite', 'pereTelephone', 'pereGroupeSanguin', 'pereRhesus', 'pereTestEmmel',
  'pereElectrophorese', 'pereSerologieVih', 'atcdMedicaux', 'atcdChirurgicaux', 'atcdFamiliaux', 'atcdGynecologiques',
  'interventionIntergenesique', 'poidsAvantGrossesse', 'tensionSystolique', 'tensionDiastolique', 'muqueuses', 'appareilCardio',
  'appareilRespiratoire', 'appareilDigestif', 'appareilUrinaire', 'appareilLocomoteur', 'entreeSalleTravail', 'surveillancePar',
  'accouchementPar', 'inspection', 'palpation', 'hauteurUterine', 'bruitsCoeur', 'presentationNature', 'presentationOrientation',
  'presentationHauteur', 'colLongueur', 'colDirection', 'colDilatation', 'membranes', 'membranesRompuesLe', 'bassinBiCrete',
  'bassinBitrochanterien', 'bassinConjugueeExterne', 'bassin', 'tailleEntree', 'poidsEntree', 'entreeSystolique', 'entreeDiastolique',
  'temperatureEntree', 'oedemes', 'anemie', 'coeur', 'poumons', 'pronostic', 'dilatationDebut', 'dilatationFin', 'rupture', 'ruptureLe',
  'liquide', 'hauteurPresentationTravail', 'expulsionDebut', 'expulsionFin', 'episiotomie', 'therapeutiques', 'delivranceLe',
  'typeDelivrance', 'pertesSang', 'placentaIntegre', 'placentaPoids', 'placentaAnomalies', 'membranesIntegres', 'pointRupture',
  'cordonLongueur', 'cordonInsertion', 'cordonAnomalies', 'interventionLe', 'interventionNature', 'interventionIndications', 'entreeBloc',
  'debutIntervention', 'extractionFoetus', 'finIntervention', 'operateur', 'aide', 'anesthesiste', 'compteRenduOperatoire'];

/** Champs « date et heure » : envoyés en ISO (Bamako = UTC, sans heure d'été), affichés en datetime-local. */
export const HORAIRES = ['entreeLe', 'sortieLe', 'membranesRompuesLe', 'entreeSalleTravail', 'dilatationDebut', 'dilatationFin', 'ruptureLe',
  'expulsionDebut', 'expulsionFin', 'delivranceLe', 'entreeBloc', 'debutIntervention', 'extractionFoetus', 'finIntervention'] as const;

export function versLocal(iso: string | null | undefined): string | null { return iso ? iso.slice(0, 16) : null; }
export function versIso(local: string | null | undefined): string | null {
  if (!local) return null;
  return local.length === 16 ? `${local}:00Z` : local.endsWith('Z') ? local : `${local}Z`;
}

export function duree(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`;
}

@Injectable({providedIn: 'root'})
export class DossierObstetricalService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/maternite';

  liste(vue: 'EN_COURS' | 'RECENTES', filtre: string, recherche: string, page: number, taille = 25) {
    return this.http.get<PageGrossesses>(`${this.base}/grossesses`, {...this.options(),
      params: {vue, filtre, recherche, page, taille}});
  }
  fiche(grossesse: number) { return this.http.get<VueFiche>(`${this.base}/grossesses/${grossesse}/fiche`, this.options()); }
  enregistrer(grossesse: number, fiche: FicheObstetricale, etape: Etape | null) {
    const params: Record<string, string> = etape ? {etape} : {};
    return this.http.put<VueFiche>(`${this.base}/grossesses/${grossesse}/fiche`, fiche, {...this.options(), params});
  }
  antecedents(patient: number) { return this.http.get<Antecedents>(`${this.base}/patients/${patient}/antecedents`, this.options()); }
  ajouterAntecedent(patient: number, a: FicheAntecedent) {
    return this.http.post<Antecedents>(`${this.base}/patients/${patient}/antecedents`, a, this.options());
  }
  supprimerAntecedent(id: number) { return this.http.delete<Antecedents>(`${this.base}/antecedents/${id}`, this.options()); }
  examenNaissance(nouveauNe: number, e: {perimetreThoracique: number | null; bosseSeroSanguine: boolean | null; lesionsTraumatiques: string | null}) {
    return this.http.put<void>(`${this.base}/nouveau-nes/${nouveauNe}/examen`, e, this.options());
  }
  femme(patient: number) { return this.http.get<DossierFemme>(`${this.base}/femmes/${patient}`, this.options()); }
  enfant(id: number) { return this.http.get<DossierEnfant>(`${this.base}/enfants/${id}`, this.options()); }
  naissance(patient: number) { return this.http.get<DossierEnfant>(`${this.base}/patients/${patient}/naissance`, this.options()); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}
