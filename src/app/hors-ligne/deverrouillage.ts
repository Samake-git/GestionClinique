/**
 * Ouverture de session pendant une coupure (courant ou Internet) : après chaque connexion réussie, ce poste garde une copie
 * chiffrée de la session (jeton et droits), protégée par le mot de passe du compte (PBKDF2 → AES-GCM, rien n'est lisible
 * sans lui). Si le serveur est injoignable, la même personne peut rouvrir sa session sur ce poste avec son mot de passe,
 * pendant 72 heures au plus, pour continuer les saisies autorisées hors connexion. Au retour du réseau, une vraie connexion
 * est redemandée si le jeton a expiré, et les saisies gardées partent alors.
 */
const CLE = 'keneyaso.deverrouillage';
const DUREE_MS = 72 * 3600 * 1000;
const ITERATIONS = 210_000;
const COMPTES_MAX = 6;

interface Copie { compte: string; sujet: string; sel: string; iv: string; chiffre: string; expireLe: number; }
export interface SessionCopiee<P> { jeton: string; profil: P; }

function lire(): Copie[] {
  try {
    const liste = JSON.parse(localStorage.getItem(CLE) ?? '[]') as Copie[];
    return Array.isArray(liste) ? liste.filter(c => c && c.expireLe > Date.now()) : [];
  } catch { return []; }
}

function ecrire(liste: Copie[]): void {
  try { localStorage.setItem(CLE, JSON.stringify(liste)); } catch { /* Stockage plein ou désactivé : pas de copie. */ }
}

function normaliser(compte: string): string { return compte.trim().toLowerCase(); }
const b64 = (o: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(o instanceof Uint8Array ? o : new Uint8Array(o))));
const octets = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function cle(motDePasse: string, sel: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt: sel as BufferSource, iterations: ITERATIONS, hash: 'SHA-256'}, base,
    {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}

function disponible(): boolean {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined' && !!globalThis.crypto?.subtle;
}

/** Après une connexion réussie : garde la session chiffrée par le mot de passe (remplace la copie précédente du compte). */
export async function memoriserPourCoupure<P>(compte: string, sujet: string, motDePasse: string, session: SessionCopiee<P>): Promise<void> {
  if (!disponible() || !compte.trim() || !motDePasse) return;
  try {
    const sel = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const chiffre = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await cle(motDePasse, sel),
      new TextEncoder().encode(JSON.stringify(session)));
    const id = normaliser(compte);
    const liste = lire().filter(c => c.compte !== id);
    liste.unshift({compte: id, sujet, sel: b64(sel), iv: b64(iv), chiffre: b64(chiffre), expireLe: Date.now() + DUREE_MS});
    ecrire(liste.slice(0, COMPTES_MAX));
  } catch { /* Navigateur sans chiffrement : pas d'ouverture hors connexion possible. */ }
}

/** Pendant une coupure : rouvre la session si ce compte s'est connecté ici récemment et si le mot de passe est le bon. */
export async function ouvrirHorsConnexion<P>(compte: string, motDePasse: string): Promise<SessionCopiee<P> | 'INCONNU' | 'REFUSE'> {
  if (!disponible()) return 'INCONNU';
  const copie = lire().find(c => c.compte === normaliser(compte));
  if (!copie) return 'INCONNU';
  try {
    const clair = await crypto.subtle.decrypt({name: 'AES-GCM', iv: octets(copie.iv)}, await cle(motDePasse, octets(copie.sel)), octets(copie.chiffre));
    return JSON.parse(new TextDecoder().decode(clair)) as SessionCopiee<P>;
  } catch {
    return 'REFUSE';
  }
}

/** Mot de passe changé : la copie faite avec l'ancien mot de passe est supprimée (elle sera refaite à la prochaine connexion). */
export function oublierPourCoupure(sujet: string | null): void {
  if (!disponible() || !sujet) return;
  ecrire(lire().filter(c => c.sujet !== sujet));
}
