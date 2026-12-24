import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PriseEnChargeVue } from './assurance.service';
import { ModeReglement } from './caisse.service';

export type EtatLit = 'LIBRE' | 'OCCUPE' | 'NETTOYAGE' | 'HORS_SERVICE';
export type CategorieChambre = 'COMMUNE' | 'INDIVIDUELLE' | 'VIP' | 'SOINS_INTENSIFS';
export type ModeSortie = 'DOMICILE' | 'TRANSFERT_EXTERNE' | 'CONTRE_AVIS_MEDICAL' | 'DECES';

export interface Occupant {
  sejourId: number; sejourNumero?: number;
  patientId: number;
  patient: string;
  numeroDossier: string | null;
  entreeLe: string;
  sortiePrevue: string | null;
  sortieDepassee?: boolean;
  medecinReferent?: string | null;
}
export interface LitPlan { id: number; numero: string; etat: EtatLit; occupant: Occupant | null; }
export interface ChambrePlan { id: number; numero: string; categorie: CategorieChambre; tarifNuitee: number; actif: boolean; lits: LitPlan[]; }
export interface UnitePlan { id: number; nom: string; description: string | null; actif: boolean; chambres: ChambrePlan[]; }
export interface Compteurs { total: number; libres: number; occupes: number; nettoyage: number; horsService: number; tauxOccupation: number; }
export interface PlanLits { compteurs: Compteurs; unites: UnitePlan[]; }

export interface ResumeSejour {
  id: number;
  patientId: number;
  patient: string;
  numeroDossier: string | null;
  unite: string;
  chambre: string;
  lit: string;
  motif: string;
  entreeLe: string;
  sortiePrevue: string | null;
  sortieLe: string | null;
  modeSortie: ModeSortie | null;
  jours: number;
  sortieDepassee?: boolean;
  medecinReferent?: string | null;
}
export interface PlacementSejour {
  id: number; unite: string; chambre: string; lit: string; debut: string; fin: string | null;
  tarifNuitee: number; nuits: number; montant: number; motif: string | null;
}
export interface ActeSejour {
  id: number; libelle: string; quantite: number; prixUnitaire: number; montant: number; ajouteLe: string;
  auteur: number | null; annuleLe: string | null; motifAnnulation: string | null;
}
export interface RecuSejour {
  id: number; montant: number; mode: ModeReglement; datePaiement: string; caissierId: number | null; caissierAffiche?: string;
  referenceExterne: string | null; annuleLe: string | null; annulePar: number | null; motifAnnulation: string | null;
}
export interface FacturationSejour {
  nuitees: number; actes: number; total: number; encaisse: number; reste: number; paiements: RecuSejour[];
  partAssureur: number; priseEnCharge: PriseEnChargeVue | null;
}
export interface DossierSejour {
  id: number; numero?: number;
  patientId: number;
  patient: string;
  numeroDossier: string | null;
  litId: number;
  unite: string;
  chambre: string;
  lit: string;
  motif: string;
  medecinReferent: string | null;
  medecinId?: number | null;
  entreeLe: string;
  sortiePrevue: string | null;
  sortieDepassee?: boolean;
  sortieLe: string | null;
  modeSortie: ModeSortie | null;
  resumeSortie: string | null;
  enCours: boolean;
  placements: PlacementSejour[];
  actes: ActeSejour[];
  facturation: FacturationSejour;
}
export interface Admission { patientId: number; litId: number; motif: string; medecinReferent: string | null; medecinId?: number | null; sortiePrevue: string | null; }
export interface CorrectionSejour { motif: string; medecinId: number | null; medecinReferent: string | null; sortiePrevue: string | null; }
export interface FicheChambre {
  uniteId?: number; numero: string; categorie: CategorieChambre; tarifNuitee: number | null; nombreLits?: number | null; actif?: boolean;
}
export interface PageServeur<T> { items: T[]; suite: boolean; }

export const libellesEtats: Record<EtatLit, string> = {
  LIBRE: 'Libre', OCCUPE: 'Occupé', NETTOYAGE: 'À nettoyer', HORS_SERVICE: 'Hors service',
};
export const libellesCategories: Record<CategorieChambre, string> = {
  COMMUNE: 'Salle commune', INDIVIDUELLE: 'Individuelle', VIP: 'VIP', SOINS_INTENSIFS: 'Soins intensifs',
};
export const libellesSorties: Record<ModeSortie, string> = {
  DOMICILE: 'Retour à domicile', TRANSFERT_EXTERNE: 'Transfert vers une autre structure',
  CONTRE_AVIS_MEDICAL: 'Sortie contre avis médical', DECES: 'Décès',
};

@Injectable({providedIn: 'root'})
export class HospitalisationService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/hospitalisation';

  plan() { return this.http.get<PlanLits>(`${this.base}/plan`, this.options()); }

  creerUnite(fiche: {nom: string; description: string | null}) {
    return this.http.post<PlanLits>(`${this.base}/unites`, fiche, this.options());
  }

  modifierUnite(id: number, fiche: {nom: string; description: string | null; actif: boolean}) {
    return this.http.put<PlanLits>(`${this.base}/unites/${id}`, fiche, this.options());
  }

  creerChambre(fiche: FicheChambre) { return this.http.post<PlanLits>(`${this.base}/chambres`, fiche, this.options()); }

  modifierChambre(id: number, fiche: FicheChambre) {
    return this.http.put<PlanLits>(`${this.base}/chambres/${id}`, fiche, this.options());
  }

  creerLit(chambreId: number, numero: string) {
    return this.http.post<PlanLits>(`${this.base}/lits`, {chambreId, numero}, this.options());
  }

  changerEtat(litId: number, etat: EtatLit) {
    return this.http.post<PlanLits>(`${this.base}/lits/${litId}/etat`, {etat}, this.options());
  }

  sejours(enCours: boolean, recherche: string, page: number): Observable<PageServeur<ResumeSejour>> {
    return this.http.get<ResumeSejour[]>(`${this.base}/sejours`,
      {...this.options(), params: {enCours, recherche, page}, observe: 'response'})
      .pipe(map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  sejour(id: number) { return this.http.get<DossierSejour>(`${this.base}/sejours/${id}`, this.options()); }

  admettre(admission: Admission) { return this.http.post<DossierSejour>(`${this.base}/sejours`, admission, this.options()); }

  corriger(id: number, correction: CorrectionSejour) {
    return this.http.put<DossierSejour>(`${this.base}/sejours/${id}`, correction, this.options());
  }

  /** Compte rendu imprimable, une fois la sortie enregistrée. */
  compteRendu(id: number) { return this.http.get(`${this.base}/sejours/${id}/compte-rendu`, {...this.options(), responseType: 'blob'}); }

  transferer(id: number, litId: number, motif: string) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/transfert`, {litId, motif}, this.options());
  }

  sortir(id: number, mode: ModeSortie, resume: string | null) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/sortie`, {mode, resume}, this.options());
  }

  ajouterActe(id: number, acte: {libelle: string; quantite: number; prixUnitaire: number}) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/actes`, acte, this.options());
  }

  annulerActe(id: number, acte: number, motif: string) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/actes/${acte}/annuler`, {motif}, this.options());
  }

  encaisser(id: number, reglement: {montant: number; mode: ModeReglement; reference: string; referenceExterne: string | null}) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/paiements`, reglement, this.options());
  }

  annulerReglement(id: number, reglement: number, motif: string) {
    return this.http.post<DossierSejour>(`${this.base}/sejours/${id}/paiements/${reglement}/annuler`, {motif}, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
