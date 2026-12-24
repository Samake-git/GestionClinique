import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import { PriseEnChargeVue } from './assurance.service';

export type ModeReglement = 'ESPECES' | 'MOBILE_MONEY' | 'CARTE' | 'VIREMENT';
export interface VisiteCaisse { ticketId: number; ticketNumero?: number; prenom: string; nom: string; dejaEncaisse: boolean; patientId?: number | null; }
export interface LigneFacture { libelle: string; quantite: number; prixUnitaire: number; analyseId?: number | null; analyseNumero?: number; }
export interface Reglement {
  id: number; numero?: number;
  montant: number;
  mode: ModeReglement;
  datePaiement: string;
  caissierId: number; caissierAffiche?: string;
  annuleLe: string | null;
  annulePar: number | null;
  motifAnnulation: string | null; referenceExterne?: string | null; }
export interface Facture {
  id: number; numero?: number;
  dateCreation: string;
  lignes: LigneFacture[];
  total: number;
  encaisse: number;
  reste: number;
  paiements: Reglement[];
  partAssureur: number;
  priseEnCharge: PriseEnChargeVue | null;
}
export interface DossierCaisse { visite: VisiteCaisse; facture: Facture | null; }

@Injectable({providedIn: 'root'})
export class CaisseService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/caisse/tickets';

  rechercher(recherche: string, page: number) {
    return this.http.get<VisiteCaisse[]>(this.base, {...this.options(), params: {recherche, page}, observe: 'response'})
      .pipe(map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  consulter(ticket: number) {
    return this.http.get<DossierCaisse>(`${this.base}/${ticket}`, this.options());
  }

  analyses(ticket: number) {
    return this.http.get<LigneFacture[]>(`${this.base}/${ticket}/analyses`, this.options());
  }

  modifier(ticket: number, action: string, donnees: object = {}) {
    return this.http.post<Facture>(`${this.base}/${ticket}/facture${action}`, donnees, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
