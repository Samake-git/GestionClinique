import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { ReqRep } from '../interfaces/ReqRep';
import { RoleType } from '../interfaces/user';

interface AccessProfile {
  plateforme?: boolean;
  permissions: Permission[];
  roleType: RoleType | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly token = signal(this.inBrowser ? localStorage.getItem('jwt') : null);
  private readonly profile = signal<AccessProfile | null>(null);
  readonly isAuthenticated = computed(() => Boolean(this.token()));

  startSession(response: ReqRep): void {
    localStorage.setItem('jwt', response.token);
    this.token.set(response.token);
    this.profile.set({permissions: response.permissions ?? [], roleType: response.roleType ?? null});
  }

  logout(): void {
    if (this.inBrowser) {
      localStorage.removeItem('jwt');
      localStorage.removeItem('userRole');
    }
    this.token.set(null);
    this.profile.set(null);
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
        if (this.token() === token) {
          this.profile.set(null);
          if (error.status === 401 || error.status === 403) this.logout();
        }
        return of(false);
      }),
    );
  }

  hasPermission(permission: Permission): boolean {
    return this.profile()?.permissions?.includes(permission) === true;
  }
  isPlatformAdmin(): boolean { return this.profile()?.plateforme === true; }

  getUserRole(): RoleType | null {
    return this.profile()?.roleType ?? null;
  }

  isUserAdmin(): boolean {
    return this.getUserRole()?.nom === 'ADMIN';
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
