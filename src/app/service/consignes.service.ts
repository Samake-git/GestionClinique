import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { saisieDe } from '../hors-ligne/regles-hors-ligne';
import { jetonWeb } from './session-web';

export type EtatConsigne = 'A_ECOUTER' | 'COMPRISE' | 'A_PRECISER' | 'FAITE' | 'ANNULEE';

/** Consigne de soins laissée par le médecin : un message vocal, un texte, ou les deux. */
export interface Consigne {
  id: number; patientId: number; patient: string; sejourId: number | null; lieu: string | null; consultationId: number | null;
  etat: EtatConsigne; urgente: boolean; texte: string | null; vocale: boolean; dureeSecondes: number | null; creeLe: string;
  mienne: boolean; auteur: string | null; ecouteeLe: string | null; ecouteePar: string | null;
  faiteLe: string | null; faitePar: string | null; annuleeLe: string | null; motifAnnulation: string | null;
  /** Réponses de l'équipe et précisions du médecin, dans l'ordre. */
  messages: MessageConsigne[];
  /** Saisie pendant une coupure : pas encore partie. */
  gardee?: boolean;
}
/** Une réponse, dite ou écrite. lu : le médecin en a pris connaissance (réponses de l'équipe). */
export interface MessageConsigne {
  id: number; duMedecin: boolean; mien: boolean; auteur: string | null; texte: string | null; vocale: boolean; dureeSecondes: number | null;
  creeLe: string; lu: boolean;
  gardee?: boolean; son?: SonConsigne;
}
export interface MessageAEnvoyer { texte: string | null; audio: string | null; type: string | null; dureeSecondes: number | null; }
export interface SonConsigne { type: string; contenu: string; }
export interface NouvelleConsigne {
  patientId: number; sejourId: number | null; consultationId: number | null; texte: string | null; urgente: boolean;
  audio: string | null; type: string | null; dureeSecondes: number | null;
}

@Injectable({providedIn: 'root'})
export class ConsignesService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/soins/consignes';

  aSuivre() { return this.http.get<Consigne[]>(this.base, this.options()); }
  duPatient(patient: number) { return this.http.get<Consigne[]>(`${this.base}/patients/${patient}`, this.options()); }
  audio(id: number) { return this.http.get<SonConsigne>(`${this.base}/${id}/audio`, this.options()); }
  audioMessage(id: number) { return this.http.get<SonConsigne>(`${this.base}/messages/${id}/audio`, this.options()); }
  creer(demande: NouvelleConsigne, nom: string) { return this.http.post<Consigne>(this.base, demande, {...this.options(), context: saisieDe({nom})}); }
  annuler(id: number, motif: string, nom: string) { return this.http.post<Consigne>(`${this.base}/${id}/annuler`, {motif}, {...this.options(), context: saisieDe({nom})}); }
  comprendre(id: number, nom: string) { return this.http.post<Consigne>(`${this.base}/${id}/reponse`, {comprise: true}, {...this.options(), context: saisieDe({nom})}); }
  /** Le soin attend la réponse du médecin. */
  questionner(id: number, {texte, ...voix}: MessageAEnvoyer, nom: string) {
    return this.http.post<Consigne>(`${this.base}/${id}/reponse`, {comprise: false, commentaire: texte, ...voix}, {...this.options(), context: saisieDe({nom})});
  }
  discuter(id: number, message: MessageAEnvoyer, duMedecin: boolean, nom: string) {
    return this.http.post<Consigne>(`${this.base}/${id}/messages`, message, {...this.options(), context: saisieDe({nom, reponse: {duMedecin}})});
  }
  lue(id: number, nom: string) { return this.http.post<Consigne>(`${this.base}/${id}/lue`, {}, {...this.options(), context: saisieDe({nom})}); }
  faire(id: number, message: MessageAEnvoyer, nom: string) { return this.http.post<Consigne>(`${this.base}/${id}/faite`, message, {...this.options(), context: saisieDe({nom})}); }

  private options() { return {headers: {Authorization: `Bearer ${jetonWeb()}`}}; }
}

/** Durée d'un message : « 0:42 ». */
export function minutage(secondes: number | null | undefined): string {
  const s = Math.max(0, Math.round(secondes ?? 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
