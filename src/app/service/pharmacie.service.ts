import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';

export interface Reception {
  produit: string;
  presentation: string;
  numeroLot: string;
  peremption: string;
  quantite: number | null;
}
export interface Lot extends Omit<Reception, 'quantite'> {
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
  auteur: number;
  horodatage: string;
  annuleLe: string | null;
  annulePar: number | null;
  motifAnnulation: string | null;
}
export interface LigneOrdonnance {
  id: number;
  produit: string;
  dosage: string | null;
  frequence: string | null;
  duree: string | null;
  instructions: string | null;
  autorisee: number | null;
  remise: number;
  mouvements: Mouvement[];
}
export interface Ordonnance { id: number; patient: string | null; lignes: LigneOrdonnance[]; }
export interface Remise { detailId: number; lotId: number; quantite: number; quantiteAutorisee: number; reference: string; }

@Injectable({providedIn: 'root'})
export class PharmacieService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/pharmacie';

  lots(recherche: string, page: number, disponible = false) {
    return this.http.get<Lot[]>(`${this.base}/lots`, {...this.options(), params: {recherche, page, disponible}, observe: 'response'})
      .pipe(map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  recevoir(reception: Reception) {
    return this.http.post<Lot>(`${this.base}/lots`, reception, this.options());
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

  private options() {
    return {headers: {Authorization: `Bearer ${localStorage.getItem('jwt')}`}};
  }
}
