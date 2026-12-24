import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { catchError, of, throwError } from 'rxjs';

/**
 * Quelques actions du serveur répondent par une phrase (« Le département a été supprimé avec succès. ») et non en JSON.
 * Angular en fait une erreur alors que l'action est faite : l'écran annonçait un échec et la ligne restait affichée.
 * Une écriture acceptée (2xx) dont seul le format surprend est une réussite. Les lectures, elles, attendent de vraies
 * données : on ne les touche pas, ni une page HTML reçue à la place du serveur (mauvaise adresse, portail Wi-Fi).
 */
export const reponseTexteInterceptor: HttpInterceptorFn = (requete, suite) => suite(requete).pipe(
  catchError((e: unknown) => {
    const illisible = e instanceof HttpErrorResponse && e.status >= 200 && e.status < 300
      && (e.error instanceof SyntaxError || e.error?.error instanceof SyntaxError);
    if (!illisible || requete.method === 'GET' || /html/i.test(e.headers.get('Content-Type') ?? '')) return throwError(() => e);
    // Corps vide et non « null » : « null » signifie « gardé hors connexion » pour les écrans.
    return of(new HttpResponse({body: e.error?.text ?? '', status: e.status, statusText: e.statusText, headers: e.headers, url: e.url ?? undefined}));
  }));
