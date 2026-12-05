import { HttpErrorResponse } from '@angular/common/http';

export type CodeModule = 'ACCUEIL' | 'CONSULTATIONS' | 'LABORATOIRE' | 'PHARMACIE' | 'RENDEZ_VOUS' | 'HOSPITALISATION' | 'ASSURANCES' | 'SOINS' | 'MATERNITE' | 'REEDUCATION';
export type EtatAbonnement = 'ACTIF' | 'A_RENOUVELER' | 'EXPIRE' | 'SUSPENDU' | 'SANS_ECHEANCE' | 'SANS_MODULE';
export type StatutModule = 'ACTIF' | 'RESILIATION_PROGRAMMEE' | 'ACTIVATION_EN_ATTENTE' | 'DISPONIBLE' | 'TARIF_A_DEFINIR';
export type NatureFacture = 'SOUSCRIPTION' | 'RENOUVELLEMENT' | 'ACTIVATION' | 'CONSOMMATION';
export type StatutFacture = 'EMISE' | 'PAYEE' | 'ANNULEE';
export type MoyenPaiement = 'ORANGE_MONEY' | 'MOOV_MONEY' | 'ESPECES' | 'VIREMENT' | 'CHEQUE';
export type StatutPaiement = 'EN_ATTENTE' | 'REUSSI' | 'ECHOUE' | 'EXPIRE';

export interface ModuleAbonnement {
  code: CodeModule; libelle: string; description: string; tarifMensuel: number | null;
  statut: StatutModule; dateEffet: string | null; demandeId: number | null; factureId: number | null;
  usage: Usage | null;
}
/** Prix à l’usage d’un module : unités incluses chaque mois, puis prix par unité supplémentaire. */
export interface Usage { unite: string; unites: string; prixUnitaire: number; franchiseMensuelle: number; }
export interface LigneConsommation {
  module: CodeModule; libelle: string; unites: string; quantite: number; franchise: number; facturable: number;
  prixUnitaire: number; montant: number;
}
export interface Consommation {
  mois: string; debut: string; fin: string; enCours: boolean; lignes: LigneConsommation[]; total: number; devise: string;
  parJour: {jour: string; quantite: number}[]; facture: FactureResume | null;
}
export interface MoyenPaiementKeneyaso {
  id: number | null; type: MoyenPaiement; libelle: string; titulaire: string | null; numero: string | null;
  instructions: string; actif: boolean; ordre: number;
}
export type StatutDeclaration = 'A_VERIFIER' | 'VALIDEE' | 'REFUSEE';
export interface DeclarationPaiement {
  id: number; structureId: number; structureNom: string | null; factureId: number; factureNumero: string | null;
  moyenId: number; moyenLibelle: string; moyenType: MoyenPaiement; montant: number; devise: string; reference: string;
  commentaire: string | null; justificatifNom: string; justificatifType: string; justificatifTaille: number;
  statut: StatutDeclaration; declareLe: string; declarePar: string; verifieLe: string | null; verifiePar: string | null;
  motifRefus: string | null;
}
/** Couleur et icône de chaque famille de moyen de paiement. */
export const APPARENCE_MOYEN: Record<MoyenPaiement, {icone: string; teinte: string; fond: string}> = {
  ORANGE_MONEY: {icone: 'smartphone', teinte: '#e35d00', fond: '#fff1e6'},
  MOOV_MONEY: {icone: 'phone_iphone', teinte: '#0a5db8', fond: '#e8f1fc'},
  VIREMENT: {icone: 'account_balance', teinte: '#4b3fb5', fond: '#efedfd'},
  ESPECES: {icone: 'payments', teinte: '#12784f', fond: '#e5f6ee'},
  CHEQUE: {icone: 'receipt_long', teinte: '#475569', fond: '#eef1f5'},
};
export function taille(octets: number): string {
  return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

export interface TarifPlateforme {
  module: CodeModule; libelle: string; montantMensuel: number | null; prixUnitaire: number; franchiseMensuelle: number;
  unite: string; unites: string;
}
export interface DemandeModule {
  id: number; type: 'ACTIVATION' | 'RESILIATION'; module: CodeModule; libelle: string;
  statut: string; dateEffet: string | null; factureId: number | null; creeLe: string; creePar: string;
}
export interface FactureResume {
  id: number; numero: string; nature: NatureFacture; statut: StatutFacture; module: CodeModule | null;
  periodeDebut: string; periodeFin: string; mois: number; dateEmission: string; dateEcheance: string;
  montantTtc: number; devise: string; paiementEnCours: boolean; structureId: number; structureNom: string | null;
}
export interface Paiement {
  id: number; factureId: number; factureNumero: string; moyen: MoyenPaiement; statut: StatutPaiement;
  montant: number; devise: string; telephone: string | null; referenceInterne: string; referenceOperateur: string | null;
  recuNumero: string | null; initieLe: string; confirmeLe: string | null; message: string | null;
  anomalie: string | null; effet: string | null; enregistrePar: string | null;
}
export interface Partie { nom: string; adresse: string | null; telephone: string | null; email: string | null; identifiant: string | null; }
export interface LigneFacture { module: CodeModule; designation: string; tarifMensuel: number; quantite: string; montant: number; }
export interface FactureDetail {
  resume: FactureResume; lignes: LigneFacture[]; montantHt: number; tauxTva: number; montantTva: number; montantTtc: number;
  payeeLe: string | null; motifAnnulation: string | null; emetteur: Partie; client: Partie; paiements: Paiement[];
}
export interface Recu { paiement: Paiement; facture: FactureDetail; }
export interface Rappel { echeance: string; palier: number; envoyeLe: string; objet: string; courrielEnvoye: boolean; }
export interface Abonnement {
  structureId: number; structure: string; etat: EtatAbonnement; active: boolean; jusquau: string | null;
  joursRestants: number | null; coutMensuel: number; tarifsComplets: boolean; devise: string;
  modules: ModuleAbonnement[]; demandes: DemandeModule[]; facturesOuvertes: FactureResume[];
  abonnementEnCours: boolean; mobileMoneyDisponible: boolean; simulation: boolean; durees: number[];
  tauxTva: number; fenetreRenouvellementJours: number; rappels: Rappel[];
}
export interface EtatPersonnel { etat: EtatAbonnement; jusquau: string | null; joursRestants: number | null; message: string | null; }
export interface RapportEcheances {
  date: string; resiliationsAppliquees: number; facturesGenerees: number; activationsExpirees: number;
  rappelsEnvoyes: number; paiementsClos: number; facturesConsommation: number; erreurs: string[];
}

export const LIBELLES_ETAT: Record<EtatAbonnement, string> = {
  ACTIF: 'Actif', A_RENOUVELER: 'À renouveler', EXPIRE: 'Expiré', SUSPENDU: 'Suspendu',
  SANS_ECHEANCE: 'Sans échéance', SANS_MODULE: 'Aucun module',
};
export const LIBELLES_NATURE: Record<NatureFacture, string> = {
  SOUSCRIPTION: 'Souscription', RENOUVELLEMENT: 'Renouvellement', ACTIVATION: 'Ajout de module', CONSOMMATION: 'Consommation',
};
export const LIBELLES_STATUT_FACTURE: Record<StatutFacture, string> = { EMISE: 'À régler', PAYEE: 'Réglée', ANNULEE: 'Annulée' };
export const LIBELLES_MOYEN: Record<MoyenPaiement, string> = {
  ORANGE_MONEY: 'Orange Money', MOOV_MONEY: 'Moov Money', ESPECES: 'Espèces', VIREMENT: 'Virement', CHEQUE: 'Chèque',
};
export const LIBELLES_STATUT_PAIEMENT: Record<StatutPaiement, string> = {
  EN_ATTENTE: 'En attente de validation', REUSSI: 'Réussi', ECHOUE: 'Échoué', EXPIRE: 'Expiré',
};

export function fcfa(montant: number | null | undefined): string {
  return montant == null ? '—' : `${montant.toLocaleString('fr-FR')} FCFA`;
}

/** Message lisible renvoyé par l’API (champ « detail »), sinon un message par défaut. */
export function messageErreur(erreur: unknown, defaut: string): string {
  if (erreur instanceof HttpErrorResponse) {
    const detail = erreur.error?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (erreur.status === 0) return 'Connexion au serveur impossible. Vérifiez le réseau et réessayez.';
    if (erreur.status === 403) return 'Action réservée à l’administrateur de la structure.';
  }
  return defaut;
}
