import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, NgZone, PLATFORM_ID, signal } from '@angular/core';
import { jetonWeb } from '../service/session-web';
import { utilisateurDuJeton } from './hors-ligne.service';

const BASE = 'keneyaso-brouillons', MAGASIN = 'textes';
/** Un texte plus court se retape en quelques secondes : le proposer gênerait plus qu'il n'aide. */
const LONGUEUR_MIN = 20;
const DUREE_MS = 72 * 3600_000, NOMBRE_MAX = 20;
/** Pendant la frappe, le texte est écrit sur le disque au plus toutes les deux secondes. */
const RYTHME_MS = 2_000;

export interface Brouillon {
  /** Lieu de la saisie et séance : un nouveau texte tapé au même endroit n'efface pas celui qui a été interrompu. */
  cle: string;
  lieu: string;
  /** Ouverture de l'application et session où il a été tapé : une autre veut dire que le travail a été interrompu. */
  seance: string;
  utilisateur: string;
  adresse: string;
  /** Titre du formulaire et nom du champ, pour que la personne reconnaisse son texte. */
  titre: string;
  champ: string;
  texte: string;
  le: number;
}

const OUVERTURE = Math.random().toString(36).slice(2);
const seance = () => `${OUVERTURE}:${(jetonWeb() ?? '').slice(-12)}`;

/**
 * Textes longs gardés pendant la frappe : une coupure de courant, un onglet fermé par erreur ou une session expirée n'effacent plus une
 * observation médicale. Les écrans n'ont rien à faire : le service écoute toutes les zones de texte de l'application. Un texte n'est
 * jamais remis tout seul (il pourrait aller dans le dossier d'un autre malade) : l'écran montre ce qui avait été tapé, et la personne
 * choisit. Il est effacé dès que le serveur, ou la file hors connexion, l'a reçu.
 */
@Injectable({providedIn: 'root'})
export class BrouillonsService {
  private readonly zone = inject(NgZone);
  private readonly tous = signal<Brouillon[]>([]);
  private readonly sessionVue = signal('');
  /** Textes de cette personne restés sans enregistrement après une interruption, du plus récent au plus ancien. */
  readonly perdus = computed(() => { const s = this.sessionVue(), u = utilisateurDuJeton(); return this.tous().filter(b => b.utilisateur === u && b.seance !== s); });
  private base?: Promise<IDBDatabase | null>;
  private readonly aEcrire = new Map<HTMLTextAreaElement, ReturnType<typeof setTimeout>>();
  private readonly tapees = new WeakSet<HTMLTextAreaElement>();
  private readonly boites = new Map<HTMLElement, {zone: HTMLTextAreaElement; brouillon: Brouillon}>();
  private verification?: ReturnType<typeof setTimeout>;

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID)) || typeof indexedDB === 'undefined') return;
    void this.charger();
    const fin = new AbortController(), observateur = new MutationObserver(() => this.planifier());
    inject(DestroyRef).onDestroy(() => { fin.abort(); observateur.disconnect(); });
    this.zone.runOutsideAngular(() => {
      document.addEventListener('input', e => {
        const z = e.target;
        if (!(z instanceof HTMLTextAreaElement)) return;
        if (e.isTrusted) this.tapees.add(z);
        if (!this.aEcrire.has(z)) this.aEcrire.set(z, setTimeout(() => this.ecrire(z), RYTHME_MS));
      }, {capture: true, signal: fin.signal});
      document.addEventListener('visibilitychange', () => { if (document.hidden) for (const z of [...this.aEcrire.keys()]) this.ecrire(z); }, {signal: fin.signal});
      observateur.observe(document.body, {childList: true, subtree: true});
    });
  }

  /** Page ouverte ou session changée : ce qui compte comme interrompu est réexaminé. */
  reperer(): void { this.sessionVue.set(seance()); this.planifier(); }

  /** Un envoi a réussi : les textes qu'il contient ne sont plus à garder. */
  envoye(corps: unknown): void {
    if (!this.tous().length && !this.aEcrire.size) return;
    const textes = textesDe(corps).map(aplati), contient = (t: string) => { const x = aplati(t); return Boolean(x) && textes.some(c => c.includes(x)); };
    const envoyes = new Set<string>();
    for (const z of [...this.aEcrire.keys()]) if (contient(z.value)) { this.oublierFrappe(z); envoyes.add(cleDe(z)); }
    for (const b of this.tous()) if (envoyes.has(b.cle) || contient(b.texte)) void this.effacer(b.cle);
  }

  async effacer(cle: string): Promise<void> {
    this.tous.update(l => l.filter(b => b.cle !== cle));
    for (const [boite, {brouillon}] of this.boites) if (brouillon.cle === cle) this.retirer(boite);
    (await this.ouvrir())?.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN).delete(cle);
  }

  /** Déconnexion voulue : le poste peut être partagé, rien ne reste. */
  oublier(): void {
    const u = utilisateurDuJeton();
    for (const z of [...this.aEcrire.keys()]) this.oublierFrappe(z);
    for (const b of this.tous()) if (b.utilisateur === u) void this.effacer(b.cle);
  }

  private oublierFrappe(z: HTMLTextAreaElement): void { clearTimeout(this.aEcrire.get(z)); this.aEcrire.delete(z); }

  private ecrire(z: HTMLTextAreaElement): void {
    this.oublierFrappe(z);
    const utilisateur = utilisateurDuJeton();
    if (!utilisateur || !z.isConnected) return;
    const {lieu, titre, champ} = repere(z), cle = cleDe(z);
    if (z.value.trim().length < LONGUEUR_MIN) { if (this.tous().some(b => b.cle === cle)) void this.effacer(cle); return; }
    const b: Brouillon = {cle, lieu, seance: seance(), utilisateur, adresse: location.pathname + location.search, titre, champ, texte: z.value, le: Date.now()};
    this.zone.run(() => this.tous.update(l => [b, ...l.filter(x => x.cle !== cle)]));
    void this.ouvrir().then(db => {
      // « strict » : le texte est vraiment sur le disque, même si le courant part juste après.
      const magasin = db?.transaction(MAGASIN, 'readwrite', {durability: 'strict'}).objectStore(MAGASIN);
      magasin?.put(b);
      for (const x of this.tous().slice(NOMBRE_MAX)) magasin?.delete(x.cle);
    }).catch(() => undefined);
  }

  // ------------------------------------------------------------ Proposer le texte perdu, sous le champ où il avait été tapé

  private planifier(): void {
    if (this.verification || (!this.tous().length && !this.boites.size)) return;
    this.verification = setTimeout(() => { this.verification = undefined; this.proposer(); }, 400);
  }

  private proposer(): void {
    for (const [boite, {zone, brouillon}] of this.boites) if (!zone.isConnected || !boite.isConnected || repere(zone).lieu !== brouillon.lieu) this.retirer(boite);
    const ici = seance(), perdus = this.tous().filter(b => b.seance !== ici);
    if (!perdus.length) return;
    const pris = new Set([...this.boites.values()].map(x => x.zone));
    for (const z of Array.from(document.querySelectorAll('textarea'))) {
      if (pris.has(z) || z.disabled || z.readOnly) continue;
      const lieu = repere(z).lieu, b = perdus.find(x => x.lieu === lieu);
      if (b && aplati(z.value) !== aplati(b.texte)) (z.closest('label') ?? z).insertAdjacentElement('afterend', this.boite(z, b));
    }
  }

  private boite(z: HTMLTextAreaElement, b: Brouillon): HTMLElement {
    const boite = document.createElement('div'), texte = document.createElement('span'), apercu = aplati(b.texte);
    boite.className = 'texte-perdu no-print';
    boite.setAttribute('role', 'status');
    texte.textContent = `Texte non enregistré, tapé ${quand(b.le)} : « ${apercu.length > 110 ? apercu.slice(0, 110) + '…' : apercu} »`;
    const bouton = (libelle: string, action: () => void) => {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'ui-button'; x.textContent = libelle;
      x.addEventListener('click', () => this.zone.run(action));
      return x;
    };
    boite.append(texte, bouton('Reprendre ce texte', () => {
      // Ce que la personne vient de taper n'est pas remplacé : l'ancien texte s'ajoute à la suite.
      z.value = this.tapees.has(z) && z.value.trim() ? `${z.value.trimEnd()}\n${b.texte}` : b.texte;
      z.dispatchEvent(new Event('input', {bubbles: true}));
      this.ecrire(z);
      void this.effacer(b.cle);
      z.focus();
    }), bouton('Effacer', () => void this.effacer(b.cle)));
    this.boites.set(boite, {zone: z, brouillon: b});
    return boite;
  }

  private retirer(boite: HTMLElement): void { this.boites.delete(boite); boite.remove(); }

  // ------------------------------------------------------------ Stockage

  private async charger(): Promise<void> {
    const db = await this.ouvrir();
    if (!db) return;
    const lus = await new Promise<Brouillon[]>(ok => {
      const r = db.transaction(MAGASIN, 'readonly').objectStore(MAGASIN).getAll();
      r.onsuccess = () => ok(r.result as Brouillon[]);
      r.onerror = () => ok([]);
    });
    const limite = Date.now() - DUREE_MS, vieux = lus.filter(b => b.le < limite);
    if (vieux.length) { const magasin = db.transaction(MAGASIN, 'readwrite').objectStore(MAGASIN); vieux.forEach(b => magasin.delete(b.cle)); }
    this.zone.run(() => this.tous.update(l => [...l, ...lus.filter(b => b.le >= limite && !l.some(x => x.cle === b.cle))].sort((a, b) => b.le - a.le)));
    this.reperer();
  }

  private ouvrir(): Promise<IDBDatabase | null> {
    return this.base ??= new Promise(ok => {
      try {
        const r = indexedDB.open(BASE, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, {keyPath: 'cle'});
        r.onsuccess = () => ok(r.result);
        r.onerror = r.onblocked = () => ok(null);
      } catch { ok(null); }
    });
  }
}

/**
 * Où le texte est tapé : compte, écran, malade, formulaire et champ. Le malade est lu dans l'élément marqué « data-malade » (le choix
 * d'un patient, le rappel d'une demande d'analyse…), sinon dans le sous-titre de la fenêtre ou dans l'adresse de la fiche ouverte.
 */
function repere(z: HTMLTextAreaElement): {lieu: string; titre: string; champ: string} {
  const fenetre = z.closest('[role=dialog]'), malade = lisible((fenetre ?? z.closest('form, section'))?.querySelector('[data-malade]'));
  let titre = lisible(fenetre?.querySelector('h1, h2, h3'));
  for (let e = z.parentElement; e && !titre; e = e.parentElement) titre = lisible(e.querySelector('h1, h2, h3'));
  titre = [titre, malade || lisible(fenetre?.querySelector('header p'))].filter(x => x).join(' · ');
  const champ = z.getAttribute('aria-label') || lisible(z.labels?.[0]) || z.placeholder, ecran = location.pathname + (malade ? '' : location.search);
  return {titre, champ, lieu: [utilisateurDuJeton(), ecran, titre, champ, z.getAttribute('formcontrolname') ?? z.name].join('|')};
}

function cleDe(z: HTMLTextAreaElement): string { return `${repere(z).lieu}|${seance()}`; }

/** Titre ou libellé sans le nom anglais des icônes, les précisions en petit ni le contenu du champ. */
function lisible(e: Element | null | undefined): string {
  if (!e) return '';
  const copie = e.cloneNode(true) as Element;
  copie.querySelectorAll('mat-icon, small, button, textarea').forEach(x => x.remove());
  return aplati(copie.textContent ?? '').slice(0, 90);
}

function aplati(t: string): string { return t.replace(/\s+/g, ' ').trim(); }

function quand(le: number): string {
  const d = new Date(le), heure = d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
  return d.toDateString() === new Date().toDateString() ? `à ${heure}` : `le ${d.toLocaleDateString('fr-FR', {day: '2-digit', month: '2-digit'})} à ${heure}`;
}

function textesDe(corps: unknown): string[] {
  if (typeof corps === 'string') return [corps];
  if (typeof FormData !== 'undefined' && corps instanceof FormData) { const l: string[] = []; corps.forEach(v => { if (typeof v === 'string') l.push(v); }); return l; }
  if (Array.isArray(corps)) return corps.flatMap(textesDe);
  return corps && typeof corps === 'object' && !(corps instanceof Blob) ? Object.values(corps).flatMap(textesDe) : [];
}
