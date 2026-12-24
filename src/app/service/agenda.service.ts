import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { jetonWeb } from './session-web';

export interface Medecin {
  id: number; nom: string | null; prenom: string | null; role: string; specialite: string | null; service: string | null;
  enCharge: number; enAttente: number; rendezVous: number; moi: boolean;
}
export type StatutRdv = 'En attente' | 'Confirmé' | 'Venu' | 'Absent' | 'Annulé';
export interface Rdv {
  id: number; jour: string; debut: string; fin: string; statut: StatutRdv; motif: string | null; medecinId: number | null; medecin: string | null;
  patientId: number; patient: string; numeroDossier: string | null; telephone: string | null; horsPlanning: boolean; motifAnnulation: string | null;
  ticketId: number | null; ticketNumero?: number; rappeleLe: string | null; rappelePar: string | null; demandeDuPatient: boolean;
}
export interface Plage { id: number; medecinId: number; medecin: string; jour: string; debut: string; fin: string; rendezVous: number; }
export interface Semaine { du: string; au: string; plages: Plage[]; rendezVous: Rdv[]; aConfirmer: number; }
export interface Heure { heure: string; etat: 'LIBRE' | 'PRIS' | 'PASSE'; }
export interface Journee { jour: string; plagePubliee: boolean; heures: Heure[]; }
export interface DemandeRdv {
  medecinId: number; patientId?: number; jour: string; debut: string; duree: number; motif: string; horsPlanning: boolean;
}
export interface DemandePlages { medecinId: number | null; jour: string; jusquau: string | null; jours: string[] | null; debut: string; fin: string; }

/** « Dr Awa Diarra » ; une sage-femme est nommée sans titre. */
export function nomMedecin(m: Medecin): string {
  const nom = `${m.prenom ?? ''} ${m.nom ?? ''}`.trim() || 'Médecin';
  return m.role === 'SAGE_FEMME' ? nom : `Dr ${nom}`;
}

/** Spécialité lisible ; beaucoup de comptes ont le rôle recopié comme spécialité (« Sage_Femme »). */
export function metierMedecin(m: Medecin): string {
  const s = (m.specialite ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[_-]/g, ' ');
  return !s || s === 'medecin' || s === 'sage femme' ? (m.role === 'SAGE_FEMME' ? 'Sage-femme' : 'Médecin') : m.specialite!;
}

@Injectable({providedIn: 'root'})
export class AgendaService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/agenda';

  medecins(sagesFemmes = false): Observable<Medecin[]> {
    return this.http.get<Medecin[]>('/api/personnel/medecins', {...this.options(), params: {sagesFemmes}});
  }
  semaine(du: string, au: string, medecinId: number | null): Observable<Semaine> {
    return this.http.get<Semaine>(this.base, {...this.options(), params: {du, au, ...(medecinId ? {medecinId} : {})}});
  }
  aConfirmer(medecinId: number | null): Observable<Rdv[]> {
    return this.http.get<Rdv[]>(`${this.base}/a-confirmer`, {...this.options(), params: medecinId ? {medecinId} : {}});
  }
  heures(medecinId: number, jour: string, duree: number, ignorer = 0): Observable<Journee> {
    return this.http.get<Journee>(`${this.base}/heures`, {...this.options(), params: {medecinId, jour, duree, ignorer}});
  }
  duPatient(id: number): Observable<Rdv[]> { return this.http.get<Rdv[]>(`${this.base}/patients/${id}`, this.options()); }
  prendre(d: DemandeRdv): Observable<Rdv> { return this.http.post<Rdv>(`${this.base}/rendez-vous`, d, this.options()); }
  deplacer(id: number, d: DemandeRdv): Observable<Rdv> { return this.http.put<Rdv>(`${this.base}/rendez-vous/${id}`, d, this.options()); }
  confirmer(id: number): Observable<Rdv> { return this.action(id, 'confirmer'); }
  annuler(id: number, motif: string): Observable<Rdv> { return this.action(id, 'annuler', {motif}); }
  absent(id: number): Observable<Rdv> { return this.action(id, 'absent'); }
  rappele(id: number): Observable<Rdv> { return this.action(id, 'rappel'); }
  arrive(id: number, motifConsultationId: number): Observable<Rdv> { return this.action(id, 'arrivee', {motifConsultationId}); }
  publier(d: DemandePlages): Observable<{creees: number; ignorees: number; message: string}> {
    return this.http.post<{creees: number; ignorees: number; message: string}>(`${this.base}/plages`, d, this.options());
  }
  modifierPlage(id: number, d: DemandePlages): Observable<void> { return this.http.put<void>(`${this.base}/plages/${id}`, d, this.options()); }
  supprimerPlage(id: number): Observable<void> { return this.http.delete<void>(`${this.base}/plages/${id}`, this.options()); }

  private action(id: number, nom: string, corps: object = {}): Observable<Rdv> {
    return this.http.put<Rdv>(`${this.base}/rendez-vous/${id}/${nom}`, corps, this.options());
  }
  private options() { return {headers: new HttpHeaders({Authorization: `Bearer ${jetonWeb()}`})}; }
}
