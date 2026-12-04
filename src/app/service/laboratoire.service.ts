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
  code?: string | null;
  loinc?: string | null;
  sexe?: 'M' | 'F' | null;
  ageMinJours?: number | null;
  ageMaxJours?: number | null;
  grossesse?: boolean | null;
  valeurs?: string | null;
  calcul?: string | null;
  decimales?: number | null;
  delta?: string | null;
}

export function valeursPossibles(reference: ReferenceLaboratoire): string[] {
  return (reference.valeurs ?? '').split('|').map(v => v.trim()).filter(Boolean);
}

/** Variation en % par rapport à l’antériorité, si les deux valeurs sont numériques dans la même unité. */
export function variation(valeur: string, unite: string | null | undefined, avant?: Anteriorite | null): number | null {
  if (!avant || (avant.unite ?? null) !== (unite ?? null)) return null;
  const nombre = (texte: string) => /^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(texte.trim()) ? Number(texte.trim().replace(',', '.')) : null;
  const actuelle = nombre(valeur);
  const precedente = nombre(avant.valeur);
  if (actuelle === null || precedente === null || precedente === 0) return null;
  return Math.round((actuelle - precedente) * 100 / Math.abs(precedente));
}

export interface Anteriorite {
  parametre: string;
  code: string | null;
  valeur: string;
  unite: string | null;
  classement: Classement | null;
  publieLe: string;
  analyseId: number;
  examen: string;
}

export interface ContexteSaisie {
  profil: string;
  sexe: 'M' | 'F' | null;
  ageJours: number | null;
  enceinte: boolean;
  normes: ReferenceLaboratoire[];
  anteriorites: Anteriorite[];
}

export interface ExamenCatalogue {
  code: string;
  nom: string;
  discipline: string;
  echantillon: string;
  loinc: string | null;
  parametres: string[];
  references: ReferenceLaboratoire[];
  typeId: number | null;
  typeNom: string | null;
}

export interface LigneCompteRendu {
  mesure: MesureLaboratoire;
  anteriorite: Anteriorite | null;
  variation: number | null;
  variationImportante: boolean;
}

export interface ExamenCompteRendu {
  analyseId: number;
  examen: string;
  revision: number;
  publieLe: string;
  validateur: string;
  motifRectification: string | null;
  texte: string | null;
  conclusion: string | null;
  codeEchantillon: string | null;
  natureEchantillon: string | null;
  preleveLe: string | null;
  recuLe: string | null;
  lignes: LigneCompteRendu[];
}

export interface CompteRendu {
  consultationId: number;
  ticketId: number | null;
  patient: {id: number; nom: string; numeroDossier: string | null; sexe: string | null; age: number | null;
    dateNaissance: string | null; dateNaissanceEstimee: boolean | null; enceinte: boolean};
  prescripteur: string | null;
  demandeLe: string | null;
  sections: {discipline: string; examens: ExamenCompteRendu[]}[];
  enCours: {analyseId: number; examen: string; etape: EtapeAnalyse}[];
  derniereValidation: string | null;
  complet: boolean;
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
  PUBLICATION: 'Compte rendu publié', RECTIFICATIF: 'Compte rendu rectifié', PRIORITE: 'Priorité modifiée',
};

export type Priorite = 'ROUTINE' | 'URGENT';

export interface ExamenBilan { typeId: number; nom: string; prix: number; echantillon: string | null; }
export interface BilanLabo { id: number; nom: string; codeCatalogue: string | null; actif: boolean; examens: ExamenBilan[]; total: number; }
export interface SuggestionBilan { code: string; nom: string; examens: string[]; manquants: string[]; codesManquants: string[]; importe: boolean; }
export interface Prescription { creees: DemandeAnalyse[]; ignorees: string[]; }
export interface Etiquette {
  code: string; nature: string | null; patient: string; numeroDossier: string | null; sexe: 'M' | 'F' | null; age: number | null;
  dateNaissance: string | null; examens: string[]; preleveLe: string | null; urgent: boolean; consultationId: number;
}
export interface DelaiExamen {
  typeId: number; examen: string; validees: number; medianeMinutes: number | null; pourcentageDansDelais: number | null;
  cibleRoutine: number; cibleUrgence: number;
}
export interface TableauDelais {
  enCours: number; aPrelever: number; urgentes: number; enRetard: number; retards: DemandeAnalyse[];
  valideesSur30Jours: number; pourcentageDansDelais: number | null; medianeMinutes: number | null; examens: DelaiExamen[];
}

/** Durée lisible : 45 min, 4 h, 1 h 30, 2 j. */
export function duree(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440 || minutes % 1440) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  }
  return `${minutes / 1440} j`;
}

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
  priorite?: Priorite;
  demandeLe?: string | null;
  delaiMinutes?: number | null;
  echeance?: string | null;
  enRetard?: boolean;
  dansLesDelais?: boolean | null;
  bilan?: string | null;
  renseignements?: string | null;
  echantillonAttendu?: string | null;
  appareilId?: number | null;
  appareil?: string | null;
}

@Injectable({providedIn: 'root'})
export class LaboratoireService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/laboratoire/demandes';

  lister(page: number, consultation?: number, etape?: EtapeAnalyse, urgentes = false) {
    let params = new HttpParams().set('page', page);
    if (urgentes) params = params.set('urgentes', true);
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

  contexte(id: number) {
    return this.http.get<ContexteSaisie>(`${this.url}/${id}/contexte`, this.options());
  }

  compteRendu(consultationId: number) {
    return this.http.get<CompteRendu>(`/api/laboratoire/comptes-rendus/${consultationId}`, this.options());
  }

  bilans() { return this.http.get<BilanLabo[]>('/api/laboratoire/bilans', this.options()); }

  enregistrerBilan(bilan: {nom: string; typeIds: number[]; actif: boolean}, id?: number) {
    return id ? this.http.put<BilanLabo>(`/api/laboratoire/bilans/${id}`, bilan, this.options())
      : this.http.post<BilanLabo>('/api/laboratoire/bilans', bilan, this.options());
  }

  supprimerBilan(id: number) { return this.http.delete<void>(`/api/laboratoire/bilans/${id}`, this.options()); }

  suggestionsBilans() { return this.http.get<SuggestionBilan[]>('/api/laboratoire/bilans/suggestions', this.options()); }

  importerBilan(code: string) { return this.http.post<BilanLabo>(`/api/laboratoire/bilans/suggestions/${code}`, {}, this.options()); }

  prescrire(lot: {consultationId: number; typeIds: number[]; bilanId: number | null; priorite: Priorite; renseignements: string}) {
    return this.http.post<Prescription>(`${this.url}/lot`, lot, this.options());
  }

  changerPriorite(id: number, priorite: Priorite) {
    return this.http.put<DemandeAnalyse>(`${this.url}/${id}/priorite`, {priorite}, this.options());
  }

  prelevementGroupe(ids: number[]) {
    return this.http.post<Etiquette[]>(`${this.url}/prelever-lot`, {ids}, this.options());
  }

  recevoirTube(code: string, accepte: boolean, motif: string) {
    return this.http.post<DemandeAnalyse[]>('/api/laboratoire/echantillons/reception', {code, accepte, motif}, this.options());
  }

  etiquettes(ids: number[]) {
    return this.http.get<Etiquette[]>('/api/laboratoire/etiquettes', {...this.options(), params: {ids: ids.join(',')}});
  }

  delais() { return this.http.get<TableauDelais>('/api/laboratoire/delais', this.options()); }

  modifierDelais(typeId: number, routine: number, urgence: number) {
    return this.http.put<unknown>(`/api/laboratoire/types/${typeId}/delais`, {routine, urgence}, this.options());
  }

  catalogueReference() {
    return this.http.get<{version: string; examens: ExamenCatalogue[]}>('/api/laboratoire/catalogue', this.options());
  }

  importerCatalogue(examens: {code: string; prix: number}[]) {
    return this.http.post<unknown[]>('/api/laboratoire/catalogue/importer', {examens}, this.options());
  }

  appliquerCatalogue(typeId: number, code: string) {
    return this.http.put<unknown>(`/api/laboratoire/types/${typeId}/catalogue`, {code}, this.options());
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
