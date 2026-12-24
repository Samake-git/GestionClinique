import { saisieDe } from '../hors-ligne/regles-hors-ligne';
import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type PrioriteTriage = 'ROUTINE' | 'PRIORITAIRE' | 'URGENTE';

export interface DemandeTriage {
  priorite: PrioriteTriage;
  temperature: number | null;
  systolique: number | null;
  diastolique: number | null;
  pouls: number | null;
  saturation: number | null;
  poids: number | null;
  taille: number | null;
  frequenceRespiratoire: number | null;
  glycemie: number | null;
  observations: string;
  soins: string;
  motifCorrection: string;
}

export interface RevisionTriage extends Omit<DemandeTriage, 'observations' | 'soins' | 'motifCorrection'> {
  observations: string | null;
  soins: string | null;
  motifCorrection: string | null;
  revision: number;
  auteurId: number; auteurAffiche?: string;
  imc: number | null;
  dateSaisie: string;
  /** TRIAGE : fiche de triage d'un passage ; HOSPITALISATION : relevé infirmier pendant un séjour. */
  source?: 'TRIAGE' | 'HOSPITALISATION';
}

export interface FicheTriage {
  ticketId: number; ticketNumero?: number;
  prenom: string;
  nom: string;
  cloture: boolean;
  revisions: RevisionTriage[];
}

@Injectable({providedIn: 'root'})
export class TriageService {
  private readonly http = inject(HttpClient);

  consulter(ticket: number) {
    return this.http.get<FicheTriage>(this.url(ticket), this.options());
  }

  enregistrer(ticket: number, demande: DemandeTriage, revision?: number, nom?: string) {
    const url = this.url(ticket);
    return revision === undefined
      ? this.http.post<RevisionTriage>(url, demande, {...this.options(), context: saisieDe({nom})})
      : this.http.put<RevisionTriage>(url, {...demande, revision}, this.options());
  }

  private url(ticket: number) {
    return `/api/triage/tickets/${ticket}`;
  }

  private options() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }
}
