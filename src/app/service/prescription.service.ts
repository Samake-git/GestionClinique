import { jetonWeb } from './session-web';
import { ContexteSaisie, saisieDe } from '../hors-ligne/regles-hors-ligne';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AlerteOrdonnance, ContexteOrdonnance, MedicamentSuggere, Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { Patient } from '../interfaces/patient.model';
import { PageResultat } from '../shared/table-pages.component';

@Injectable({
  providedIn: 'root'
})
export class PrescriptionService {
  private apiUrl = '/api/medecin/prescriptions';
  private detailUrl = '/api/medecin/prescriptionDetail'; // URL pour les détails de prescription
  private baseUrl1 = '/api/medecin/patients/afficherTous';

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

  // Récupérer tous les patients
  getAllPatients(): Observable<Patient[]> {
    return this.http.get<Patient[]>(this.baseUrl1, { headers: this.getAuthHeaders() });
  }

  // Créer une prescription
  createPrescription(prescription: any): Observable<Prescription> {
    return this.http.post<Prescription>(`${this.apiUrl}/ajouter`, prescription, { headers: this.getAuthHeaders() });
  }

  /** Une page de prescriptions, filtrée côté serveur. */
  getPrescriptionsPage(q: string, page: number, taille: number): Observable<PageResultat<Prescription>> {
    return this.http.get<PageResultat<Prescription>>(`${this.apiUrl}/page`, { headers: this.getAuthHeaders(), params: {q, page, taille} });
  }

  /** Âge, poids le plus récent et allergies du patient, à afficher pendant la rédaction. */
  contexte(patientId: number): Observable<ContexteOrdonnance> {
    return this.http.get<ContexteOrdonnance>(`${this.apiUrl}/contexte/${patientId}`, { headers: this.getAuthHeaders() });
  }

  /** Suggestions : produits en stock, médicaments déjà prescrits, liste de base en DCI. */
  medicaments(): Observable<MedicamentSuggere[]> {
    return this.http.get<MedicamentSuggere[]>(`${this.apiUrl}/medicaments`, { headers: this.getAuthHeaders() });
  }

  /** Allergie connue, doublon, poids manquant chez l’enfant. */
  controler(patientId: number, poids: number | null, medicaments: string[]): Observable<AlerteOrdonnance[]> {
    return this.http.post<AlerteOrdonnance[]>(`${this.apiUrl}/controle`, {patientId, poids, medicaments}, { headers: this.getAuthHeaders() });
  }

  /** Ordonnance et médicaments enregistrés en une seule fois. */
  creerComplete(requete: {patientId: number; consultationId?: number | null; commentaire?: string; poids?: number | null;
                          lignes: PrescriptionDetail[]}, contexte: ContexteSaisie = {}): Observable<Prescription> {
    return this.http.post<Prescription>(`${this.apiUrl}/complete`, requete, { headers: this.getAuthHeaders(), context: saisieDe(contexte) });
  }

  /** Ordonnance imprimable (PDF A4). */
  /** Cachet personnel du médecin connecté (PNG), distinct de celui de la clinique. */
  monCachet(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/mon-cachet`, { headers: new HttpHeaders({Authorization: `Bearer ${this.getJwtToken()}`}), responseType: 'blob' });
  }

  deposerCachet(fichier: File): Observable<void> {
    const donnees = new FormData();
    donnees.append('fichier', fichier);
    return this.http.post<void>(`${this.apiUrl}/mon-cachet`, donnees, { headers: new HttpHeaders({Authorization: `Bearer ${this.getJwtToken()}`}) });
  }

  retirerCachet(): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/mon-cachet`, { headers: new HttpHeaders({Authorization: `Bearer ${this.getJwtToken()}`}) });
  }

  pdf(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/pdf`, { headers: new HttpHeaders({Authorization: `Bearer ${this.getJwtToken()}`}), responseType: 'blob' });
  }

  // Récupérer toutes les prescriptions
  getAllPrescriptions(): Observable<Prescription[]> {
    return this.http.get<Prescription[]>(`${this.apiUrl}/afficherTous`, { headers: this.getAuthHeaders() });
  }

  // Récupérer une prescription par ID
  getPrescriptionById(id: number): Observable<Prescription> {
    return this.http.get<Prescription>(`${this.apiUrl}/afficher/${id}`, { headers: this.getAuthHeaders() });
  }

  // Modifier une prescription existante
  updatePrescription(id: number, updatedPrescriptionData: {
    prescription: { commentaire: string };
    details: PrescriptionDetail[];
  }): Observable<Prescription> {
    return this.http.put<Prescription>(`${this.apiUrl}/modifier/${id}`, updatedPrescriptionData, { headers: this.getAuthHeaders() });
  }

  // Supprimer une prescription par ID
  deletePrescription(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/supprimer/${id}`, { headers: this.getAuthHeaders() });
  }

  // Créer un détail de prescription
  createPrescriptionDetail(detailData: PrescriptionDetail, prescriptionId: number): Observable<PrescriptionDetail> {
    return this.http.post<PrescriptionDetail>(`${this.detailUrl}/ajouter`, detailData, { headers: this.getAuthHeaders(), params: {prescriptionId} });
  }

  // Récupérer tous les détails de prescription
  getAllPrescriptionDetails(): Observable<PrescriptionDetail[]> {
    return this.http.get<PrescriptionDetail[]>(`${this.detailUrl}/afficherTous`, { headers: this.getAuthHeaders() });
  }

  // Récupérer un détail de prescription par ID
  getPrescriptionDetailById(id: number): Observable<PrescriptionDetail> {
    return this.http.get<PrescriptionDetail>(`${this.detailUrl}/afficher/${id}`, { headers: this.getAuthHeaders() });
  }

  // Modifier un détail de prescription
  updatePrescriptionDetail(id: number, updatedDetail: PrescriptionDetail): Observable<PrescriptionDetail> {
    return this.http.put<PrescriptionDetail>(`${this.detailUrl}/modifier/${id}`, updatedDetail, { headers: this.getAuthHeaders() });
  }

  // Supprimer un détail de prescription
  deletePrescriptionDetail(id: number): Observable<void> {
    return this.http.delete<void>(`${this.detailUrl}/supprimer/${id}`, { headers: this.getAuthHeaders() });
  }

  // Récupérer tous les détails de prescription pour une prescription donnée

  getPrescriptionDetails(prescriptionId: number): Observable<PrescriptionDetail[]> {
    return this.http.get<PrescriptionDetail[]>(`${this.detailUrl}/prescription/${prescriptionId}`, { headers: this.getAuthHeaders() });
  }


}
