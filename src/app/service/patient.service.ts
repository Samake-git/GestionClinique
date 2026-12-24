import { jetonWeb } from './session-web';

import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { saisieDe } from '../hors-ligne/regles-hors-ligne';
import { PageResultat } from '../shared/table-pages.component';
import { Patient } from '../interfaces/patient.model'; // Assurez-vous d'avoir le bon chemin vers votre modèle Patient

@Injectable({
  providedIn: 'root',
})
export class PatientService {
  private baseUrl = '/api/medecin/patients';

  constructor(private http: HttpClient) {}

  // Méthode pour récupérer le JWT stocké dans localStorage
  private getJwtToken(): string | null {
    return jetonWeb();
  }

  // Méthode pour générer les headers avec le JWT
  private getAuthHeaders(): HttpHeaders {
    const token = this.getJwtToken();
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
  }

  // Ajouter un patient (avec gestion du fichier image)
  addPatient(patient: Patient, file?: File, confirmerDoublon = false): Observable<Patient> {
    const formData: FormData = new FormData();
    if (confirmerDoublon) formData.append('confirmerDoublon', 'true');

    // Ajouter les champs patient au FormData
    formData.append('nom', patient.nom);
    formData.append('prenom', patient.prenom);
    formData.append('email', patient.email ?? '');
    formData.append('phone', patient.phone);
    // Identifiant (= téléphone) et mot de passe provisoire sont créés par le serveur quand ils ne sont pas fournis.
    if (patient.username) formData.append('username', patient.username);
    if (patient.motDePasse) formData.append('motDePasse', patient.motDePasse);
    formData.append('sexe', patient.sexe);
    formData.append('adresse', patient.adresse);
    this.ajouterIdentite(formData, patient);
    formData.append('poids', patient.poids);
    formData.append('ethenie', patient.ethenie);

    // Ajouter le fichier image si présent
    if (file) {
      formData.append('photos', file);
    }

    return this.http.post<Patient>(`${this.baseUrl}/ajouter`, formData, { headers: this.getAuthHeaders() });
  }

  /** Nouveau patient reçu pendant une coupure : prénom, nom et téléphone. Sa fiche rejoindra celle que l'accueil fait de son côté. */
  inscrireRapide(nomComplet: string, tel: string): Observable<Patient> {
    return this.http.post<Patient>(`${this.baseUrl}/rapide`, {nomComplet, tel}, {headers: this.getAuthHeaders(), context: saisieDe({nom: nomComplet})});
  }

  /** Une page de patients, filtrée côté serveur (nom, téléphone, e-mail, nº de dossier). */
  getPatientsPage(q: string, page: number, taille: number): Observable<PageResultat<Patient>> {
    return this.http.get<PageResultat<Patient>>(`${this.baseUrl}/page`, {
      headers: this.getAuthHeaders(), params: {q, page, taille},
    });
  }

  // Récupérer tous les patients
  getPatients(): Observable<Patient[]> {
    return this.http.get<Patient[]>(`${this.baseUrl}/afficherTous`, { headers: this.getAuthHeaders() });
  }

  // Mettre à jour un patient (avec gestion du fichier image)
  updatePatient(patient: Patient, file?: File): Observable<Patient> {
    const formData: FormData = new FormData();

    // Ajouter les champs patient au FormData
    formData.append('nom', patient.nom);
    formData.append('prenom', patient.prenom);
    formData.append('email', patient.email ?? '');
    formData.append('phone', patient.phone);
    formData.append('username', patient.username ?? '');
    if (patient.motDePasse) formData.append('motDePasse', patient.motDePasse);
    formData.append('sexe', patient.sexe);
    formData.append('adresse', patient.adresse);
    this.ajouterIdentite(formData, patient);
    formData.append('poids', patient.poids);
    formData.append('ethenie', patient.ethenie);

    // Ajouter le fichier image si présent
    if (file) {
      formData.append('photos', file);
    }

    return this.http.put<Patient>(`${this.baseUrl}/modifier/${patient.id}`, formData, { headers: this.getAuthHeaders() });
  }

  /** Date de naissance (ou âge approximatif), groupe sanguin, profession et contact d'urgence. */
  private ajouterIdentite(formData: FormData, patient: Patient): void {
    if (patient.dateNaissance) formData.append('dateNaissance', patient.dateNaissance);
    else if (patient.age !== null && patient.age !== undefined) formData.append('age', String(patient.age));
    formData.append('dateNaissanceEstimee', String(!!patient.dateNaissanceEstimee));
    for (const champ of ['groupeSanguin', 'profession', 'contactUrgenceNom', 'contactUrgenceTelephone', 'contactUrgenceLien'] as const) {
      formData.append(champ, patient[champ] ?? '');
    }
  }

  /** Nouveau mot de passe provisoire (patient qui l'a oublié) : à changer à la prochaine connexion. */
  reinitialiserAcces(patientId: number): Observable<{identifiant: string; motDePasse: string}> {
    return this.http.post<{identifiant: string; motDePasse: string}>(`${this.baseUrl}/${patientId}/acces-portail`, {},
      { headers: this.getAuthHeaders() });
  }

  // Supprimer un patient
  deletePatient(patientId: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/supprimer/${patientId}`, { headers: this.getAuthHeaders() });
  }

  /** Fusion de deux fiches d'un même patient : aperçu de ce qui sera rattaché à la fiche gardée. */
  apercuFusion(doublonId: number, garderId: number): Observable<ApercuFusion> {
    return this.http.get<ApercuFusion>(`${this.baseUrl}/${doublonId}/fusion-vers/${garderId}`, { headers: this.getAuthHeaders() });
  }

  /** Rattache tout à la fiche gardée puis supprime la fiche en double (droit de suppression des patients). */
  fusionner(doublonId: number, garderId: number, motif: string): Observable<{patient: FicheFusion; elementsDeplaces: number; message: string}> {
    return this.http.delete<{patient: FicheFusion; elementsDeplaces: number; message: string}>(
      `${this.baseUrl}/${doublonId}/fusion-vers/${garderId}`, { headers: this.getAuthHeaders(), params: {motif} });
  }
}

export interface FicheFusion {
  id: number; numeroDossier: string | null; nom: string; prenom: string; sexe: string | null; dateNaissance: string | null;
  telephone: string | null; adresse: string | null; groupeSanguin: string | null; profession: string | null; contactUrgence: string | null;
}
export interface ApercuFusion {
  garder: FicheFusion; doublon: FicheFusion; aDeplacer: {libelle: string; nombre: number}[]; completes: string[]; blocages: string[];
}
