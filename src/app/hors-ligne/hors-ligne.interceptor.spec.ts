import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { horsLigneInterceptor } from './hors-ligne.interceptor';
import { HorsLigneService } from './hors-ligne.service';

describe('serveur arrêté derrière la porte d’entrée', () => {
  const echec = async (statut: number) => {
    const http = TestBed.inject(HttpClient), faux = TestBed.inject(HttpTestingController);
    const recu = new Promise<HttpErrorResponse>(r => http.post('/api/admin/departement/creer', {}).subscribe({error: r}));
    faux.expectOne('/api/admin/departement/creer').flush(null, {status: statut, statusText: 'x'});
    return recu;
  };
  beforeEach(() => TestBed.configureTestingModule({providers: [provideHttpClient(withInterceptors([horsLigneInterceptor])), provideHttpClientTesting()]}));
  // La sonde toutes les 15 secondes ne doit pas survivre au test.
  afterEach(() => TestBed.inject(HorsLigneService).signalerSucces());

  it('compte comme une coupure quand le programme est arrêté', async () => {
    expect((await echec(502)).status).toBe(0);
    expect(TestBed.inject(HorsLigneService).enLigne()).toBeFalse();
  });
  it('laisse passer un refus du serveur lui-même', async () => {
    expect((await echec(503)).status).toBe(503);
    expect(TestBed.inject(HorsLigneService).enLigne()).toBeTrue();
  });
});

describe('téléphone connecté alors que rien ne passe', () => {
  let http: HttpClient, faux: HttpTestingController, hl: HorsLigneService;
  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({providers: [provideHttpClient(withInterceptors([horsLigneInterceptor])), provideHttpClientTesting()]});
    http = TestBed.inject(HttpClient); faux = TestBed.inject(HttpTestingController); hl = TestBed.inject(HorsLigneService);
    hl.signalerSucces();
  });
  afterEach(() => { hl.signalerSucces(); jasmine.clock().uninstall(); });

  it('n’attend pas sans fin la réponse à une action', () => {
    let statut: number | undefined;
    http.put('/api/admin/departement/modifier/1', {nom: 'Pédiatrie'}).subscribe({error: e => statut = e.status});
    faux.expectOne('/api/admin/departement/modifier/1');
    jasmine.clock().tick(89_000);
    expect(statut).toBeUndefined();
    jasmine.clock().tick(2_000);
    expect(statut).toBe(0);
    expect(hl.enLigne()).toBeFalse();
  });
  it('laisse à un fichier lourd le temps de partir sur un réseau lent', () => {
    let statut: number | undefined;
    const envoi = new FormData();
    envoi.append('fichier', new Blob([new Uint8Array(2_000_000)]), 'photo.jpg');
    http.post('/api/admin/logo', envoi).subscribe({error: e => statut = e.status});
    faux.expectOne('/api/admin/logo');
    jasmine.clock().tick(8 * 60_000);
    expect(statut).toBeUndefined();
    jasmine.clock().tick(3 * 60_000);
    expect(statut).toBe(0);
  });
  it('rend la main aux demandes en attente dès que la coupure est constatée', () => {
    let statut: number | undefined;
    http.delete('/api/admin/departement/supprimer/1').subscribe({error: e => statut = e.status});
    http.get('/api/structure').subscribe();
    faux.expectOne('/api/admin/departement/supprimer/1');
    expect(faux.expectOne('/api/structure').request.headers.has('X-Keneyaso-Coupure')).toBeFalse();
    hl.signalerEchecReseau();
    expect(statut).toBe(0);
    expect(faux.expectOne('/api/structure').request.headers.has('X-Keneyaso-Coupure')).toBeTrue();
  });
  it('demande tout de suite la copie de ce poste quand la coupure est connue', () => {
    http.get('/api/structure').subscribe();
    faux.expectOne(r => r.url === '/api/structure' && !r.headers.has('X-Keneyaso-Coupure')).flush({});
    hl.signalerEchecReseau();
    http.get('/api/structure').subscribe();
    expect(faux.expectOne('/api/structure').request.headers.has('X-Keneyaso-Coupure')).toBeTrue();
  });
});
