import { HttpErrorResponse } from '@angular/common/http';

export type TypeRetour = 'PROBLEME' | 'AMELIORATION' | 'QUESTION' | 'AUTRE';
export type Urgence = 'FAIBLE' | 'NORMALE' | 'HAUTE' | 'BLOQUANT';
export type StatutRetour = 'NOUVEAU' | 'EN_COURS' | 'RESOLU' | 'NON_RETENU';

export interface Retour {
  id: number;
  structureId: number;
  structureNom: string;
  auteurNom: string;
  auteurRole: string | null;
  type: TypeRetour;
  module: string;
  titre: string;
  description: string;
  urgence: Urgence;
  page: string | null;
  statut: StatutRetour;
  reponse: string | null;
  reponduPar: string | null;
  reponduLe: string | null;
  creeLe: string;
  misAJourLe: string;
  reponseLue: boolean;
}

export interface SyntheseRetours {
  nouveaux: number;
  enCours: number;
  resolus: number;
  nonRetenus: number;
  retours: Retour[];
}

export const TYPES: {valeur: TypeRetour; libelle: string; aide: string; icone: string}[] = [
  {valeur: 'PROBLEME', libelle: 'Un problème', aide: 'Quelque chose ne marche pas ou bloque le travail', icone: 'report_problem'},
  {valeur: 'AMELIORATION', libelle: 'Une idée', aide: 'Une amélioration ou une fonction qui vous manque', icone: 'lightbulb'},
  {valeur: 'QUESTION', libelle: 'Une question', aide: 'Vous ne savez pas comment faire quelque chose', icone: 'help'},
  {valeur: 'AUTRE', libelle: 'Autre chose', aide: 'Une remarque, un compliment…', icone: 'chat'},
];

export const URGENCES: {valeur: Urgence; libelle: string}[] = [
  {valeur: 'FAIBLE', libelle: 'Peut attendre'},
  {valeur: 'NORMALE', libelle: 'Normale'},
  {valeur: 'HAUTE', libelle: 'Gêne beaucoup le travail'},
  {valeur: 'BLOQUANT', libelle: 'Bloque tout le travail'},
];

export const STATUTS: Record<StatutRetour, {libelle: string; classe: string}> = {
  NOUVEAU: {libelle: 'Envoyé', classe: 'nouveau'},
  EN_COURS: {libelle: 'En cours de traitement', classe: 'en-cours'},
  RESOLU: {libelle: 'Résolu', classe: 'resolu'},
  NON_RETENU: {libelle: 'Non retenu', classe: 'non-retenu'},
};

export const libelleType = (t: TypeRetour) => TYPES.find(x => x.valeur === t)?.libelle ?? t;
export const iconeType = (t: TypeRetour) => TYPES.find(x => x.valeur === t)?.icone ?? 'chat';
export const libelleUrgence = (u: Urgence) => URGENCES.find(x => x.valeur === u)?.libelle ?? u;

export function erreurRetour(erreur: unknown, defaut: string): string {
  if (erreur instanceof HttpErrorResponse) {
    const detail = erreur.error?.detail ?? erreur.error?.message ?? erreur.error?.erreur;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (erreur.status === 0) return 'Connexion au serveur impossible. Vérifiez le réseau et réessayez.';
    if (erreur.status === 429) return 'Vous avez déjà envoyé beaucoup de retours aujourd’hui. Réessayez demain.';
  }
  return defaut;
}
