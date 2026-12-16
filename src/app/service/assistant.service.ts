import { jetonWeb } from './session-web';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type EtatAssistant = 'QUESTION' | 'CHOIX' | 'CONFIRMATION' | 'TERMINE' | 'ANNULE' | 'INCOMPRIS' | 'REFUSE' | 'EXPIRE';
export type ActionAssistant = 'ENVOYER' | 'CHOISIR' | 'CONFIRMER' | 'ANNULER';

export interface ReponseAssistant {
  etat: EtatAssistant; intention: string | null; confiance: number | null; message: string;
  options: {numero: number; libelle: string}[]; jetonConfirmation: string | null; resultat: Record<string, any>; lien: string | null;
}
export interface Constat {
  code: string; domaine: string; libelle: string; poids: number; critique: boolean; source: 'VERIFIEE' | 'DECLAREE';
  resultat: 'CONFORME' | 'ECART' | 'NON_EVALUE'; preuve: string; action: string; lien: string | null;
}
export interface Diagnostic {
  score: number | null; niveau: string; couverture: number; conformes: number; ecarts: number; nonEvalues: number;
  constats: Constat[]; actionsPrioritaires: Constat[]; pointsForts: string[]; avertissement: string;
}
export interface EtapeGuide { libelle: string; etat: 'FAIT' | 'A_FAIRE' | 'PLUS_TARD'; action: string; lien: string | null; }
export interface Guide { progression: number; prochaineEtape: EtapeGuide; phases: {titre: string; etapes: EtapeGuide[]}[]; avertissement: string; }

/** Assistant : conversation guidée, audit de la structure et guide du promoteur. */
@Injectable({providedIn: 'root'})
export class AssistantService {
  private readonly http = inject(HttpClient);

  envoyer(demande: {message?: string; action?: ActionAssistant; choix?: number; jeton?: string | null}) {
    return this.http.post<ReponseAssistant>('/api/assistant/message', demande, this.options());
  }
  guide() { return this.http.get<Guide>('/api/assistant/guide', this.options()); }
  /** « Pas la bonne réponse » : un code de raison, jamais le texte de la conversation. */
  avis(intention: string | null, raison: string) {
    return this.http.post<void>('/api/assistant/avis', {intention, raison}, this.options());
  }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}
