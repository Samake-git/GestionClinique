import { isPlatformBrowser } from '@angular/common';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PatientAccueil } from '../interfaces/ticket.model';
import { jetonWeb } from '../service/session-web';
import { utilisateurDuJeton } from './hors-ligne.service';

const BASE = 'keneyaso-repertoire';
const MAGASIN = 'patients';
const RAFRAICHIR_MS = 30 * 60 * 1000;

interface Repertoire { compte: string; recuLe: number; patients: PatientAccueil[]; }

/**
 * Répertoire des patients gardé sur le poste de l'accueil (identité et téléphone seulement, aucune donnée médicale) :
 * pendant une coupure, la recherche d'un patient continue de marcher pour lui créer son ticket.
 * Il est renouvelé toutes les 30 minutes en ligne et effacé à la déconnexion.
 */
@Injectable({providedIn: 'root'})
export class RepertoirePatientsService {
  private readonly navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  /** Client sans intercepteur : ce téléchargement ne doit ni passer par la file hors ligne ni la déclencher. */
  private readonly http = new HttpClient(inject(HttpBackend));
  readonly recuLe = signal<Date | null>(null);
  private memoire: Repertoire | null = null;
  private enCours = false;

  /** Télécharge le répertoire s'il est absent ou vieux de plus de 30 minutes (sans effet hors ligne). */
  async actualiser(forcer = false): Promise<void> {
    const jeton = jetonWeb(), compte = utilisateurDuJeton();
    if (!this.navigateur || !jeton || !compte || this.enCours) return;
    const actuel = await this.lire(compte);
    if (!forcer && actuel && Date.now() - actuel.recuLe < RAFRAICHIR_MS) return;
    this.enCours = true;
    try {
      const patients = await firstValueFrom(this.http.get<PatientAccueil[]>('/api/receptionniste/ticket/patients/repertoire',
        {headers: {Authorization: `Bearer ${jeton}`}}));
      const r: Repertoire = {compte, recuLe: Date.now(), patients};
      await this.ecrire(r);
      this.memoire = r;
      this.recuLe.set(new Date(r.recuLe));
    } catch { /* Coupure ou droit absent : on garde la version précédente. */ } finally {
      this.enCours = false;
    }
  }

  /** Recherche locale, comme celle du serveur : nom et prénom dans les deux sens, téléphone, numéro de dossier. */
  async chercher(terme: string, max = 12): Promise<PatientAccueil[]> {
    const compte = utilisateurDuJeton();
    const r = compte ? await this.lire(compte) : null;
    const t = normaliser(terme);
    if (!r || t.length < 2) return [];
    const chiffres = /[a-z]/i.test(t) ? '' : terme.replace(/\D/g, '');
    return r.patients.filter(p => {
      const nom = normaliser(`${p.nom ?? ''} ${p.prenom ?? ''}`), inverse = normaliser(`${p.prenom ?? ''} ${p.nom ?? ''}`);
      return nom.includes(t) || inverse.includes(t) || normaliser(p.numeroDossier ?? '').includes(t)
        || (chiffres.length >= 4 && (p.phone ?? '').replace(/\D/g, '').includes(chiffres));
    }).sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr')).slice(0, max);
  }

  /** Déconnexion : le poste peut être partagé, le répertoire est effacé. */
  async effacer(): Promise<void> {
    this.memoire = null;
    this.recuLe.set(null);
    const db = await this.ouvrir();
    if (db) await requete(db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).clear());
  }

  private async lire(compte: string): Promise<Repertoire | null> {
    if (this.memoire?.compte === compte) return this.memoire;
    const db = await this.ouvrir();
    if (!db) return null;
    const r = await requete<Repertoire | undefined>(db.transaction(MAGASIN, 'readonly').objectStore(MAGASIN).get(compte));
    this.memoire = r ?? null;
    if (r) this.recuLe.set(new Date(r.recuLe));
    return this.memoire;
  }

  private async ecrire(r: Repertoire): Promise<void> {
    const db = await this.ouvrir();
    if (!db) return;
    const magasin = db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN);
    await requete(magasin.clear());
    await requete(magasin.put(r));
  }

  private base?: Promise<IDBDatabase | null>;
  private ouvrir(): Promise<IDBDatabase | null> {
    if (!this.navigateur || typeof indexedDB === 'undefined') return Promise.resolve(null);
    this.base ??= new Promise(resolve => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, {keyPath: 'compte'});
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    });
    return this.base;
  }
}

function normaliser(v: string): string {
  return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function requete<T = unknown>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
