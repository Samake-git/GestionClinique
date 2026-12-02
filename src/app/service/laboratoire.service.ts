import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';

export type EtapeAnalyse = 'DEMANDEE' | 'PRELEVEE' | 'A_VALIDER' | 'VALIDEE' | 'ANNULEE';
export type ActionLabo = 'prelever' | 'reception' | 'saisir' | 'valider' | 'annuler' | 'retour' | 'rectifier';
export type Classement = 'DANS_REFERENCE' | 'BAS' | 'HAUT' | 'HORS_REFERENCE' | 'CRITIQUE_BAS' | 'CRITIQUE_HAUT'
  | 'A_VERIFIER' | 'NON_CLASSE';
export const classements: Record<Classement, string> = {
  DANS_REFERENCE: 'Dans la référence', BAS: 'Sous la référence', HAUT: 'Au-dessus de la référence',
  HORS_REFERENCE: 'Différent de l’attendu', CRITIQUE_BAS: 'Critique bas', CRITIQUE_HAUT: 'Critique haut',
  A_VERIFIER: 'Interprétation manuelle', NON_CLASSE: 'Sans classement',
};

export interface ReferenceLaboratoire {
  parametre: string;
  unite: string | null;
  norme: string | null;
  contexte: string | null;
  typeReference?: 'QUANTITATIVE' | 'QUALITATIVE' | null;
  borneBasse?: string | null;
  borneHaute?: string | null;
  critiqueBasse?: string | null;
  critiqueHaute?: string | null;
  attendu?: string | null;
  source?: string | null;
}

export function libelleReference(reference: ReferenceLaboratoire): string {
  if (reference.typeReference === 'QUALITATIVE') return reference.attendu ?? '—';
  if (reference.typeReference !== 'QUANTITATIVE') return reference.norme ?? '—';
  if (!reference.borneBasse) return '≤ ' + reference.borneHaute;
  if (!reference.borneHaute) return '≥ ' + reference.borneBasse;
  return reference.borneBasse + ' à ' + reference.borneHaute;
}

export interface MesureLaboratoire {
  reference: ReferenceLaboratoire;
  valeur: string;
  commentaire: string | null;
  classement?: Classement | null;
}

export const libellesJournal: Record<string, string> = {
  PRELEVEMENT: 'Prélèvement enregistré', RECEPTION: 'Échantillon accepté', REFUS_ECHANTILLON: 'Échantillon refusé',
  SAISIE: 'Résultat transmis pour validation', RETOUR_SAISIE: 'Résultat renvoyé pour correction',
  PUBLICATION: 'Compte rendu publié', RECTIFICATIF: 'Compte rendu rectifié',
};

export interface RapportLaboratoire {
  analyseId: number;
  revision: number;
  patientId: number;
  patient: string;
  examen: string;
  codeEchantillon?: string;
  natureEchantillon?: string;
  preleveLe?: string;
  recuLe?: string;
  publieLe: string;
  validateur: string;
  validateurId: number;
  motifRectification?: string;
  communicationCritique?: string;
  texte?: string;
  conclusion?: string;
  mesures: MesureLaboratoire[];
}

export type CanalContact = 'TELEPHONE' | 'EN_PERSONNE' | 'MESSAGERIE_SECURISEE';
export type IssueContact = 'SANS_REPONSE' | 'TRANSMIS_SANS_CONFIRMATION' | 'RECEPTION_CONFIRMEE';
export interface TentativeContact {
  destinataire: string;
  canal: CanalContact;
  issue: IssueContact;
  note: string;
}
export interface SuiviCritique {
  id: number;
  analyseId: number;
  revision: number;
  patient: string;
  examen: string;
  ouvertLe: string;
  confirmeLe: string | null;
  versionActive: boolean;
  notePublication: string;
  contacts: (TentativeContact & {reference: string; date: string; auteurId: number})[];
}

export interface DemandeAnalyse {
  id: number;
  consultationId: number;
  ticketId: number;
  patient: string;
  examen: string;
  typeId: number;
  etape: EtapeAnalyse;
  tarif: number;
  preleveLe: string | null;
  prelevePar: number | null;
  saisiLe: string | null;
  saisiPar: number | null;
  termineLe: string | null;
  terminePar: number | null;
  resultat: string | null;
  mesures: MesureLaboratoire[];
  motifAnnulation: string | null;
  codeEchantillon?: string;
  natureEchantillon?: string;
  recuLe?: string;
  versionRapport?: number;
  journal?: {action: string; date: string; auteurId: number; detail: string | null}[];
}

@Injectable({providedIn: 'root'})
export class LaboratoireService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/laboratoire/demandes';

  lister(page: number, consultation?: number, etape?: EtapeAnalyse) {
    let params = new HttpParams().set('page', page);
    if (consultation !== undefined) params = params.set('consultation', consultation);
    if (etape) params = params.set('etape', etape);
    return this.http.get<DemandeAnalyse[]>(this.url, {...this.options(), params, observe: 'response'}).pipe(
      map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  demander(consultationId: number, typeId: number) {
    return this.http.post<DemandeAnalyse>(this.url, {consultationId, typeId}, this.options());
  }

  enregistrer(id: number, action: ActionLabo, donnees: object) {
    return this.http.post<DemandeAnalyse>(`${this.url}/${id}/${action}`, donnees, this.options());
  }

  fiche(id: number) {
    return this.http.get<DemandeAnalyse>(`${this.url}/${id}`, this.options());
  }

  classer(id: number, mesures: MesureLaboratoire[], revision?: number) {
    return this.http.post<MesureLaboratoire[]>(`${this.url}/${id}/classer`, {mesures, revision}, this.options());
  }

  rapport(id: number, revision: number) {
    return this.http.get<{rapport: RapportLaboratoire; versionActive: number}>(
      `${this.url}/${id}/rapports/${revision}`, this.options());
  }

  suivisCritiques(page: number, historique: boolean) {
    return this.http.get<SuiviCritique[]>('/api/laboratoire/suivis-critiques',
      {...this.options(), params: {page, historique}, observe: 'response'}).pipe(
      map(reponse => ({items: reponse.body ?? [], suite: reponse.headers.get('X-Has-Next-Page') === 'true'})));
  }

  totalSuivisCritiques() {
    return this.http.get<number>('/api/laboratoire/suivis-critiques/total', this.options());
  }

  enregistrerContact(id: number, contact: TentativeContact, reference: string) {
    return this.http.post<SuiviCritique>(`/api/laboratoire/suivis-critiques/${id}/contacts`,
      {...contact, reference}, this.options());
  }

  references(typeId: number) {
    return this.http.get<ReferenceLaboratoire[]>(`/api/laboratoire/types/${typeId}/references`, this.options());
  }

  enregistrerReferences(typeId: number, references: ReferenceLaboratoire[]) {
    return this.http.put<ReferenceLaboratoire[]>(`/api/laboratoire/types/${typeId}/references`, references, this.options());
  }

  modeleReferences(typeId: number) {
    return this.http.get(`/api/laboratoire/types/${typeId}/references/modele`, {...this.options(), responseType: 'blob'});
  }

  importerReferences(typeId: number, fichier: File) {
    const formulaire = new FormData();
    formulaire.append('fichier', fichier);
    return this.http.post<ReferenceLaboratoire[]>(`/api/laboratoire/types/${typeId}/references/imports`,
      formulaire, this.options());
  }

  private options() {
    return {headers: {Authorization: `Bearer ${localStorage.getItem('jwt')}`}};
  }
}
