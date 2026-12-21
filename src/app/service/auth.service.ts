import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { catchError, concatMap, map, Observable, of, tap } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { ReqRep } from '../interfaces/ReqRep';
import { RoleType } from '../interfaces/user';
import { jetonWeb, memoriserJetonWeb } from './session-web';

interface AccessProfile {
  plateforme?: boolean;
  permissions: Permission[];
  roleType: RoleType | null;
  changementMotDePasse?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // Après une actualisation (F5), l'onglet reprend son jeton ; les droits sont revérifiés par les gardes des routes.
  private readonly token = signal<string | null>(isPlatformBrowser(inject(PLATFORM_ID)) ? jetonWeb() : null);
  private readonly profile = signal<AccessProfile | null>(null);
  readonly isAuthenticated = computed(() => Boolean(this.token()));

  constructor() {
    if (this.inBrowser) {
      try { localStorage.removeItem('jwt'); localStorage.removeItem('userRole'); } catch { /* Stockage désactivé. */ }
    }
  }

  startSession(response: ReqRep): void {
    if (!this.inBrowser) return;
    this.remplacerJeton(response.token);
    this.profile.set({permissions: response.permissions ?? [], roleType: response.roleType ?? null,
      changementMotDePasse: response.changementMotDePasse === true, plateforme: response.plateforme === true});
  }

  logout(): void {
    const jeton = this.token();
    this.viderSession();
    if (jeton) this.revoquer(jeton);
  }

  revoquer(jeton: string): void {
    const entetes = {headers: {Authorization: `Bearer ${jeton}`}};
    // La conversation de l'assistant est oubliée côté serveur avant que le jeton ne soit révoqué.
    this.http.post('/api/assistant/oublier', null, entetes).pipe(catchError(() => of(null)),
      concatMap(() => this.http.post('/api/auth/logout', null, entetes).pipe(catchError(() => of(null))))).subscribe();
  }

  private viderSession(): void {
    if (this.inBrowser) try { sessionStorage.removeItem('keneyaso.assistant.brouillon'); } catch { /* Stockage désactivé. */ }
    // Les données gardées pour les coupures sont effacées : le poste peut être partagé.
    if (this.inBrowser) try { navigator.serviceWorker?.controller?.postMessage({type: 'oublier'}); } catch { /* Pas de service worker. */ }
    this.remplacerJeton(null);
    this.profile.set(null);
  }

  private remplacerJeton(valeur: string | null): void {
    memoriserJetonWeb(valeur);
    this.token.set(valeur);
  }

  refreshPermissions(): Observable<boolean> {
    const token = this.token();
    if (!token) return of(false);

    return this.http.get<AccessProfile>('/api/auth/permissions', {
      headers: {Authorization: `Bearer ${token}`},
    }).pipe(
      map(profile => {
        if (this.token() !== token) return false;
        if (profile.roleType?.nom === 'PATIENT') {
          this.logout();
          return false;
        }
        this.profile.set(profile);
        return true;
      }),
      catchError((error: HttpErrorResponse) => {
        // Coupure de réseau ou serveur injoignable : on garde les droits déjà connus pour continuer à travailler hors connexion.
        if (this.token() === token && this.profile() && (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)) {
          return of(true);
        }
        if (this.token() === token) {
          this.profile.set(null);
          if (error.status === 401 || error.status === 403) this.viderSession();
        }
        return of(false);
      }),
    );
  }

  hasPermission(permission: Permission): boolean {
    return this.profile()?.permissions?.includes(permission) === true;
  }
  isPlatformAdmin(): boolean { return this.profile()?.plateforme === true; }
  /** Compte au mot de passe provisoire : il doit d'abord en choisir un. */
  doitChangerMotDePasse(): boolean { return this.profile()?.changementMotDePasse === true; }

  /** Page d'arrivée selon le rôle (chacun arrive sur son travail du jour). */
  accueil(): string {
    if (this.isPlatformAdmin()) return '/plateforme';
    if (this.doitChangerMotDePasse()) return '/mot-de-passe';
    const role = this.getUserRole()?.nom;
    return role === 'KINESITHERAPEUTE' ? '/reeducation' : role === 'CAISSIER' ? '/caisse' : role === 'PHARMACIEN' ? '/pharmacie'
      : role === 'COMPTABLE' ? '/depenses' : role === 'LABORANTIN' ? '/laboratoire' : '/dashboard';
  }

  changerMotDePasse(ancienMotDePasse: string, nouveauMotDePasse: string) {
    const jeton = this.token();
    return this.http.put<{message: string; token: string}>('/api/auth/mot-de-passe', {ancienMotDePasse, nouveauMotDePasse},
      {headers: {Authorization: `Bearer ${jeton}`}}).pipe(tap(reponse => {
        if (this.token() === jeton) this.remplacerJeton(reponse.token);
        else if (reponse.token) this.revoquer(reponse.token);
      }));
  }

  getUserRole(): RoleType | null {
    return this.profile()?.roleType ?? null;
  }

  isUserAdmin(): boolean {
    return this.getUserRole()?.nom === 'ADMIN';
  }

  /** Le dossier médical est réservé aux médecins habilités (secret médical, contrôlé aussi par le serveur). */
  peutOuvrirDossier(): boolean {
    return this.isUserMedecin() && this.hasPermission('DOSSIER.READ');
  }

  isUserMedecin(): boolean {
    return this.getUserRole()?.nom === 'MEDECIN';
  }

  isUserLaborantin(): boolean {
    return this.getUserRole()?.nom === 'LABORANTIN';
  }

  isUserReceptionniste(): boolean {
    return this.getUserRole()?.nom === 'RECEPTIONNISTE';
  }
}
