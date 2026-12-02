import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Appels HTTP des écrans d’abonnement, avec le jeton de la session (comme les autres services de l’application). */
@Injectable({providedIn: 'root'})
export class ApiAbonnement {
  private readonly http = inject(HttpClient);

  private entetes(): HttpHeaders {
    const jeton = typeof localStorage === 'undefined' ? null : localStorage.getItem('jwt');
    return jeton ? new HttpHeaders({Authorization: `Bearer ${jeton}`}) : new HttpHeaders();
  }

  get<T>(url: string, params?: Record<string, string>): Observable<T> {
    return this.http.get<T>(url, {headers: this.entetes(), params});
  }

  post<T>(url: string, corps: unknown): Observable<T> {
    return this.http.post<T>(url, corps, {headers: this.entetes()});
  }

  /** Fichier protégé (justificatif), lu avec le jeton de session. */
  blob(url: string): Observable<Blob> {
    return this.http.get(url, {headers: this.entetes(), responseType: 'blob'});
  }

  put<T>(url: string, corps: unknown): Observable<T> {
    return this.http.put<T>(url, corps, {headers: this.entetes()});
  }
}
