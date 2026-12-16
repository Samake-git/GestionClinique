import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type StatutAppareil = 'EN_SERVICE' | 'EN_PANNE' | 'MAINTENANCE' | 'HORS_SERVICE';
export type EtatControle = 'SANS_CONTROLE' | 'CONFORME' | 'ALERTE' | 'A_FAIRE' | 'A_REFAIRE' | 'REJETE';
export type StatutMesure = 'ACCEPTE' | 'ALERTE' | 'REJETE';
export type NatureIntervention = 'MAINTENANCE' | 'ETALONNAGE' | 'PANNE' | 'REPARATION' | 'MISE_HORS_SERVICE' | 'REMISE_EN_SERVICE';

export const statutsAppareil: Record<StatutAppareil, string> = {
  EN_SERVICE: 'En service', EN_PANNE: 'En panne', MAINTENANCE: 'En maintenance', HORS_SERVICE: 'Hors service',
};
export const etatsControle: Record<EtatControle, string> = {
  SANS_CONTROLE: 'Sans contrôle', CONFORME: 'Contrôle conforme', ALERTE: 'Alerte 1-2s', A_FAIRE: 'Contrôle du jour à passer',
  A_REFAIRE: 'Contrôle à repasser', REJETE: 'Contrôle rejeté',
};
export const statutsMesure: Record<StatutMesure, string> = {ACCEPTE: 'Conforme', ALERTE: 'Alerte', REJETE: 'Rejeté'};
export const naturesIntervention: Record<NatureIntervention, string> = {
  MAINTENANCE: 'Maintenance préventive', ETALONNAGE: 'Étalonnage', PANNE: 'Panne', REPARATION: 'Réparation',
  MISE_HORS_SERVICE: 'Mise hors service', REMISE_EN_SERVICE: 'Remise en service',
};
/** Signification des règles de Westgard, pour l’aide affichée à côté des résultats. */
export const reglesWestgard: Record<string, string> = {
  '1-2s': 'Une valeur au-delà de 2 écarts-types : alerte, vérifiez la série.',
  '1-3s': 'Une valeur au-delà de 3 écarts-types : erreur aléatoire.',
  '2-2s': 'Deux valeurs consécutives au-delà de 2 écarts-types du même côté : erreur systématique.',
  'R-4s': 'Deux valeurs consécutives de part et d’autre de 2 écarts-types : erreur aléatoire.',
  '4-1s': 'Quatre valeurs consécutives au-delà d’un écart-type du même côté : dérive.',
  '10x': 'Dix valeurs consécutives du même côté de la cible : biais.',
};

export interface ExamenAppareil { id: number; nom: string; }
export interface Appareil {
  id: number; nom: string; fabricant: string | null; modele: string | null; numeroSerie: string | null; section: string | null;
  statut: StatutAppareil; miseEnService: string | null; frequenceMaintenance: number | null; frequenceEtalonnage: number | null;
  derniereMaintenance: string | null; dernierEtalonnage: string | null; prochaineMaintenance: string | null;
  prochainEtalonnage: string | null; maintenanceEnRetard: boolean; etalonnageEnRetard: boolean; notes: string | null;
  examens: ExamenAppareil[]; controlesActifs: number; etatControle: EtatControle;
}
export interface AppareilSaisie {
  nom: string; fabricant: string | null; modele: string | null; numeroSerie: string | null; section: string | null;
  miseEnService: string | null; frequenceMaintenance: number | null; frequenceEtalonnage: number | null; notes: string | null;
  typeIds: number[];
}
export interface Intervention {
  id: number; nature: NatureIntervention; date: string; description: string; intervenant: string | null; enregistreLe: string; auteur: number;
}
export interface MesureControle {
  id: number; valeur: number; z: number; statut: StatutMesure; regles: string | null; mesureLe: string; auteur: number;
  commentaire: string | null; actionCorrective: string | null; actionLe: string | null;
}
export interface Controle {
  id: number; appareilId: number; appareil: string; statutAppareil: StatutAppareil; typeId: number; examen: string; parametre: string;
  codeParametre: string | null; unite: string | null; niveau: string; lot: string; fabricant: string | null; peremption: string | null;
  perime: boolean; peremptionProche: boolean; cible: number; ecartType: number; actif: boolean; derniere: MesureControle | null;
  etat: EtatControle | null;
}
export interface ControleSaisie {
  appareilId: number | null; typeId: number | null; parametre: string; unite: string | null; niveau: string; lot: string;
  fabricant: string | null; peremption: string | null; cible: number | null; ecartType: number | null; actif: boolean;
}
export interface Statistiques { n: number; moyenne: number | null; ecartType: number | null; cv: number | null; biais: number | null; }
export interface Serie { controle: Controle; jours: number; mesures: MesureControle[]; statistiques: Statistiques; }
export interface AppareilDisponible {
  id: number; nom: string; statut: StatutAppareil; etatControle: EtatControle; bloque: boolean; message: string | null;
}

/** Appareils du laboratoire, contrôle interne de qualité (Westgard) et maintenance. */
@Injectable({providedIn: 'root'})
export class QualiteLaboService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/laboratoire/qualite';

  appareils() { return this.http.get<Appareil[]>(`${this.url}/appareils`, this.options()); }

  enregistrerAppareil(saisie: AppareilSaisie, id?: number) {
    return id ? this.http.put<Appareil>(`${this.url}/appareils/${id}`, saisie, this.options())
      : this.http.post<Appareil>(`${this.url}/appareils`, saisie, this.options());
  }

  interventions(appareilId: number) {
    return this.http.get<Intervention[]>(`${this.url}/appareils/${appareilId}/interventions`, this.options());
  }

  intervenir(appareilId: number, saisie: {nature: NatureIntervention; date: string | null; description: string; intervenant: string | null}) {
    return this.http.post<Appareil>(`${this.url}/appareils/${appareilId}/interventions`, saisie, this.options());
  }

  disponibles(typeId: number) {
    return this.http.get<AppareilDisponible[]>(`${this.url}/disponibles`, {...this.options(), params: {typeId}});
  }

  controles() { return this.http.get<Controle[]>(`${this.url}/controles`, this.options()); }

  enregistrerControle(saisie: ControleSaisie, id?: number) {
    return id ? this.http.put<Controle>(`${this.url}/controles/${id}`, saisie, this.options())
      : this.http.post<Controle>(`${this.url}/controles`, saisie, this.options());
  }

  serie(controleId: number, jours: number) {
    return this.http.get<Serie>(`${this.url}/controles/${controleId}/mesures`, {...this.options(), params: {jours}});
  }

  mesurer(controleId: number, valeur: number, commentaire: string) {
    return this.http.post<MesureControle>(`${this.url}/controles/${controleId}/mesures`, {valeur, commentaire}, this.options());
  }

  actionCorrective(mesureId: number, action: string) {
    return this.http.put<MesureControle>(`${this.url}/mesures/${mesureId}/action`, {action}, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
