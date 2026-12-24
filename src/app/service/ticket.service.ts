import { from, catchError, throwError } from 'rxjs';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { ContexteSaisie, saisieDe } from '../hors-ligne/regles-hors-ligne';
import { RepertoirePatientsService } from '../hors-ligne/repertoire-patients.service';
import { jetonWeb } from './session-web';
// ticket.service.ts
import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PatientAccueil, Ticket } from '../interfaces/ticket.model';
import { PageResultat } from '../shared/table-pages.component';

@Injectable({
  providedIn: 'root',
})
export class TicketService {
  private baseUrl = '/api/receptionniste/ticket';
  private baseUrl1 =  '/api/medecin/ticket';
  private baseUrl2 ='/api/tableau-de-bord/caisse/total';


  private readonly horsLigne = inject(HorsLigneService);
  private readonly repertoire = inject(RepertoirePatientsService);

  constructor(private http: HttpClient) {}

  private getJwtToken(): string | null {
    return jetonWeb();
  }

  private getAuthHeaders(): HttpHeaders {
    const token = this.getJwtToken();
    return new HttpHeaders({
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    });
  }

  /** Une page de la file d'accueil, filtrée côté serveur. */
  getTicketsPage(q: string, page: number, taille: number, filtres: {etat?: string; periode?: string; ordre?: string} = {}): Observable<PageResultat<Ticket>> {
    return this.http.get<PageResultat<Ticket>>(`${this.baseUrl}/page`, { headers: this.getAuthHeaders(),
      params: {q, page, taille, etat: filtres.etat ?? '', periode: filtres.periode ?? 'tout', ordre: filtres.ordre ?? 'recent'} });
  }

  /** Nombre de tickets par onglet (TOUS, ATTENTE, PRIS, CONSULTATION, TRAITE, MES). */
  compteurs(periode: string): Observable<Record<string, number>> {
    return this.http.get<Record<string, number>>(`${this.baseUrl}/compteurs`, { headers: this.getAuthHeaders(), params: {periode} });
  }

  /** Le médecin prend le patient qui attend depuis le plus longtemps aujourd'hui. */
  prendreSuivant(): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.baseUrl1}/suivant`, {}, { headers: this.getAuthHeaders() });
  }

  /** En ligne : recherche du serveur. Pendant une coupure : répertoire gardé sur ce poste (voir RepertoirePatientsService). */
  rechercherPatients(recherche: string): Observable<PatientAccueil[]> {
    const local = () => from(this.repertoire.chercher(recherche));
    if (!this.horsLigne.enLigne()) return local();
    return this.http.get<PatientAccueil[]>(`${this.baseUrl}/patients`, {
      headers: this.getAuthHeaders(),
      params: {recherche},
    }).pipe(catchError(e => e?.status === 0 ? local() : throwError(() => e)));
  }

  /** Inscription rapide : la fiche du patient (nom facultatif, téléphone) et son ticket en une seule fois. */
  createTicketRapide(demande: {motifConsultationId: number; description: string; tel: string; nomComplet: string; medecinId?: number | null},
                     contexte: ContexteSaisie = {}): Observable<Ticket> {
    return this.http.post<Ticket>(`${this.baseUrl}/rapide`, demande, { headers: this.getAuthHeaders(), context: saisieDe(contexte) });
  }

  createTicket(ticket: Ticket, contexte: ContexteSaisie = {}): Observable<Ticket> {
    return this.http.post<Ticket>(`${this.baseUrl}/Creer`, ticket, { headers: this.getAuthHeaders(), context: saisieDe(contexte) });
  }

  updateTicket(ticket: Ticket): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.baseUrl}/modifier/${ticket.id}`, ticket, { headers: this.getAuthHeaders() });
  }

  deleteTicket(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/supprimer/${id}`, { headers: this.getAuthHeaders() });
  }

  getTicketsEnAttente(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl}/en-attente`, { headers: this.getAuthHeaders() });
  }

  getTicketsEnCours(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl}/en-cours`, { headers: this.getAuthHeaders() });
  }

  getTicketsTraites(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl}/traites`, { headers: this.getAuthHeaders() });
  }

  getTotalTickets(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl}/total`, { headers: this.getAuthHeaders() });
  }

  getTotalArgent(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl2}`, { headers: this.getAuthHeaders() });
  }

  getTotalPatients(): Observable<number> {
    return this.http.get<number>(`${this.baseUrl}/Patient_total`, { headers: this.getAuthHeaders() });
  }

  getTicketsByCreationDate(): Observable<Record<string, number>> {
    return this.http.get<Record<string, number>>(`${this.baseUrl}/par-date-creation`, {headers: this.getAuthHeaders()});
  }

  // Nouvelle méthode pour obtenir un ticket par ID
  getTicketById(ticketId: number): Observable<Ticket> {
    return this.http.get<Ticket>(`${this.baseUrl}/afficher/${ticketId}`, { headers: this.getAuthHeaders() });
  }

   // Méthodes pour prendre en charge un ticket
   prendreEnCharge(ticketId: number): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.baseUrl1}/prise-en-charge/${ticketId}`, {}, { headers: this.getAuthHeaders() });
  }

  /** Rendre le ticket à la file d'attente (avant la consultation). */
  liberer(ticketId: number): Observable<Ticket> {
    return this.http.put<Ticket>(`${this.baseUrl1}/liberer/${ticketId}`, {}, { headers: this.getAuthHeaders() });
  }

    // Méthode pour traiter un ticket
    traiter(ticketId: number): Observable<Ticket> {
      return this.http.put<Ticket>(`${this.baseUrl1}/traiter/${ticketId}`, {}, { headers: this.getAuthHeaders() });
    }

}
