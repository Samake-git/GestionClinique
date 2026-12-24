import { isPlatformBrowser } from '@angular/common';
import { HttpBackend, HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom, Subject, timeout } from 'rxjs';
import { jetonWeb } from '../service/session-web';
import { ContexteSaisie, estPaiement, libelleDe, lireChemin, nouveauNumero, numerosCites, regleDe, SaisieEnAttente, traduire } from './regles-hors-ligne';

export type { SaisieEnAttente } from './regles-hors-ligne';

const BASE = 'keneyaso-hors-ligne';
const MAGASIN = 'saisies';
/** Numéros provisoires remplacés par ceux du serveur, gardés un mois : un lien ouvert pendant la coupure marche encore après. */
const NUMEROS = 'numeros';
const GARDER_NUMEROS_MS = 30 * 24 * 3600_000;
/** Coupure vue il y a peu dans cet onglet : après une actualisation (F5), on ne recommence pas à attendre un réseau qui ne passe pas. */
const COUPURE = 'keneyaso.coupure', COUPURE_RECENTE_MS = 2 * 60_000;
/** Après trois erreurs du serveur, la saisie est montrée à l'utilisateur au lieu d'être renvoyée sans fin. */
const ESSAIS_MAX = 3;

/**
 * Travail pendant les coupures d'Internet ou d'électricité du routeur :
 *  - l'état de la connexion est suivi en continu (événements du navigateur et échecs réseau réels) ;
 *  - les saisies autorisées (voir regles-hors-ligne.ts) sont gardées dans le navigateur (IndexedDB), avec leur heure réelle ;
 *  - une saisie peut s'appuyer sur une autre pas encore partie (ticket → consultation → ordonnance) grâce à un numéro provisoire ;
 *  - au retour du réseau, elles partent une à une, avec une clé unique : un double envoi ne crée jamais de doublon ;
 *  - une saisie refusée par le serveur (ex. dose déjà enregistrée par un collègue) reste visible, avec son contenu, sans bloquer les autres.
 */
@Injectable({providedIn: 'root'})
export class HorsLigneService {
  private readonly navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  /** Client sans intercepteur : l'envoi des saisies gardées ne doit pas repasser par la file. */
  private readonly http = new HttpClient(inject(HttpBackend));
  readonly enLigne = signal(true);
  /** Prévient les demandes encore en attente au moment où la coupure est constatée. */
  readonly coupure = new Subject<void>();
  /** Connexion trop lente : l'écran montre la dernière copie, reçue à cette heure. */
  readonly copieDu = signal<Date | null>(null);
  readonly saisies = signal<SaisieEnAttente[]>([]);
  readonly synchronisation = signal(false);
  readonly derniereSynchro = signal<Date | null>(null);
  readonly enAttente = computed(() => this.saisies().filter(s => s.etat !== 'REFUSEE').length);
  readonly refusees = computed(() => this.saisies().filter(s => s.etat === 'REFUSEE').length);
  /** Paiements reçus pendant la coupure et pas encore envoyés : la caisse ne se clôture pas sans eux. */
  readonly paiementsEnAttente = computed(() => this.saisies().filter(s => estPaiement(s)).length);
  private readonly table = new Map<number, number>();
  private base?: Promise<IDBDatabase | null>;
  private sonde?: ReturnType<typeof setInterval>;
  private doute = false;
  private readonly canal?: BroadcastChannel;
  /** Saisies et numéros relus depuis le navigateur : à attendre avant de traduire un numéro provisoire. */
  readonly pret: Promise<void>;

  constructor() {
    if (!this.navigateur) { this.pret = Promise.resolve(); return; }
    this.enLigne.set(navigator.onLine);
    if (coupureRecente()) { this.passerHorsLigne(); void this.verifier(); }
    window.addEventListener('online', () => this.verifier());
    window.addEventListener('offline', () => this.passerHorsLigne());
    // Deux onglets ouverts sur le même poste voient les mêmes saisies en attente.
    if (typeof BroadcastChannel !== 'undefined') {
      this.canal = new BroadcastChannel(BASE);
      this.canal.onmessage = () => void this.chargerNumeros().then(() => this.recharger(false));
    }
    this.pret = this.chargerNumeros().then(() => this.recharger(false));
    // Au démarrage, les saisies d'une session précédente partent dès que l'utilisateur est connecté ; ensuite on retente chaque minute.
    setTimeout(() => this.synchroniser(), 4000);
    setInterval(() => { if (this.enLigne() && this.enAttente()) void this.synchroniser(); }, 60_000);
  }

  // ------------------------------------------------------------ État de la connexion

  /** Un échec réseau réel (et non une erreur du serveur) fait passer en mode hors connexion. */
  signalerEchecReseau(): void { this.passerHorsLigne(); }
  signalerSucces(): void {
    this.copieDu.set(null);
    if (!this.enLigne()) { noterCoupure(false); this.enLigne.set(true); this.arreterSonde(); void this.synchroniser(); }
  }
  /** Le navigateur a donné sa copie, faute de réponse du serveur. */
  signalerCopie(du: string | null, coupure: boolean): void {
    if (coupure) this.passerHorsLigne();
    else { this.copieDu.set(du ? new Date(du) : new Date()); void this.douter(); }
  }
  /** Réponse trop lente : réseau faible, ou téléphone « connecté » sans que rien ne passe ? Une petite question au serveur le dit. */
  async douter(): Promise<void> {
    if (this.doute || !this.enLigne()) return;
    this.doute = true;
    try {
      for (let essai = 1; ; essai++) {
        try { await fetch('/api/auth/ping', {method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(8_000)}); return; }
        catch { if (essai === 5 || !(await quelqueChoseArrive())) { this.passerHorsLigne(); return; } }
      }
    } finally { this.doute = false; }
  }

  /** Un envoi attend sa réponse : les fichiers gardés d'avance lui laissent le réseau. */
  private envois = 0;
  envoiEnCours(debut: boolean): void {
    this.envois += debut ? 1 : -1;
    if (this.navigateur) navigator.serviceWorker?.controller?.postMessage({type: 'envoi', fini: this.envois === 0});
  }

  // ------------------------------------------------------------ Saisies gardées

  /** Garde une saisie et renvoie la réponse provisoire à donner à l'écran (nulle quand l'écran n'en a pas besoin). */
  async garder(url: string, corps: unknown, cle: string, saisiLe: string, contexte: ContexteSaisie = {}): Promise<object | null> {
    const regle = regleDe('POST', url);
    if (!regle) throw new Error('Saisie non autorisée hors connexion : ' + url);
    const deja = this.saisies().find(s => s.cle === cle);
    if (deja) return (deja.reponse as object) ?? null;
    const ids = regle.cree ? Object.fromEntries(regle.cree.map(place => [place, nouveauNumero()])) : undefined;
    const reponse = regle.reponse ? {...regle.reponse(corps, ids ?? {}, saisiLe, contexte, url), gardee: true} : null;
    const patient = contexte.patient;
    await this.ecrire({
      cle, utilisateur: utilisateurDuJeton() ?? '?', url, corps, libelle: libelleDe(regle, corps), saisiLe, etat: 'EN_ATTENTE', tentatives: 0, ids, contexte,
      reponse: reponse ?? undefined, resume: contexte.nom ?? (patient ? `${patient.prenom ?? ''} ${patient.nom ?? ''}`.trim() : undefined),
    });
    // Sans cette demande, un navigateur à court de place pourrait effacer ce qui n'est pas encore parti.
    void navigator.storage?.persist?.().catch(() => false);
    await this.recharger();
    return reponse;
  }

  /** Numéros provisoires de cette adresse ou de ce contenu que le serveur ne connaît pas encore. */
  inconnus(...valeurs: unknown[]): number[] { return numerosCites(...valeurs).filter(n => !this.table.has(n)); }
  traduire<T>(valeur: T): T { return traduire(valeur, this.table); }

  /** Saisies qui s'appuient sur celle-ci et ne pourront pas partir sans elle. */
  suites(s: SaisieEnAttente): SaisieEnAttente[] {
    const ids = new Set(Object.values(s.ids ?? {}));
    if (!ids.size) return [];
    const directes = this.saisies().filter(x => x.cle !== s.cle && numerosCites(x.url, x.corps).some(n => ids.has(n)));
    return [...new Map(directes.flatMap(x => [x, ...this.suites(x)]).map(x => [x.cle, x])).values()];
  }

  /** Saisie dont celle-ci attend l'envoi. */
  attend(s: SaisieEnAttente): SaisieEnAttente | null {
    const manquants = new Set(this.inconnus(s.url, s.corps));
    return manquants.size ? this.saisies().find(x => Object.values(x.ids ?? {}).some(n => manquants.has(n))) ?? null : null;
  }

  /** Abandon voulu par l'utilisateur : la saisie et celles qui en dépendent. */
  async supprimer(cle: string): Promise<void> {
    const s = this.saisies().find(x => x.cle === cle);
    for (const x of s ? [...this.suites(s), s] : []) await this.effacer(x.cle);
    await this.recharger();
  }

  async reessayer(cle: string): Promise<void> {
    const s = this.saisies().find(x => x.cle === cle);
    if (!s) return;
    await this.ecrire({...s, etat: 'EN_ATTENTE', erreur: undefined, tentatives: 0});
    await this.recharger();
    void this.synchroniser();
  }

  /** Envoie les saisies gardées, dans l'ordre où elles ont été faites ; un seul onglet à la fois. */
  async synchroniser(): Promise<void> {
    if (!this.navigateur || this.synchronisation() || !jetonWeb() || !utilisateurDuJeton()) return;
    await this.pret;
    if (!this.saisies().some(s => s.etat === 'EN_ATTENTE')) return;
    if (this.synchronisation()) return;
    this.synchronisation.set(true);
    let parties = 0;
    try {
      const verrou = typeof navigator.locks === 'undefined' ? null : navigator.locks;
      parties = verrou ? await verrou.request('keneyaso-envoi', {ifAvailable: true}, v => v ? this.envoyerTout() : 0) as number : await this.envoyerTout();
    } finally {
      this.synchronisation.set(false);
      await this.recharger();
      if (parties) this.derniereSynchro.set(new Date());
    }
  }

  private async envoyerTout(): Promise<number> {
    // Un autre onglet a pu en envoyer entre-temps.
    await this.chargerNumeros();
    await this.recharger(false);
    const moi = utilisateurDuJeton();
    let parties = 0;
    for (const prevue of [...this.saisies()].filter(s => s.etat === 'EN_ATTENTE' && s.utilisateur === moi)) {
      const jeton = jetonWeb();
      if (!jeton || utilisateurDuJeton() !== moi) break;
      const manquants = this.inconnus(prevue.url, prevue.corps);
      if (manquants.length) {
        // Elle attend une autre saisie ; si celle-ci n'existe plus, on le dit au lieu d'attendre toujours.
        if (!this.saisies().some(x => Object.values(x.ids ?? {}).some(n => manquants.includes(n))))
          await this.ecrire({...prevue, etat: 'REFUSEE', erreur: 'La saisie dont elle dépend n’existe plus sur ce poste : refaites-la depuis la fiche du patient.'});
        continue;
      }
      const s: SaisieEnAttente = {...prevue, url: this.traduire(prevue.url), corps: this.traduire(prevue.corps)};
      try {
        const reponse = await firstValueFrom(this.http.post(s.url, s.corps, {headers: new HttpHeaders({
          Authorization: `Bearer ${jeton}`, 'Idempotency-Key': s.cle, 'X-Saisi-Le': s.saisiLe})}).pipe(timeout(180_000)));
        await this.retenirNumeros(s, reponse);
        await this.effacer(s.cle);
        this.saisies.update(liste => liste.filter(x => x.cle !== s.cle));
        parties++;
      } catch (e) {
        const err = e as HttpErrorResponse;
        const statut = typeof err?.status === 'number' ? err.status : 0;
        if (statut === 0) { if (e instanceof HttpErrorResponse) this.passerHorsLigne(); break; }
        // Session expirée, serveur arrêté ou surchargé : rien n'est perdu, on réessaiera.
        if (statut === 401 || statut === 429 || statut === 502 || statut === 503 || statut === 504) break;
        const tentatives = prevue.tentatives + 1;
        if (statut >= 500 && tentatives < ESSAIS_MAX) { await this.ecrire({...prevue, tentatives}); continue; }
        await this.ecrire({...prevue, etat: 'REFUSEE', tentatives, erreur: err.error?.detail
          ?? (statut >= 500 ? 'Le serveur n’arrive pas à l’enregistrer. Réessayez plus tard.' : `Refusée par le serveur (${statut}).`)});
      }
    }
    return parties;
  }

  private passerHorsLigne(): void {
    const avant = this.enLigne();
    this.enLigne.set(false);
    noterCoupure(true);
    if (avant) this.coupure.next();
    // On sonde le serveur toutes les 15 secondes : « online » du navigateur ne dit pas si Internet passe vraiment.
    if (!this.sonde) this.sonde = setInterval(() => this.verifier(), 15000);
  }

  private async verifier(): Promise<void> {
    try {
      const r = await fetch('/api/auth/ping', {method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(12_000)});
      if (r.status < 500) this.signalerSucces();
    } catch {
      this.passerHorsLigne();
    }
  }

  private arreterSonde(): void { if (this.sonde) { clearInterval(this.sonde); this.sonde = undefined; } }

  // ------------------------------------------------------------ Numéros provisoires

  private async retenirNumeros(s: SaisieEnAttente, reponse: unknown): Promise<void> {
    const db = await this.ouvrir();
    for (const [place, provisoire] of Object.entries(s.ids ?? {})) {
      const reel = lireChemin(reponse, place);
      if (typeof reel !== 'number') continue;
      this.table.set(provisoire, reel);
      if (db) await requete(db.transaction(NUMEROS, 'readwrite').objectStore(NUMEROS).put({provisoire, reel, le: Date.now()}));
    }
  }

  private async chargerNumeros(): Promise<void> {
    const db = await this.ouvrir();
    if (!db) return;
    const tous = await requete<{provisoire: number; reel: number; le: number}[]>(db.transaction(NUMEROS, 'readonly').objectStore(NUMEROS).getAll());
    for (const n of tous) {
      if (Date.now() - n.le > GARDER_NUMEROS_MS) await requete(db.transaction(NUMEROS, 'readwrite').objectStore(NUMEROS).delete(n.provisoire));
      else this.table.set(n.provisoire, n.reel);
    }
  }

  // ------------------------------------------------------------ IndexedDB

  private ouvrir(): Promise<IDBDatabase | null> {
    if (!this.navigateur || typeof indexedDB === 'undefined') return Promise.resolve(null);
    this.base ??= new Promise(resolve => {
      const r = indexedDB.open(BASE, 2);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(MAGASIN)) r.result.createObjectStore(MAGASIN, {keyPath: 'cle'});
        if (!r.result.objectStoreNames.contains(NUMEROS)) r.result.createObjectStore(NUMEROS, {keyPath: 'provisoire'});
      };
      r.onsuccess = () => {
        // Un onglet plus récent change la base : on la libère pour ne pas le bloquer.
        r.result.onversionchange = () => { r.result.close(); this.base = undefined; };
        resolve(r.result);
      };
      r.onerror = () => resolve(null);
    });
    return this.base;
  }

  private async ecrire(s: SaisieEnAttente): Promise<void> {
    const db = await this.ouvrir();
    if (!db) throw new Error('Stockage du navigateur indisponible');
    await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).put(s));
  }

  private async effacer(cle: string): Promise<void> {
    const db = await this.ouvrir();
    if (db) await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).delete(cle));
  }

  private async recharger(prevenir = true): Promise<void> {
    const db = await this.ouvrir();
    if (!db) return;
    const toutes = await requete<SaisieEnAttente[]>(db.transaction(MAGASIN, 'readonly').objectStore(MAGASIN).getAll());
    this.saisies.set(toutes.sort((a, b) => a.saisiLe.localeCompare(b.saisiLe)));
    if (prevenir) this.canal?.postMessage('change');
  }
}

/** Réseau lent mais vivant : la page finit de s'ouvrir, ou un fichier est en train d'arriver. La question restée sans réponse attend son tour. */
async function quelqueChoseArrive(): Promise<boolean> {
  const gardien = navigator.serviceWorker?.controller;
  // Première ouverture sur ce poste : le service worker (public/sw.js) ne voit pas encore passer les fichiers.
  if (!gardien) return document.readyState !== 'complete' || (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
    .some(r => r.transferSize > 0 && r.responseEnd > performance.now() - 4_000);
  return new Promise(ok => {
    const c = new MessageChannel();
    c.port1.onmessage = e => ok(Number(e.data) < 4_000);
    setTimeout(() => ok(false), 1_000);
    gardien.postMessage({type: 'vivant'}, [c.port2]);
  });
}

function noterCoupure(oui: boolean): void {
  try { if (oui) sessionStorage.setItem(COUPURE, String(Date.now())); else sessionStorage.removeItem(COUPURE); } catch { /* Stockage désactivé. */ }
}
function coupureRecente(): boolean {
  try { return Date.now() - Number(sessionStorage.getItem(COUPURE) ?? 0) < COUPURE_RECENTE_MS; } catch { return false; }
}

function requete<T = unknown>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}

/** Identifiant du compte connecté, lu dans le jeton : une saisie n'est envoyée que par la personne qui l'a faite. */
export function utilisateurDuJeton(): string | null {
  const j = jetonWeb();
  if (!j) return null;
  try {
    const charge = JSON.parse(atob(j.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return String(charge.sub ?? charge.id ?? '');
  } catch {
    return null;
  }
}

export function nouvelleCle(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
