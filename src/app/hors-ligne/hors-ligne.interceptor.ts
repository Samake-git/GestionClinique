import { HttpContextToken, HttpErrorResponse, HttpEvent, HttpEventType, HttpHandlerFn, HttpHeaders, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, defer, filter, finalize, from, map, Observable, of, race, switchMap, take, tap, throwError, timeout } from 'rxjs';
import { BrouillonsService } from './brouillons.service';
import { HorlogeService } from './horloge.service';
import { HorsLigneService, nouvelleCle, utilisateurDuJeton } from './hors-ligne.service';
import { chemin, CONTEXTE_SAISIE, ContexteSaisie, numerosCites, regleDe } from './regles-hors-ligne';
import { completer, repondreLocalement } from './vues-locales';

/** Réponse donnée à l'écran quand une saisie est gardée pour plus tard : l'en-tête le signale. */
export const EN_TETE_HORS_LIGNE = 'X-Keneyaso-Hors-Ligne';
/** Posé par le service worker (public/sw.js) quand il rend sa copie : date de la copie, et raison (coupure ou lenteur). */
const COPIE_DU = 'X-Keneyaso-Copie-Du', COPIE_CAUSE = 'X-Keneyaso-Copie-Cause';
/** Lecture faite d'avance, en silence : son échec ne dit rien de la connexion de l'utilisateur. */
export const EN_SILENCE = new HttpContextToken<boolean>(() => false);

/**
 * Chaque saisie autorisée hors connexion reçoit une clé unique et son heure réelle. Si le réseau manque, tombe pendant l'envoi ou ne
 * répond pas, elle est gardée dans le navigateur et l'écran continue avec une réponse provisoire. Les lectures sont complétées
 * par ce qui attend encore sur ce poste.
 */
export const horsLigneInterceptor: HttpInterceptorFn = (req, suite) => {
  if (!req.url.includes('/api/')) return suite(req);
  const hl = inject(HorsLigneService), horloge = inject(HorlogeService), brouillons = inject(BrouillonsService);
  const next: HttpHandlerFn = r => defer(() => {
    const debut = Date.now();
    return suite(r).pipe(
      tap(e => { if (e instanceof HttpResponse && !e.headers.has(COPIE_DU)) horloge.mesurer(e.headers.get('Date'), debut); }),
      catchError(e => throwError(() => coupure(e))));
  });
  // Reçu par le serveur, ou gardé dans la file : les textes qu'il contenait ne sont plus en danger.
  const recu = tap<HttpEvent<unknown>>(e => { if (e instanceof HttpResponse && req.method !== 'GET') brouillons.envoye(req.body); });
  if (!numerosCites(req.urlWithParams, req.body).length) return traiter(hl, horloge, req, next).pipe(recu);
  // Numéro donné pendant la coupure : remplacé par le vrai dès que le serveur l'a attribué.
  return from(hl.pret).pipe(switchMap(() => {
    const url = hl.traduire(req.urlWithParams), corps = hl.traduire(req.body);
    return traiter(hl, horloge, url === req.urlWithParams && corps === req.body ? req
      : new HttpRequest(req.method as 'POST', url, corps, {headers: req.headers, context: req.context, responseType: req.responseType, reportProgress: req.reportProgress}), next);
  }), recu);
};

/** Posé sur les lectures quand l'écran sait déjà que rien ne passe : le service worker rend sa copie sans attendre. */
const SANS_RESEAU = 'X-Keneyaso-Coupure';

/** Un téléphone peut se dire connecté sans que rien ne passe : au bout de ce délai c'est une coupure, l'écran ne tourne pas sans fin. */
function limiter(req: HttpRequest<unknown>, next: HttpHandlerFn, delai: number): Observable<HttpEvent<unknown>> {
  return next(req).pipe(
    // « Envoyée » n'est pas une réponse : seule celle du serveur arrête l'attente.
    filter(e => e.type !== HttpEventType.Sent),
    timeout({first: delai, with: () => throwError(() => new HttpErrorResponse({status: 0, statusText: 'Sans réponse', url: req.url}))}));
}

/** Au bout de cinq secondes sans réponse, une petite question au serveur dit si le réseau passe vraiment. */
function surveiller<T>(hl: HorsLigneService, envoi: Observable<T>): Observable<T> {
  return defer(() => {
    const doute = setTimeout(() => void hl.douter(), 5_000);
    return envoi.pipe(finalize(() => clearTimeout(doute)));
  });
}

/** Coupure constatée ailleurs pendant qu'on attendait encore : la suite est faite tout de suite, au lieu d'attendre pour rien. */
function saufCoupure<T>(hl: HorsLigneService, envoi: Observable<T>, sinon: () => Observable<T>): Observable<T> {
  return race(envoi, hl.coupure.pipe(take(1), switchMap(sinon)));
}

/** Une minute et demie, et davantage pour un fichier : un réseau 2G envoie environ 4 Ko par seconde. */
function delaiEnvoi(corps: unknown): number {
  let octets = 0;
  if (typeof FormData !== 'undefined' && corps instanceof FormData) corps.forEach(v => { octets += typeof v === 'string' ? v.length : v.size; });
  else if (typeof corps === 'string') octets = corps.length;
  else if (corps) octets = JSON.stringify(corps)?.length ?? 0;
  return 90_000 + octets / 4;
}

/** 502 et 504 viennent de la porte d'entrée : le programme derrière est arrêté (mise à jour, panne). Pour l'écran, c'est une coupure. */
function coupure(e: unknown): unknown {
  return e instanceof HttpErrorResponse && (e.status === 502 || e.status === 504) ? new HttpErrorResponse({status: 0, statusText: 'Serveur arrêté', url: e.url ?? undefined}) : e;
}

function traiter(hl: HorsLigneService, horloge: HorlogeService, req: HttpRequest<unknown>, suite: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const enSuspens = hl.inconnus(req.urlWithParams, req.body).length > 0;
  if (req.method === 'GET') return lire(hl, req, suite, enSuspens);
  const next: HttpHandlerFn = r => defer(() => { hl.envoiEnCours(true); return suite(r).pipe(finalize(() => hl.envoiEnCours(false))); });
  const regle = regleDe(req.method, req.url);
  if (!regle) {
    if (enSuspens) return throwError(() => refus(req, 'Cette fiche a été créée pendant la coupure et n’est pas encore partie : cette action sera possible au retour du réseau.'));
    const delai = delaiEnvoi(req.body), envoi = surveiller(hl, limiter(req, next, delai));
    // Un gros envoi peut à lui seul occuper tout le réseau : on le laisse finir.
    return (delai > 95_000 ? envoi : saufCoupure(hl, envoi, () => throwError(() => new HttpErrorResponse({status: 0, statusText: 'Sans réponse', url: req.url})))).pipe(tap({next: e => signaler(hl, e), error: (e: HttpErrorResponse) => { if (e.status === 0) hl.signalerEchecReseau(); }}));
  }
  const cle = req.headers.get('Idempotency-Key') ?? nouvelleCle();
  const saisiLe = req.headers.get('X-Saisi-Le') ?? horloge.maintenant().toISOString();
  const envoyee = req.clone({setHeaders: {'Idempotency-Key': cle, 'X-Saisi-Le': saisiLe}});
  const garder = (tentee = false): Observable<HttpEvent<unknown>> => {
    const non = regle.refus?.(req.body);
    // Déjà parti sans réponse : le serveur l'a peut-être reçu, l'écran propose de réessayer avec la même référence.
    if (non) return throwError(() => tentee ? new HttpErrorResponse({status: 0, url: req.url}) : refus(req, non));
    return from(contexteDe(req).then(contexte => hl.garder(req.urlWithParams, req.body, cle, saisiLe, contexte))).pipe(
      map(corps => new HttpResponse<unknown>({status: 202, body: corps, url: req.url, headers: new HttpHeaders({[EN_TETE_HORS_LIGNE]: '1'})})),
      catchError(() => throwError(() => refus(req, 'Ce navigateur ne peut pas garder la saisie (navigation privée ou mémoire pleine). Notez-la sur papier, ou réessayez avec le réseau.'))));
  };
  if (enSuspens) return garder().pipe(tap(() => { if (hl.enLigne()) void hl.synchroniser(); }));
  if (!hl.enLigne()) return garder();
  return saufCoupure(hl, surveiller(hl, limiter(envoyee, next, patience(req.body))), () => throwError(() => new HttpErrorResponse({status: 0, url: req.url}))).pipe(
    tap(e => signaler(hl, e)),
    catchError((e: unknown) => {
      // Pas de réponse à temps : la saisie est gardée. Si le serveur l'avait déjà reçue, sa clé empêche le doublon.
      if ((e as HttpErrorResponse).status === 0) {
        hl.signalerEchecReseau();
        return garder(true);
      }
      return throwError(() => e);
    }),
  );
}

function lire(hl: HorsLigneService, req: HttpRequest<unknown>, next: HttpHandlerFn, enSuspens: boolean): Observable<HttpEvent<unknown>> {
  const silence = req.context.get(EN_SILENCE);
  const local = (e: unknown) => from(repondreLocalement(req.urlWithParams, hl.saisies(), motif => copiesGardees(motif))).pipe(
    switchMap(corps => corps === undefined ? throwError(() => e) : of(new HttpResponse<unknown>({status: 200, body: corps, url: req.url}))));
  const demander = () => hl.enLigne() ? limiter(req, next, req.responseType === 'json' ? 120_000 : 600_000)
    : limiter(req.clone({setHeaders: {[SANS_RESEAU]: '1'}}), next, 8_000);
  const reponse = enSuspens ? local(refus(req, 'Cette fiche a été créée pendant la coupure : elle sera complète au retour du réseau.', 404))
    : (silence || !hl.enLigne() ? demander() : saufCoupure(hl, surveiller(hl, demander()), demander)).pipe(
      tap(e => { if (!silence) signaler(hl, e); }),
      catchError((e: HttpErrorResponse) => {
        if (e.status !== 0 || silence) return throwError(() => e);
        hl.signalerEchecReseau();
        return local(e);
      }));
  if (silence) return reponse;
  return reponse.pipe(map(e => e instanceof HttpResponse && e.status === 200 && req.responseType === 'json'
    ? e.clone({body: completer(req.urlWithParams, e.body, hl.saisies(), utilisateurDuJeton())}) : e));
}

function signaler(hl: HorsLigneService, e: HttpEvent<unknown>): void {
  if (!(e instanceof HttpResponse)) return;
  const copie = e.headers.get(COPIE_DU);
  if (copie) hl.signalerCopie(copie, e.headers.get(COPIE_CAUSE) !== 'lent');
  else hl.signalerSucces();
}

/** Vingt secondes, et davantage pour un message vocal : une connexion lente doit avoir le temps de l'envoyer. */
function patience(corps: unknown): number {
  const audio = (corps as {audio?: string} | null)?.audio;
  return 20_000 + (typeof audio === 'string' ? Math.min(60_000, audio.length / 10) : 0);
}

function refus(req: HttpRequest<unknown>, detail: string, status = 503): HttpErrorResponse {
  return new HttpErrorResponse({status, statusText: 'Hors connexion', url: req.url, error: {detail}});
}

/** Nom du malade à montrer dans les saisies en attente : donné par l'écran, sinon lu dans son dossier déjà reçu. */
async function contexteDe(req: HttpRequest<unknown>): Promise<ContexteSaisie> {
  const contexte = req.context.get(CONTEXTE_SAISIE), c = chemin(req.url);
  if (contexte.nom || contexte.patient) return contexte;
  const dossier = /^\/api\/(maternite\/grossesses|reeducation\/programmes)\/\d+(?=\/)/.exec(c)?.[0], seance = /^\/api\/reeducation\/(seances|objectifs)\/(\d+)\//.exec(c);
  type Dossier = {patiente?: string; patient?: {nom?: string}; seances?: {id: number}[]; objectifsSuivis?: {id: number}[]};
  const d = dossier ? (await copiesGardees(new RegExp(`^${dossier}$`)))[0] as Dossier | undefined
    : seance ? (await copiesGardees(/^\/api\/reeducation\/programmes\/\d+$/) as Dossier[]).find(p => (seance[1] === 'seances' ? p.seances : p.objectifsSuivis)?.some(x => x.id === Number(seance[2]))) : undefined;
  const nom = d?.patiente ?? d?.patient?.nom;
  return nom ? {...contexte, nom} : contexte;
}

/** Réponses déjà reçues par ce compte (service worker), de la plus récente à la plus ancienne. */
async function copiesGardees(motif: RegExp): Promise<unknown[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open(`keneyaso-donnees-${utilisateurDuJeton()}`);
    const cles = (await cache.keys()).filter(r => motif.test(new URL(r.url).pathname));
    const copies = await Promise.all(cles.map(async r => { const c = await cache.match(r); return c ? {le: c.headers.get(COPIE_DU) ?? '', corps: await c.json()} : null; }));
    return copies.filter(c => !!c).sort((a, b) => b!.le.localeCompare(a!.le)).map(c => c!.corps);
  } catch { return []; }
}

/** Vrai quand la réponse reçue signifie « gardée hors connexion, sera envoyée au retour du réseau ». */
export function estGardee(corps: unknown): boolean { return corps === null || (corps as {gardee?: boolean} | undefined)?.gardee === true; }
export const GARDEE = 'Gardé sur ce poste, avec l’heure de la saisie : l’envoi se fera tout seul au retour du réseau.';
