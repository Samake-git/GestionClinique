import { jetonWeb } from './session-web';
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Department } from '../interfaces/department.model';
import { RoleType } from '../interfaces/user';
import { Utilisateur } from '../interfaces/Utilisateur';
import { Utilisateurs } from '../interfaces/personnels.model';
import { Permission } from '../interfaces/permission.model';
import { PageResultat } from '../shared/table-pages.component';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private baseUrl = '/api/admin/utilisateurs';
  private apiUrlrole = '/api/admin/roles';
  private apiUrldepartement = '/api/admin/departement';

  constructor(private http: HttpClient) {}

  // Méthode pour récupérer le JWT stocké dans localStorage
  private getJwtToken(): string | null {
    return jetonWeb();
  }

  // Méthode pour générer les headers avec le JWT
  private getAuthHeaders(): HttpHeaders {
    const token = this.getJwtToken();
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`  // Ajout du token JWT dans le header Authorization
    });
  }

  // Récupérer les rôles
  getRoles(): Observable<RoleType[]> {
    return this.http.get<RoleType[]>(`${this.apiUrlrole}/afficher`, { headers: this.getAuthHeaders() });
  }

  // Récupérer les départements
  getDepartements(): Observable<Department[]> {
    return this.http.get<Department[]>(`${this.apiUrldepartement}/Tous_Afficher`, { headers: this.getAuthHeaders() });
  }

  getPermissionCatalog(): Observable<Permission[]> {
    return this.http.get<Permission[]>('/api/admin/permissions', { headers: this.getAuthHeaders() });
  }

  /** Droits par défaut d'un rôle (point de départ quand on choisit les droits à la main). */
  getRoleDefaults(role: string): Observable<Permission[]> {
    return this.http.get<Permission[]>(`/api/admin/permissions/roles/${encodeURIComponent(role)}`, { headers: this.getAuthHeaders() });
  }

  updatePermissions(id: number, permissions: Permission[] | null) {
    return this.http.put<Pick<Utilisateurs, 'permissions' | 'permissionsPersonnalisees'>>(
      `/api/admin/permissions/comptes/${id}`, {permissions}, {headers: this.getAuthHeaders()});
  }

  ajouterUtilisateur(utilisateur: Utilisateur, file?: File): Observable<Utilisateurs> {
    return this.http.post<Utilisateurs>(`${this.baseUrl}/ajouter`, this.userFormData(utilisateur, file), {
      headers: this.getAuthHeaders(),
    });
  }

  /** Une page de l'annuaire du personnel, filtrée côté serveur. */
  getUsersPage(q: string, page: number, taille: number): Observable<PageResultat<Utilisateurs>> {
    return this.http.get<PageResultat<Utilisateurs>>(`${this.baseUrl}/page`, { headers: this.getAuthHeaders(), params: {q, page, taille} });
  }

  getUsers(): Observable<Utilisateurs[]> {
    return this.http.get<Utilisateurs[]>(`${this.baseUrl}/AfficherTous`, { headers: this.getAuthHeaders() });
  }

  updateUser(utilisateur: Utilisateur, file?: File): Observable<Utilisateurs> {
    return this.http.put<Utilisateurs>(`${this.baseUrl}/modifier/${utilisateur.id}`, this.userFormData(utilisateur, file), {
      headers: this.getAuthHeaders(),
    });
  }

  private userFormData(utilisateur: Utilisateur, file?: File): FormData {
    const formData = new FormData();
    formData.append('nom', utilisateur.nom);
    formData.append('prenom', utilisateur.prenom);
    formData.append('username', utilisateur.username);
    if (utilisateur.motDePasse) {
      formData.append('motDePasse', utilisateur.motDePasse);
    }
    formData.append('phone', utilisateur.phone);
    formData.append('email', utilisateur.email);
    formData.append('sexe', utilisateur.sexe);
    formData.append('adresse', utilisateur.adresse);
    formData.append('specialite', utilisateur.specialite);
    formData.append('numeroOrdre', utilisateur.numeroOrdre ?? '');
    formData.append('roletypeId', utilisateur.RoleType.id.toString());
    formData.append('departementId', utilisateur.Department.id.toString());
    if (utilisateur.permissions !== undefined) {
      formData.append('permissions', JSON.stringify(utilisateur.permissions));
    }
    if (file) {
      formData.append('photos', file);
    }
    return formData;
  }

  // Supprimer un utilisateur
  changerAcces(id: number, actif: boolean): Observable<Utilisateurs> {
    return this.http.put<Utilisateurs>(`${this.baseUrl}/${id}/acces`, {}, {headers: this.getAuthHeaders(), params: {actif}});
  }

  deleteUser(userId: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/supprimer/${userId}`, {
      headers: this.getAuthHeaders(),
      responseType: 'text',
    });
  }
}
