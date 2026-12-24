import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpEvent, HttpHeaders, HttpHandlerFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { reponseTexteInterceptor } from './reponse-texte.interceptor';

describe('reponseTexteInterceptor', () => {
  const passer = (e: HttpErrorResponse, methode: 'DELETE' | 'GET' = 'DELETE') => {
    const suite: HttpHandlerFn = () => throwError(() => e) as Observable<HttpEvent<unknown>>;
    let recu: unknown, erreur: unknown;
    TestBed.runInInjectionContext(() => reponseTexteInterceptor(new HttpRequest(methode as 'DELETE', '/api/x'), suite))
      .subscribe({next: r => recu = r, error: x => erreur = x});
    return {recu, erreur};
  };

  it('garde la réussite quand le serveur répond par une phrase', () => {
    const {recu, erreur} = passer(new HttpErrorResponse({status: 200, error: {error: new SyntaxError(), text: 'Le département a été supprimé avec succès.'}}));
    expect(erreur).toBeUndefined();
    expect((recu as HttpResponse<string>).body).toBe('Le département a été supprimé avec succès.');
  });

  it('fait de même quand le navigateur ne rend que l’erreur de lecture', () => {
    const {recu, erreur} = passer(new HttpErrorResponse({status: 200, error: new SyntaxError('Unexpected token')}));
    expect(erreur).toBeUndefined();
    expect((recu as HttpResponse<string>).body).toBe('');
  });

  it('laisse passer un vrai refus, une page HTML et une lecture illisible', () => {
    expect(passer(new HttpErrorResponse({status: 409, error: 'Ce ticket est rattaché à une facture.'})).erreur).toBeDefined();
    expect(passer(new HttpErrorResponse({status: 200, error: new SyntaxError(), headers: new HttpHeaders({'Content-Type': 'text/html'})})).erreur).toBeDefined();
    expect(passer(new HttpErrorResponse({status: 200, error: new SyntaxError()}), 'GET').erreur).toBeDefined();
  });

  it('ne touche pas aux réponses normales', () => {
    TestBed.resetTestingModule().configureTestingModule({providers: [provideHttpClient(withInterceptors([reponseTexteInterceptor])), provideHttpClientTesting()]});
    let recu: unknown;
    TestBed.inject(HttpClient).get('/api/x').subscribe(r => recu = r);
    TestBed.inject(HttpTestingController).expectOne('/api/x').flush({id: 1});
    expect(recu).toEqual({id: 1});
  });
});
