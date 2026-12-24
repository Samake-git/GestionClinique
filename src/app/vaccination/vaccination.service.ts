import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { jetonWeb } from '../service/session-web';

export type StatutDose = 'FAIT' | 'A_FAIRE' | 'EN_RETARD' | 'A_VENIR' | 'HORS_DELAI';
export type Strategie = 'FIXE' | 'AVANCEE' | 'MOBILE' | 'CAMPAGNE';
export type Moyen = 'APPEL' | 'SMS' | 'VISITE' | 'RELAIS';
export type Resultat = 'JOINT' | 'RDV_PRIS' | 'INJOIGNABLE' | 'REFUS' | 'DEMENAGE' | 'DECEDE';
export type Filtre = 'RETARD' | 'A_FAIRE' | 'SEMAINE' | 'PERDUS' | 'TOUS' | 'SORTIS';

export interface VaccinPlanifie {
  id: number; code: string; antigene: string; dose: number; libelle: string; maladies: string | null; ageJours: number;
  ageMaxJours: number | null; intervalleMinJours: number; voie: string | null; site: string | null; remarque: string | null; actif: boolean; ordre: number;
}
export interface DoseVue {
  id: number | null; le: string; lot: string | null; peremption: string | null; site: string | null; strategie: Strategie | null; externe: boolean;
  lieuExterne: string | null; observation: string | null; mapi: string | null; auteur: string | null; annulee: boolean; motifAnnulation: string | null;
  salleNaissance: boolean;
}
export interface EntreeCarnet {
  vaccinId: number; code: string; antigene: string; dose: number; libelle: string; maladies: string | null; voie: string | null; site: string | null;
  remarque: string | null; ageJours: number; ageLibelle: string; prevueLe: string; limiteLe: string | null; statut: StatutDose; retardJours: number;
  faite: DoseVue | null;
}
export interface Enfant {
  id: number; nom: string; dossier: string | null; naissance: string | null; naissanceEstimee: boolean; age: string; ageMois: number; sexe: string | null;
  telephone: string | null; contact: string | null; contactTelephone: string | null; adresse: string | null;
}
export interface RelanceVue { id: number; le: string; moyen: Moyen; resultat: Resultat; rendezVous: string | null; note: string | null; auteur: string | null; }
export interface Carnet {
  enfant: Enfant; calendrier: EntreeCarnet[]; annulees: DoseVue[]; faites: number; aFaire: number; enRetard: number; completementVaccine: boolean;
  prochainRendezVous: string | null; aDonnerAujourdhui: string[]; relances: RelanceVue[];
}
export interface LigneSuivi {
  enfant: Enfant; doses: string[]; codes: string[]; retardJours: number; prevueLe: string | null; faites: number; completementVaccine: boolean;
  derniereRelance: RelanceVue | null;
}
export interface Suivi { enfants: number; enRetard: number; aFaire: number; semaine: number; perdus: number; sortis: number; complets: number; lignes: LigneSuivi[]; /** Enfants qui répondent au filtre : les 500 premiers sont dans la liste. */ trouves?: number; }
export interface LigneAntigene { code: string; libelle: string; moins12Mois: number; de12a23Mois: number; plus24Mois: number; total: number; }
export interface TableauMois {
  mois: string; doses: LigneAntigene[]; totalDoses: number; enfantsVaccines: number; completementVaccines: number; abandonPenta1Penta3: number | null;
  abandonPenta1RR1: number | null; mapi: number; dosesAvancee: number; enRetard: number; perdus: number;
}
export interface SaisieDose {
  code: string; le: string; lot?: string; peremption?: string | null; site?: string; strategie?: Strategie; externe?: boolean; lieuExterne?: string;
  observation?: string; mapi?: string;
}

export const LIBELLES_MOYEN: Record<Moyen, string> = {APPEL: 'Appel', SMS: 'SMS', VISITE: 'Visite à domicile', RELAIS: 'Relais communautaire'};
export const LIBELLES_RESULTAT: Record<Resultat, string> = {
  JOINT: 'Famille jointe', RDV_PRIS: 'Rendez-vous pris', INJOIGNABLE: 'Injoignable', REFUS: 'Refus', DEMENAGE: 'A déménagé', DECEDE: 'Décédé',
};
export const LIBELLES_STRATEGIE: Record<Strategie, string> = {FIXE: 'Poste fixe', AVANCEE: 'Stratégie avancée', MOBILE: 'Équipe mobile', CAMPAGNE: 'Campagne'};

@Injectable({providedIn: 'root'})
export class VaccinationService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/vaccination';

  calendrier() { return this.http.get<VaccinPlanifie[]>(`${this.base}/calendrier`, this.options()); }
  regler(id: number, r: Partial<Pick<VaccinPlanifie, 'actif' | 'ageJours' | 'ageMaxJours' | 'intervalleMinJours' | 'remarque'>>) {
    return this.http.put<VaccinPlanifie>(`${this.base}/calendrier/${id}`, r, this.options());
  }
  carnet(patient: number) { return this.http.get<Carnet>(`${this.base}/patients/${patient}/carnet`, this.options()); }
  enregistrer(patient: number, s: SaisieDose) { return this.http.post<Carnet>(`${this.base}/patients/${patient}/doses`, s, this.options()); }
  annuler(dose: number, motif: string) { return this.http.post<Carnet>(`${this.base}/doses/${dose}/annuler`, {motif}, this.options()); }
  relancer(patient: number, r: {moyen: Moyen; resultat: Resultat; rendezVous: string | null; note: string}) {
    return this.http.post<Carnet>(`${this.base}/patients/${patient}/relances`, r, this.options());
  }
  suivi(filtre: Filtre, recherche = '') { return this.http.get<Suivi>(`${this.base}/suivi`, {...this.options(), params: {filtre, recherche}}); }
  tableau(mois: string) { return this.http.get<TableauMois>(`${this.base}/tableau`, {...this.options(), params: {mois}}); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}

/** Le sexe est noté « M/F » ou « Homme/Femme » selon l'écran qui a créé la fiche. */
export function sexeEnfant(sexe: string | null): string {
  const s = (sexe ?? '').trim().toUpperCase();
  return s.startsWith('F') ? 'Fille' : s.startsWith('M') || s.startsWith('H') || s.startsWith('G') ? 'Garçon' : '';
}
