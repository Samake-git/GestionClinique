import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { jetonWeb } from './session-web';

export type TypeDocument = 'CERTIFICAT_MEDICAL' | 'ARRET_TRAVAIL' | 'APTITUDE' | 'PRESENCE' | 'REFERENCE';
export interface DemandeDocument {
  type: TypeDocument; patientId: number; consultationId: number | null; destinataire: string | null; texte: string; debut: string | null; jours: number | null;
}
export interface DocumentMedical {
  id: number; type: TypeDocument; libelle: string; creeLe: string; medecin: string; lesMiens: boolean; destinataire: string | null; texte: string;
  debut: string | null; fin: string | null; jours: number | null; annule: boolean; motifAnnulation: string | null;
}
/** Ce que le médecin veut relire avant d'écrire : allergies, antécédents, dernières visites. */
export interface ContextePatient {
  allergies: string[]; antecedents: string[]; masquees: number;
  visites: {id: number; date: string; medecin: string | null; antecedents: string | null; note: string}[];
}

@Injectable({providedIn: 'root'})
export class DocumentsMedicauxService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/documents-medicaux';

  duPatient(id: number) { return this.http.get<DocumentMedical[]>(`${this.base}/patients/${id}`, this.options()); }
  creer(d: DemandeDocument) { return this.http.post<DocumentMedical>(this.base, d, this.options()); }
  annuler(id: number, motif: string) { return this.http.post<DocumentMedical>(`${this.base}/${id}/annuler`, {motif}, this.options()); }
  pdf(id: number) { return this.http.get(`${this.base}/${id}/pdf`, {...this.options(), responseType: 'blob'}); }
  contexte(patientId: number) { return this.http.get<ContextePatient>(`/api/medecin/Consultation/patient/${patientId}`, this.options()); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}
