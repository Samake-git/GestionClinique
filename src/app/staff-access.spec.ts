import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { canAccess } from './staff-access';
import { AuthService } from './service/auth.service';

describe('Accès aux espaces de la plateforme', () => {
  const auth = jasmine.createSpyObj<AuthService>('AuthService', ['isPlatformAdmin', 'isUserAdmin', 'hasPermission']);

  beforeEach(() => {
    auth.isPlatformAdmin.and.returnValue(false);
    auth.isUserAdmin.and.returnValue(false);
    auth.hasPermission.and.returnValue(false);
  });

  it('réserve les abonnements au compte plateforme', () => {
    auth.isUserAdmin.and.returnValue(true);
    expect(canAccess(auth, 'PLATEFORME')).toBeFalse();
    auth.isPlatformAdmin.and.returnValue(true);
    expect(canAccess(auth, 'PLATEFORME')).toBeTrue();
  });

  it('ne donne pas les pages cliniques au compte plateforme', () => {
    auth.isPlatformAdmin.and.returnValue(true);
    auth.isUserAdmin.and.returnValue(true);
    expect(canAccess(auth, 'ADMIN')).toBeFalse();
    expect(canAccess(auth, ['LABORATOIRE.READ'])).toBeFalse();
  });
});

describe('Ouverture d’un écran sur une connexion très lente', () => {
  const session = {token: 'x.eyJzdWIiOiI1In0.y', permissions: ['SOINS.READ'], roleType: {nom: 'INFIRMIER'}} as any;
  let auth: AuthService, http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    auth = TestBed.inject(AuthService); http = TestBed.inject(HttpTestingController); auth.startSession(session);
  });
  afterEach(() => sessionStorage.clear());

  it('ouvre avec les droits connus après 2,5 s, puis ferme si le serveur refuse', fakeAsync(() => {
    let ouvert: boolean | undefined, refuse = false;
    tick(10 * 60_000);
    auth.verifierSansAttendre(() => refuse = true).subscribe(ok => ouvert = ok);
    tick(2000); expect(ouvert).toBeUndefined();
    tick(600); expect(ouvert).toBeTrue();
    http.expectOne('/api/auth/permissions').flush(null, {status: 401, statusText: 'Refus'});
    expect(refuse).toBeTrue();
    expect(auth.isAuthenticated()).toBeFalse();
  }));
  it('suit la réponse du serveur quand elle arrive à temps', fakeAsync(() => {
    let ouvert: boolean | undefined;
    tick(10 * 60_000);
    auth.verifierSansAttendre(() => fail('déjà répondu')).subscribe(ok => ouvert = ok);
    http.expectOne('/api/auth/permissions').flush(null, {status: 401, statusText: 'Refus'});
    tick(3000); expect(ouvert).toBeFalse();
  }));
  it('ouvre tout de suite avec des droits confirmés récemment, et les revérifie derrière', fakeAsync(() => {
    let ouvert: boolean | undefined, refuse = false;
    auth.verifierSansAttendre(() => refuse = true).subscribe(ok => ouvert = ok);
    expect(ouvert).toBeTrue();
    http.expectNone('/api/auth/permissions'); // confirmés à la connexion, il y a moins d'une minute
    tick(2 * 60_000);
    ouvert = undefined;
    auth.verifierSansAttendre(() => refuse = true).subscribe(ok => ouvert = ok);
    expect(ouvert).toBeTrue();
    http.expectOne('/api/auth/permissions').flush(null, {status: 401, statusText: 'Refus'});
    expect(refuse).toBeTrue();
  }));
});
