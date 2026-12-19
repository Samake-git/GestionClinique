import { isPlatformBrowser } from '@angular/common';
import { HttpBackend, HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { jetonWeb } from '../service/session-web';

/** Une saisie faite pendant une coupure, gardée dans le navigateur jusqu'à son envoi. */
export interface SaisieEnAttente {
  cle: string;
  utilisateur: string;
  url: string;
  corps: unknown;
  libelle: string;
  saisiLe: string;
  etat: 'EN_ATTENTE' | 'ENVOI' | 'REFUSEE';
  tentatives: number;
  erreur?: string;
}

/**
 * Saisies qu'on peut faire pendant une coupure : elles ne touchent pas à l'argent et portent leur propre date ou heure.
 * Les encaissements, eux, exigent la connexion (numéro de reçu, état de la caisse).
 */
const SAISIES_HORS_LIGNE: {motif: RegExp; libelle: string}[] = [
  {motif: /^\/api\/vaccination\/patients\/\d+\/doses$/, libelle: 'Dose de vaccin'},
  {motif: /^\/api\/vaccination\/patients\/\d+\/relances$/, libelle: 'Relance vaccination'},
  {motif: /^\/api\/soins\/lignes\/\d+\/administrations$/, libelle: 'Prise de traitement'},
  {motif: /^\/api\/soins\/sejours\/\d+\/constantes$/, libelle: 'Constantes'},
  {motif: /^\/api\/soins\/sejours\/\d+\/transmissions$/, libelle: 'Transmission infirmière'},
];

const BASE = 'keneyaso-hors-ligne';
const MAGASIN = 'saisies';

/**
 * Travail pendant les coupures d'Internet ou d'électricité du routeur :
 *  - l'état de la connexion est suivi en continu (événements du navigateur et échecs réseau réels) ;
 *  - les saisies autorisées faites hors connexion sont gardées dans le navigateur (IndexedDB), avec leur heure réelle ;
 *  - au retour du réseau, elles partent une à une, avec une clé unique : un double envoi ne crée jamais de doublon ;
 *  - une saisie refusée par le serveur (ex. dose déjà enregistrée par un collègue) reste visible pour être corrigée.
 */
@Injectable({providedIn: 'root'})
export class HorsLigneService {
  private readonly navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  /** Client sans intercepteur : l'envoi des saisies gardées ne doit pas repasser par la file. */
  private readonly http = new HttpClient(inject(HttpBackend));
  readonly enLigne = signal(true);
  readonly saisies = signal<SaisieEnAttente[]>([]);
  readonly synchronisation = signal(false);
  readonly derniereSynchro = signal<Date | null>(null);
  readonly enAttente = computed(() => this.saisies().filter(s => s.etat !== 'REFUSEE').length);
  readonly refusees = computed(() => this.saisies().filter(s => s.etat === 'REFUSEE').length);
  private base?: Promise<IDBDatabase | null>;
  private sonde?: ReturnType<typeof setInterval>;

  constructor() {
    if (!this.navigateur) return;
    this.enLigne.set(navigator.onLine);
    window.addEventListener('online', () => this.verifier());
    window.addEventListener('offline', () => this.passerHorsLigne());
    void this.recharger();
    // Au démarrage, les saisies d'une session précédente partent dès que l'utilisateur est connecté.
    setTimeout(() => this.synchroniser(), 4000);
  }

  /** Cette requête peut-elle être gardée pour plus tard ? */
  gardable(methode: string, url: string): string | null {
    if (methode !== 'POST') return null;
    const chemin = url.split('?')[0].replace(/^https?:\/\/[^/]+/, '');
    return SAISIES_HORS_LIGNE.find(s => s.motif.test(chemin))?.libelle ?? null;
  }

  /** Un échec réseau réel (et non une erreur du serveur) fait passer en mode hors connexion. */
  signalerEchecReseau(): void { this.passerHorsLigne(); }
  signalerSucces(): void { if (!this.enLigne()) { this.enLigne.set(true); this.arreterSonde(); void this.synchroniser(); } }

  async garder(url: string, corps: unknown, libelle: string, cle: string, saisiLe: string): Promise<void> {
    const s: SaisieEnAttente = {cle, utilisateur: utilisateurDuJeton() ?? '?', url, corps, libelle, saisiLe, etat: 'EN_ATTENTE', tentatives: 0};
    await this.ecrire(s);
    await this.recharger();
  }

  async supprimer(cle: string): Promise<void> {
    const db = await this.ouvrir();
    if (db) await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).delete(cle));
    await this.recharger();
  }

  async reessayer(cle: string): Promise<void> {
    const s = this.saisies().find(x => x.cle === cle);
    if (!s) return;
    await this.ecrire({...s, etat: 'EN_ATTENTE', erreur: undefined});
    await this.recharger();
    void this.synchroniser();
  }

  /** Envoie les saisies gardées, dans l'ordre où elles ont été faites. */
  async synchroniser(): Promise<void> {
    if (!this.navigateur || this.synchronisation()) return;
    const jeton = jetonWeb();
    const moi = utilisateurDuJeton();
    if (!jeton || !moi) return;
    const liste = this.saisies().filter(s => s.etat === 'EN_ATTENTE' && s.utilisateur === moi).sort((a, b) => a.saisiLe.localeCompare(b.saisiLe));
    if (!liste.length) return;
    this.synchronisation.set(true);
    try {
      for (const s of liste) {
        try {
          await firstValueFrom(this.http.post(s.url, s.corps, {headers: new HttpHeaders({
            Authorization: `Bearer ${jeton}`, 'Idempotency-Key': s.cle, 'X-Saisi-Le': s.saisiLe})}));
          await this.supprimerSansRecharger(s.cle);
        } catch (e) {
          const err = e as HttpErrorResponse;
          if (err.status === 0 || err.status >= 500 || err.status === 401) {
            // Toujours pas de réseau (ou session expirée) : on réessaiera plus tard, sans rien perdre.
            if (err.status === 0) this.passerHorsLigne();
            await this.ecrire({...s, tentatives: s.tentatives + 1});
            break;
          }
          await this.ecrire({...s, etat: 'REFUSEE', tentatives: s.tentatives + 1, erreur: err.error?.detail ?? `Refusée par le serveur (${err.status}).`});
        }
      }
    } finally {
      this.synchronisation.set(false);
      this.derniereSynchro.set(new Date());
      await this.recharger();
    }
  }

  private passerHorsLigne(): void {
    this.enLigne.set(false);
    // On sonde le serveur toutes les 15 secondes : « online » du navigateur ne dit pas si Internet passe vraiment.
    if (!this.sonde) this.sonde = setInterval(() => this.verifier(), 15000);
  }

  private async verifier(): Promise<void> {
    try {
      const r = await fetch('/api/auth/ping', {method: 'GET', cache: 'no-store'});
      if (r.status < 500) this.signalerSucces();
    } catch {
      this.passerHorsLigne();
    }
  }

  private arreterSonde(): void { if (this.sonde) { clearInterval(this.sonde); this.sonde = undefined; } }

  // ------------------------------------------------------------ IndexedDB

  private ouvrir(): Promise<IDBDatabase | null> {
    if (!this.navigateur || typeof indexedDB === 'undefined') return Promise.resolve(null);
    this.base ??= new Promise(resolve => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, {keyPath: 'cle'});
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    });
    return this.base;
  }

  private async ecrire(s: SaisieEnAttente): Promise<void> {
    const db = await this.ouvrir();
    if (db) await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).put(s));
  }

  private async supprimerSansRecharger(cle: string): Promise<void> {
    const db = await this.ouvrir();
    if (db) await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).delete(cle));
  }

  private async recharger(): Promise<void> {
    const db = await this.ouvrir();
    if (!db) return;
    const toutes = await requete<SaisieEnAttente[]>(db.transaction(MAGASIN, 'readonly').objectStore(MAGASIN).getAll());
    this.saisies.set(toutes.sort((a, b) => a.saisiLe.localeCompare(b.saisiLe)));
  }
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
