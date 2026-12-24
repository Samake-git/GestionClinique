import { jetonWeb } from './session-web';
import { ContexteSaisie, saisieDe } from '../hors-ligne/regles-hors-ligne';
// consultation.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Consultation } from '../interfaces/consultation.model';
import { Patient } from '../interfaces/patient.model';
import { PageResultat } from '../shared/table-pages.component';

@Injectable({
  providedIn: 'root',
})
export class ConsultationService {
  private baseUrl = '/api/medecin/Consultation';

  private baseUrl1 = '/api/medecin/patients/afficherTous'

  constructor(private http: HttpClient) {}

    // Méthode pour récupérer le JWT stocké dans localStorage
    private getJwtToken(): string | null {
      return jetonWeb();
    }
  
    // Méthode pour générer les headers avec le JWT
    private getAuthHeaders(): HttpHeaders {
      const token = this.getJwtToken();
      return new HttpHeaders({
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`  // Ajout du token JWT dans le header Authorization
      });
    }

    getAllPatients(): Observable<Patient[]> {
        return this.http.get<Patient[]>(this.baseUrl1, { headers: this.getAuthHeaders() });
      }

    ajouterConsultation(consultation: any, contexte: ContexteSaisie = {}): Observable<any> {
        return this.http.post<any>(`${this.baseUrl}/ajouter`, consultation, { headers: this.getAuthHeaders(), context: saisieDe(contexte) });
    }

    modifierConsultation(id: number, consultation: Consultation): Observable<void> {
        return this.http.put<void>(`${this.baseUrl}/modifier/${id}`, consultation, { headers: this.getAuthHeaders() });
    }

    // Supprimer une consultation
    supprimerConsultation(id: number): Observable<void> {
        return this.http.delete<void>(`${this.baseUrl}/supprimer/${id}` , { headers: this.getAuthHeaders() });
    }

    /** Une page de consultations, filtrée côté serveur. */
    getConsultationsPage(q: string, page: number, taille: number): Observable<PageResultat<Consultation>> {
        return this.http.get<PageResultat<Consultation>>(`${this.baseUrl}/page`, { headers: this.getAuthHeaders(), params: {q, page, taille} });
    }

    // Afficher toutes les consultations
    getAllConsultations(): Observable<Consultation[]> {
        return this.http.get<Consultation[]>(`${this.baseUrl}/affichertous`, { headers: this.getAuthHeaders() });
    }

    // Afficher une consultation par ID
    getConsultationById(id: number): Observable<Consultation> {
        return this.http.get<Consultation>(`${this.baseUrl}/afficher/${id}` , { headers: this.getAuthHeaders() });
    }

}
