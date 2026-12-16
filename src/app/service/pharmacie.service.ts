import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PriseEnChargeVue } from './assurance.service';
import { ModeReglement } from './caisse.service';

export interface Reception {
  produit: string;
  presentation: string;
  numeroLot: string;
  peremption: string;
  quantite: number | null;
  /** Médicament du référentiel : le nom du produit en est repris par le serveur. */
  medicamentId?: number | null;
}
export interface Lot extends Omit<Reception, 'quantite' | 'medicamentId'> {
  id: number;
  disponible: number;
  quantiteInitiale: number;
  expire: boolean;
}
export interface Mouvement {
  id: number;
  lot: string;
  presentation: string;
  quantite: number;
  prixUnitaire: number | null;
  auteur: number;
  horodatage: string;
  annuleLe: string | null;
  annulePar: number | null;
  motifAnnulation: string | null;
}
export interface OrdonnanceAServir { id: number; patient: string; date: string | null; prescripteur: string | null; medicaments: number; }

export interface LigneOrdonnance {
  id: number;
  produit: string;
  dosage: string | null;
  frequence: string | null;
  duree: string | null;
  instructions: string | null;
  autorisee: number | null;
  remise: number;
  montant: number;
  mouvements: Mouvement[];
  forme?: string | null;
  voie?: string | null;
  quantitePrescrite?: string | null;
  nonSubstituable?: boolean;
  renouvellements?: number;
}
export interface RecuPharmacie {
  id: number;
  montant: number;
  mode: ModeReglement;
  datePaiement: string;
  caissierId: number | null;
  referenceExterne: string | null;
  annuleLe: string | null;
  annulePar: number | null;
  motifAnnulation: string | null;
}
export interface FacturationPharmacie {
  total: number; encaisse: number; reste: number; paiements: RecuPharmacie[];
  partAssureur: number; priseEnCharge: PriseEnChargeVue | null;
}
export interface Ordonnance {
  id: number; patient: string | null; lignes: LigneOrdonnance[]; facturation: FacturationPharmacie; patientId: number | null;
}
export interface Remise { detailId: number; lotId: number; quantite: number; quantiteAutorisee: number; reference: string; }
export interface FicheMedicament {
  nom: string;
  forme: string | null;
  dosage: string | null;
  presentation: string | null;
  prixVente: number | null;
  seuilAlerte: number | null;
  actif?: boolean;
}
export interface Medicament extends FicheMedicament {
  id: number;
  prixVente: number;
  seuilAlerte: number;
  actif: boolean;
  stock: number;
  stockBas: boolean;
}
export interface AlertesPharmacie {
  joursPeremption: number;
  nombreStockBas: number;
  nombrePeremptionsProches: number;
  nombrePerimes: number;
  stockBas: Medicament[];
  peremptionsProches: Lot[];
  perimes: Lot[];
}
export type TypeAlerte = 'stock-bas' | 'peremptions' | 'perimes';
export interface PageServeur<T> { items: T[]; suite: boolean; }

@Injectable({providedIn: 'root'})
export class PharmacieService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/pharmacie';

  lots(recherche: string, page: number, disponible = false): Observable<PageServeur<Lot>> {
    return this.page<Lot>(`${this.base}/lots`, {recherche, page, disponible});
  }

  recevoir(reception: Reception) {
    return this.http.post<Lot>(`${this.base}/lots`, reception, this.options());
  }

  medicaments(recherche: string, page: number, inactifs = false): Observable<PageServeur<Medicament>> {
    return this.page<Medicament>(`${this.base}/medicaments`, {recherche, page, inactifs});
  }

  creerMedicament(fiche: FicheMedicament) {
    return this.http.post<Medicament>(`${this.base}/medicaments`, fiche, this.options());
  }

  modifierMedicament(id: number, fiche: FicheMedicament) {
    return this.http.put<Medicament>(`${this.base}/medicaments/${id}`, fiche, this.options());
  }

  alertes() {
    return this.http.get<AlertesPharmacie>(`${this.base}/alertes`, this.options());
  }

  alertesPage<T>(type: TypeAlerte, page: number): Observable<PageServeur<T>> {
    return this.page<T>(`${this.base}/alertes/${type}`, {page});
  }

  /** Ordonnances des 7 derniers jours dont rien n’a encore été délivré. */
  aServir() {
    return this.http.get<OrdonnanceAServir[]>(`${this.base}/ordonnances/a-servir`, this.options());
  }

  consulter(id: number) {
    return this.http.get<Ordonnance>(`${this.base}/ordonnances/${id}`, this.options());
  }

  delivrer(id: number, remise: Remise) {
    return this.http.post<Ordonnance>(`${this.base}/ordonnances/${id}/delivrances`, remise, this.options());
  }

  annuler(id: number, mouvement: number, motif: string) {
    return this.http.post<Ordonnance>(`${this.base}/ordonnances/${id}/delivrances/${mouvement}/annuler`, {motif}, this.options());
  }

  encaisser(id: number, reglement: {montant: number; mode: ModeReglement; reference: string; referenceExterne: string | null}) {
    return this.http.post<Ordonnance>(`${this.base}/ordonnances/${id}/paiements`, reglement, this.options());
  }

  annulerReglement(id: number, reglement: number, motif: string) {
    return this.http.post<Ordonnance>(`${this.base}/ordonnances/${id}/paiements/${reglement}/annuler`, {motif}, this.options());
  }

  private page<T>(url: string, params: Record<string, string | number | boolean>): Observable<PageServeur<T>> {
    return this.http.get<T[]>(url, {...this.options(), params, observe: 'response'})
      .pipe(map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
