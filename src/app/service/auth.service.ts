import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { catchError, concatMap, map, Observable, of, race, shareReplay, tap, timer } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { ReqRep } from '../interfaces/ReqRep';
import { RoleType } from '../interfaces/user';
import { BrouillonsService } from '../hors-ligne/brouillons.service';
import { oublierPourCoupure } from '../hors-ligne/deverrouillage';
import { RepertoirePatientsService } from '../hors-ligne/repertoire-patients.service';
import { utilisateurDuJeton } from '../hors-ligne/hors-ligne.service';
import { jetonWeb, marquerHorsConnexion, memoriserJetonWeb, memoriserProfilWeb, profilWeb } from './session-web';

export interface AccessProfile {
  plateforme?: boolean;
  permissions: Permission[];
  roleType: RoleType | null;
  changementMotDePasse?: boolean;
  /** Nom et titres de la personne connectée : signent ce qui s'imprime pendant une coupure. */
  identite?: Identite | null;
}
export interface Identite { nom: string | null; prenom: string | null; specialite?: string | null; numeroOrdre?: string | null; telephone?: string | null; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly repertoire = inject(RepertoirePatientsService);
  private readonly brouillons = inject(BrouillonsService);
  private readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  // Après une actualisation (F5), l'onglet reprend son jeton ; les droits sont revérifiés par les gardes des routes.
  private readonly token = signal<string | null>(isPlatformBrowser(inject(PLATFORM_ID)) ? jetonWeb() : null);
  private readonly profile = signal<AccessProfile | null>(isPlatformBrowser(inject(PLATFORM_ID)) && jetonWeb() ? profilWeb<AccessProfile>() : null);
  readonly isAuthenticated = computed(() => Boolean(this.token()));
  /** Dernière fois que le serveur a confirmé ces droits (0 : jamais depuis l'ouverture de la page). */
  private verifieLe = 0;

  constructor() {
    if (this.inBrowser) {
      try { localStorage.removeItem('jwt'); localStorage.removeItem('userRole'); } catch { /* Stockage désactivé. */ }
    }
  }

  startSession(response: ReqRep): void {
    if (!this.inBrowser) return;
    this.remplacerJeton(response.token);
    this.definirProfil({permissions: response.permissions ?? [], roleType: response.roleType ?? null,
      changementMotDePasse: response.changementMotDePasse === true, plateforme: response.plateforme === true,
      identite: response.nom ? {nom: response.nom, prenom: response.prenom, telephone: response.phone} : null});
    this.verifieLe = Date.now();
    marquerHorsConnexion(false);
  }

  /** Coupure : session rouverte sur ce poste à partir de sa copie chiffrée (voir hors-ligne/deverrouillage.ts). */
  reprendreHorsConnexion(jeton: string, profil: AccessProfile): void {
    if (!this.inBrowser) return;
    this.remplacerJeton(jeton);
    this.definirProfil(profil);
    marquerHorsConnexion(true);
  }

  /** Profil courant, pour la copie gardée en cas de coupure. */
  profilCourant(): AccessProfile | null { return this.profile(); }

  private definirProfil(p: AccessProfile | null): void {
    this.profile.set(p);
    if (this.inBrowser) memoriserProfilWeb(p);
  }

  logout(): void {
    const jeton = this.token();
    this.brouillons.oublier();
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
    if (this.inBrowser) void this.repertoire.effacer();
    this.remplacerJeton(null);
    this.definirProfil(null);
    marquerHorsConnexion(false);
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
        this.definirProfil(profile);
        this.verifieLe = Date.now();
        if (this.inBrowser) marquerHorsConnexion(false);
        return true;
      }),
      catchError((error: HttpErrorResponse) => {
        // Coupure de réseau ou serveur injoignable : on garde les droits déjà connus pour continuer à travailler hors connexion.
        if (this.token() === token && this.profile() && (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)) {
          return of(true);
        }
        if (this.token() === token) {
          this.definirProfil(null);
          if (error.status === 401 || error.status === 403) this.viderSession();
        }
        return of(false);
      }),
    );
  }

  /**
   * Pour ouvrir un écran. Sur un réseau lent, chaque question au serveur coûte une seconde ou plus : des droits confirmés il y a
   * moins de cinq minutes suffisent, et la vérification se refait derrière, au plus une fois par minute. Sinon on attend la
   * réponse, 2,5 s au plus. Le serveur contrôle de toute façon chaque demande ; {@code refus} est appelé si la vérification échoue.
   */
  verifierSansAttendre(refus: () => void): Observable<boolean> {
    const connu = this.profile(), age = Date.now() - this.verifieLe;
    if (!connu || connu.changementMotDePasse) return this.refreshPermissions();
    if (age < 60_000) return of(true);
    let ouvert = age < 5 * 60_000;
    const verification = this.refreshPermissions().pipe(tap(ok => { if (ouvert && !ok) refus(); }), shareReplay(1));
    verification.subscribe();
    return ouvert ? of(true) : race(verification, timer(2500).pipe(map(() => ouvert = true)));
  }

  identite(): Identite | null { return this.profile()?.identite ?? null; }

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
        oublierPourCoupure(utilisateurDuJeton());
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
