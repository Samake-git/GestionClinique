import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type StatutDepense = 'A_VALIDER' | 'VALIDEE' | 'PAYEE' | 'REJETEE' | 'ANNULEE';
export type ModePaiementDepense = 'ESPECES' | 'MOBILE_MONEY' | 'CHEQUE' | 'VIREMENT' | 'CARTE';
export type GroupeCategorie = 'ACHATS' | 'PERSONNEL' | 'FONCTIONNEMENT' | 'EQUIPEMENT' | 'SERVICES' | 'IMPOTS' | 'FINANCIER' | 'AUTRE';

export interface Categorie { id: number; libelle: string; compte: string | null; groupe: GroupeCategorie; groupeLibelle: string; budgetMensuel: number; actif: boolean; }
export interface Fournisseur { id: number; nom: string; telephone: string | null; adresse: string | null; nif: string | null; comptePaiement: string | null; note: string | null; actif: boolean; }
export interface Depense {
  id: number; numero: string; dateDepense: string; categorieId: number; categorie: string; compte: string | null;
  fournisseurId: number | null; fournisseur: string | null; beneficiaire: string | null; libelle: string; montant: number; service: string;
  pieceReference: string | null; note: string | null; statut: StatutDepense; demandeurId: number | null; demandeurNom: string | null; creeLe: string;
  valideParNom: string | null; valideLe: string | null; motifRejet: string | null; payeParNom: string | null; payeLe: string | null;
  modePaiement: ModePaiementDepense | null; referencePaiement: string | null; annuleLe: string | null; motifAnnulation: string | null;
  periode: string | null; justificatifNom: string | null; validationOffice: boolean;
}
export interface Recurrente {
  id: number; libelle: string; categorieId: number; categorie: string; fournisseurId: number | null; fournisseur: string | null; montant: number;
  service: string; jour: number; actif: boolean; dernierePeriode: string | null; aEnregistrer: boolean;
}
export interface Pagee { elements: Depense[]; total: number; page: number; pages: number; montantTotal: number; }
export interface LigneCategorie { id: number; libelle: string; compte: string | null; groupe: string; montant: number; budget: number; consommation: number | null; }
export interface TableauDepenses {
  mois: string; paye: number; engage: number; aValider: number; nombreAValider: number; montantAValider: number; nombreAPayer: number; montantAPayer: number;
  recettes: number; resultat: number; budgetTotal: number; parCategorie: LigneCategorie[]; parService: {cle: string; montant: number}[];
  parMode: {cle: string; montant: number}[]; douzeMois: {mois: string; recettes: number; depenses: number}[];
  tresorerie: {jour: string; encaisseEspeces: number; depenseEspeces: number; solde: number}; recurrentesAEnregistrer: number;
}
export interface DemandeDepense {
  dateDepense: string; categorieId: number | null; fournisseurId: number | null; beneficiaire: string | null; libelle: string; montant: number | null;
  service: string; pieceReference: string | null; note: string | null;
}
export interface Filtres { statut?: StatutDepense | ''; categorie?: number | null; service?: string; du?: string; au?: string; recherche?: string; page?: number; taille?: number; }

/** Dépenses de la structure : saisie, validation, paiement, charges mensuelles, budgets. */
@Injectable({providedIn: 'root'})
export class DepensesService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/depenses';

  rechercher(f: Filtres) {
    const params: Record<string, string> = {};
    Object.entries(f).forEach(([cle, valeur]) => { if (valeur !== undefined && valeur !== null && valeur !== '') params[cle] = String(valeur); });
    return this.http.get<Pagee>(this.base, {...this.options(), params});
  }
  tableau(mois?: string) { return this.http.get<TableauDepenses>(`${this.base}/tableau`, {...this.options(), params: mois ? {mois} : {}}); }
  aValider() { return this.http.get<Depense[]>(`${this.base}/a-valider`, this.options()); }
  aPayer() { return this.http.get<Depense[]>(`${this.base}/a-payer`, this.options()); }
  services() { return this.http.get<string[]>(`${this.base}/services`, this.options()); }
  detail(id: number) { return this.http.get<Depense>(`${this.base}/${id}`, this.options()); }
  creer(d: DemandeDepense) { return this.http.post<Depense>(this.base, d, this.options()); }
  modifier(id: number, d: DemandeDepense) { return this.http.put<Depense>(`${this.base}/${id}`, d, this.options()); }
  joindre(id: number, fichier: File) {
    const form = new FormData();
    form.append('fichier', fichier);
    return this.http.post<Depense>(`${this.base}/${id}/justificatif`, form, this.options());
  }
  justificatif(id: number) { return this.http.get(`${this.base}/${id}/justificatif`, {...this.options(), responseType: 'blob'}); }
  valider(id: number) { return this.http.post<Depense>(`${this.base}/${id}/valider`, {}, this.options()); }
  rejeter(id: number, motif: string) { return this.http.post<Depense>(`${this.base}/${id}/rejeter`, {motif}, this.options()); }
  payer(id: number, mode: ModePaiementDepense, reference: string | null) {
    return this.http.post<Depense>(`${this.base}/${id}/payer`, {mode, reference}, this.options());
  }
  annuler(id: number, motif: string) { return this.http.post<Depense>(`${this.base}/${id}/annuler`, {motif}, this.options()); }

  categories() { return this.http.get<Categorie[]>(`${this.base}/categories`, this.options()); }
  enregistrerCategorie(c: Partial<Categorie>) {
    return c.id ? this.http.put<Categorie>(`${this.base}/categories/${c.id}`, c, this.options())
      : this.http.post<Categorie>(`${this.base}/categories`, c, this.options());
  }
  fournisseurs() { return this.http.get<Fournisseur[]>(`${this.base}/fournisseurs`, this.options()); }
  enregistrerFournisseur(f: Partial<Fournisseur>) {
    return f.id ? this.http.put<Fournisseur>(`${this.base}/fournisseurs/${f.id}`, f, this.options())
      : this.http.post<Fournisseur>(`${this.base}/fournisseurs`, f, this.options());
  }
  recurrentes() { return this.http.get<Recurrente[]>(`${this.base}/recurrentes`, this.options()); }
  enregistrerRecurrente(r: Partial<Recurrente>) {
    return r.id ? this.http.put<Recurrente>(`${this.base}/recurrentes/${r.id}`, r, this.options())
      : this.http.post<Recurrente>(`${this.base}/recurrentes`, r, this.options());
  }
  genererRecurrente(id: number) { return this.http.post<Depense>(`${this.base}/recurrentes/${id}/enregistrer`, {}, this.options()); }
  parametres() { return this.http.get<{seuilValidation: number}>(`${this.base}/parametres`, this.options()); }
  fixerParametres(seuilValidation: number) { return this.http.put<{seuilValidation: number}>(`${this.base}/parametres`, {seuilValidation}, this.options()); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}

export const STATUTS_DEPENSE: Record<StatutDepense, {libelle: string; icone: string}> = {
  A_VALIDER: {libelle: 'À valider', icone: 'hourglass_top'},
  VALIDEE: {libelle: 'Validée, à payer', icone: 'thumb_up'},
  PAYEE: {libelle: 'Payée', icone: 'task_alt'},
  REJETEE: {libelle: 'Rejetée', icone: 'block'},
  ANNULEE: {libelle: 'Annulée', icone: 'cancel'},
};

export const MODES_DEPENSE: {cle: ModePaiementDepense; libelle: string; icone: string}[] = [
  {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
  {cle: 'CHEQUE', libelle: 'Chèque', icone: 'edit_note'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'},
];

export const GROUPES_CATEGORIE: {cle: GroupeCategorie; libelle: string}[] = [
  {cle: 'ACHATS', libelle: 'Achats (médicaments, consommables, réactifs)'}, {cle: 'PERSONNEL', libelle: 'Personnel'},
  {cle: 'FONCTIONNEMENT', libelle: 'Fonctionnement (loyer, eau, électricité…)'}, {cle: 'EQUIPEMENT', libelle: 'Équipement et maintenance'},
  {cle: 'SERVICES', libelle: 'Services extérieurs'}, {cle: 'IMPOTS', libelle: 'Impôts et taxes'}, {cle: 'FINANCIER', libelle: 'Frais financiers'},
  {cle: 'AUTRE', libelle: 'Autres charges'},
];

export const LIBELLES_SERVICE: Record<string, string> = {
  GENERAL: 'Toute la structure', ADMINISTRATION: 'Administration', ACCUEIL: 'Accueil et caisse', CONSULTATIONS: 'Consultations',
  LABORATOIRE: 'Laboratoire', PHARMACIE: 'Pharmacie', HOSPITALISATION: 'Hospitalisation', SOINS: 'Soins infirmiers', MATERNITE: 'Maternité',
  REEDUCATION: 'Rééducation',
};
