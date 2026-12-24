import { ContexteSaisie, saisieDe } from '../hors-ligne/regles-hors-ligne';
import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type TypeLigne = 'MEDICAMENT' | 'SOIN';
export type Provenance = 'STRUCTURE' | 'PATIENT';
export type Voie = 'ORALE' | 'INTRAVEINEUSE' | 'INTRAMUSCULAIRE' | 'SOUS_CUTANEE' | 'CUTANEE' | 'INHALEE' | 'RECTALE' | 'AUTRE';
export type StatutAdministration = 'ADMINISTRE' | 'NON_ADMINISTRE' | 'REFUSE';
export type EtatPrise = 'A_FAIRE' | 'EN_RETARD' | StatutAdministration;
export type CategorieTransmission = 'OBSERVATION' | 'SOIN' | 'INCIDENT' | 'CONSIGNE';

export interface Prise {
  ligneId: number; type: TypeLigne; libelle: string; detail: string; provenance: Provenance | null; heure: string; siBesoin: boolean;
  etat: EtatPrise; administrationId: number | null; faiteLe: string | null; auteur: string | null; commentaire: string | null;
}
export interface LigneTraitement {
  id: number; type: TypeLigne; libelle: string; medicamentId: number | null; provenance: Provenance | null; dose: string | null;
  voie: Voie | null; horaires: string[]; siBesoin: boolean; quantiteParPrise: number; prixUnitaire: number; tarif: number;
  debut: string; fin: string | null; instructions: string | null; prescripteur: string | null; creeLe: string;
  arreteLe: string | null; motifArret: string | null; stock: number | null;
}
/** Feuille de température : tous les relevés du séjour (du plus ancien au plus récent) et les traitements prescrits. */
export interface FeuilleTemperature {
  sejourId: number; sejourNumero?: number; patientId: number; patient: string; numeroDossier: string | null; dateNaissance: string | null; sexe: string | null;
  unite: string; chambre: string; lit: string; motif: string; medecinReferent: string | null; entreeLe: string; sortieLe: string | null;
  constantes: Constante[]; lignes: LigneTraitement[];
  nom: string | null; prenom: string | null; age: number | null; adresse: string | null; profession: string | null; ethnie: string | null;
  poids: string | null; taille: number | null; groupeSanguin: string | null; allergies: string | null;
}
export interface Administration {
  id: number; ligneId: number; libelle: string; prevueLe: string | null; faiteLe: string; statut: StatutAdministration; quantite: number;
  commentaire: string | null; auteur: string | null; facture: boolean; annuleLe: string | null; motifAnnulation: string | null;
}
export interface Constante {
  id: number; priseLe: string; temperature: number | null; tensionSystolique: number | null; tensionDiastolique: number | null;
  pouls: number | null; frequenceRespiratoire: number | null; saturation: number | null; glycemie: number | null; diurese: number | null;
  douleur: number | null; commentaire: string | null; auteur: string | null;
}
export interface TransmissionSoin { id: number; categorie: CategorieTransmission; texte: string; creeLe: string; auteur: string | null; }
export interface LigneTableau {
  sejourId: number; sejourNumero?: number; patientId: number; patient: string; unite: string; chambre: string; lit: string; motif: string;
  traitementsActifs: number; prises: Prise[]; derniereConstante: Constante | null;
}
export interface FicheSoins {
  sejourId: number; sejourNumero?: number; patientId: number; patient: string; numeroDossier: string | null; unite: string; chambre: string; lit: string;
  motif: string; medecinReferent: string | null; entreeLe: string; enCours: boolean; jour: string; lignes: LigneTraitement[];
  planning: Prise[]; administrations: Administration[]; constantes: Constante[]; transmissions: TransmissionSoin[];
  /** Absentes d’une fiche gardée sur le poste avant cette version. */
  allergies?: string[]; allergiesMedicamenteuses?: string[];
}
export interface MedicamentDisponible {
  id: number; nom: string; forme: string | null; dosage: string | null; presentation: string | null; prixVente: number; stock: number;
}
export interface NouvelleLigne {
  type: TypeLigne; medicamentId: number | null; libelle: string; provenance: Provenance | null; dose: string | null; voie: Voie | null;
  horaires: string[]; quantiteParPrise: number | null; tarif: number | null; debut: string | null; fin: string | null;
  instructions: string | null; prescripteur: string | null;
}
export type NouvellesConstantes = Partial<Record<'temperature' | 'tensionSystolique' | 'tensionDiastolique' | 'pouls'
  | 'frequenceRespiratoire' | 'saturation' | 'glycemie' | 'diurese' | 'douleur', number | null>> & {commentaire?: string | null};

export const libellesVoies: Record<Voie, string> = {
  ORALE: 'Orale', INTRAVEINEUSE: 'Intraveineuse (IV)', INTRAMUSCULAIRE: 'Intramusculaire (IM)', SOUS_CUTANEE: 'Sous-cutanée (SC)',
  CUTANEE: 'Cutanée', INHALEE: 'Inhalée', RECTALE: 'Rectale', AUTRE: 'Autre',
};
export const libellesEtats: Record<EtatPrise, string> = {
  A_FAIRE: 'À faire', EN_RETARD: 'En retard', ADMINISTRE: 'Fait', NON_ADMINISTRE: 'Non fait', REFUSE: 'Refusé',
};
export const libellesCategories: Record<CategorieTransmission, string> = {
  OBSERVATION: 'Observation', SOIN: 'Soin réalisé', INCIDENT: 'Incident', CONSIGNE: 'Consigne',
};

@Injectable({providedIn: 'root'})
export class SoinsService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/soins';

  tableau(jour: string) { return this.http.get<LigneTableau[]>(`${this.base}/tableau`, {...this.options(), params: {jour}}); }
  feuilleTemperature(sejour: number) { return this.http.get<FeuilleTemperature>(`${this.base}/sejours/${sejour}/temperature`, this.options()); }
  fiche(sejour: number, jour: string) { return this.http.get<FicheSoins>(`${this.base}/sejours/${sejour}`, {...this.options(), params: {jour}}); }
  medicaments(recherche: string) {
    return this.http.get<MedicamentDisponible[]>(`${this.base}/medicaments`, {...this.options(), params: {recherche}});
  }
  prescrire(sejour: number, ligne: NouvelleLigne, x?: ContexteSaisie) { return this.http.post<FicheSoins>(`${this.base}/sejours/${sejour}/lignes`, ligne, this.options(x)); }
  arreter(ligne: number, motif: string, x?: ContexteSaisie) { return this.http.post<FicheSoins>(`${this.base}/lignes/${ligne}/arret`, {motif}, this.options(x)); }
  administrer(ligne: number, demande: {prevueLe: string | null; statut: StatutAdministration; commentaire: string | null; reference: string}, x?: ContexteSaisie) {
    return this.http.post<FicheSoins>(`${this.base}/lignes/${ligne}/administrations`, demande, this.options(x));
  }
  annuler(administration: number, motif: string) {
    return this.http.post<FicheSoins>(`${this.base}/administrations/${administration}/annuler`, {motif}, this.options());
  }
  constantes(sejour: number, mesures: NouvellesConstantes, x?: ContexteSaisie) {
    return this.http.post<FicheSoins>(`${this.base}/sejours/${sejour}/constantes`, mesures, this.options(x));
  }
  transmettre(sejour: number, categorie: CategorieTransmission, texte: string, x?: ContexteSaisie) {
    return this.http.post<FicheSoins>(`${this.base}/sejours/${sejour}/transmissions`, {categorie, texte}, this.options(x));
  }

  private options(contexte: ContexteSaisie = {}) {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}, context: saisieDe(contexte)};
  }
}

/** Date du jour à Bamako (UTC+0), au format AAAA-MM-JJ. */
export function aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

export function decaler(jour: string, jours: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

/** Heure « HH:mm » à Bamako (UTC+0). */
export function heure(iso: string): string { return iso.slice(11, 16); }
