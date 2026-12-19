import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { HorsLigneService, nouvelleCle } from './hors-ligne.service';

/** Réponse donnée à l'écran quand une saisie est gardée pour plus tard : le corps est vide, l'en-tête le signale. */
export const EN_TETE_HORS_LIGNE = 'X-Keneyaso-Hors-Ligne';

/**
 * Chaque saisie autorisée hors connexion reçoit une clé unique et son heure réelle. Si le réseau manque (ou tombe pendant
 * l'envoi), elle est gardée dans le navigateur et l'écran reçoit une réponse « 202 gardée » au lieu d'une erreur.
 */
export const horsLigneInterceptor: HttpInterceptorFn = (req, next) => {
  const hl = inject(HorsLigneService);
  const libelle = hl.gardable(req.method, req.url);
  if (!libelle) {
    return next(req).pipe(
      tap({next: e => { if (e instanceof HttpResponse) hl.signalerSucces(); },
        error: (e: HttpErrorResponse) => { if (e.status === 0) hl.signalerEchecReseau(); }}));
  }
  const cle = req.headers.get('Idempotency-Key') ?? nouvelleCle();
  const saisiLe = req.headers.get('X-Saisi-Le') ?? new Date().toISOString();
  const envoyee = req.clone({setHeaders: {'Idempotency-Key': cle, 'X-Saisi-Le': saisiLe}});
  const garder = (): Observable<HttpResponse<null>> => from(hl.garder(req.urlWithParams, req.body, libelle, cle, saisiLe)).pipe(
    map(() => new HttpResponse<null>({status: 202, body: null, headers: envoyee.headers.set(EN_TETE_HORS_LIGNE, '1')})));
  if (!hl.enLigne()) return garder() as Observable<never>;
  return next(envoyee).pipe(
    tap(e => { if (e instanceof HttpResponse) hl.signalerSucces(); }),
    catchError((e: HttpErrorResponse) => {
      if (e.status === 0) {
        hl.signalerEchecReseau();
        return garder() as Observable<never>;
      }
      return throwError(() => e);
    }),
  );
};

/** Vrai quand la réponse reçue signifie « gardée hors connexion, sera envoyée au retour du réseau ». */
export function estGardee(corps: unknown): boolean { return corps === null; }
