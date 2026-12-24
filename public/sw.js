/*
 * Keneyaso : travail pendant les coupures.
 * - Les fichiers de l'application sont gardés pour qu'elle s'ouvre et change de page sans réseau.
 * - Les données consultées (listes, fiches, carnets) sont gardées par compte : sans réseau, on revoit la dernière version.
 * - Rien n'est inventé : sans copie, la requête échoue comme une vraie coupure, et l'écran le dit.
 * Le réseau passe toujours en premier ; s'il tarde plus de huit secondes, la dernière copie s'affiche et l'écran donne son heure.
 * Un téléphone peut se dire connecté alors que rien ne passe : la page elle-même s'ouvre alors avec les fichiers de ce poste.
 */
const VERSION = 'v2';
const COQUILLE = `keneyaso-coquille-${VERSION}`;
const PREFIXE_DONNEES = 'keneyaso-donnees-';
const NON_GARDEES = [/^\/api\/auth\//, /\/repertoire$/, /^\/api\/assistant\//, /\/csv$/, /\/dhis2$/, /\/justificatif$/, /\/pdf/];

const PREFIXE_FICHIERS = 'keneyaso-fichiers-';

const COMPLETE = '/__complete';
/** Le nom de ces fichiers change avec leur contenu : un exemplaire gardé reste bon, même dans une nouvelle version. */
const UNIQUE = /-[A-Za-z0-9_]{8}\.(js|css|woff2)$/;
let enCours = null, encore = false;

/** Demandes de l'écran en cours : sur un réseau faible, elles passent avant les fichiers gardés d'avance. */
let demandes = 0, derniereDemande = 0;
/** Un envoi de l'écran (connexion, ticket, paiement) attend sa réponse : la page le dit, avec une limite si elle est fermée entre-temps. */
let envoiJusqua = 0;
/** Dernier morceau reçu du serveur, même au milieu d'un fichier : un réseau lent n'est pas une coupure. */
let dernierMorceau = 0;
async function recevoir(requete, options) {
  const r = await fetch(requete, options);
  dernierMorceau = Date.now();
  if (!r.body || typeof TransformStream === 'undefined') return r;
  return new Response(r.body.pipeThrough(new TransformStream({transform(m, suite) { dernierMorceau = Date.now(); suite.enqueue(m); }})),
    {status: r.status, statusText: r.statusText, headers: r.headers});
}
const pause = ms => new Promise(ok => setTimeout(ok, ms));
function suivre(promesse) {
  demandes++;
  const fin = () => { demandes--; derniereDemande = Date.now(); };
  promesse.then(fin, fin);
  return promesse;
}
async function laisserPasserLecran() {
  for (let i = 0; i < 160 && (demandes > 0 || Date.now() < envoiJusqua || Date.now() - derniereDemande < 700); i++) await pause(250);
}

/**
 * Tous les fichiers de l'application (liste coquille.json, faite à la construction) sont gardés version par version : même
 * une page jamais ouverte s'affiche pendant une coupure. Sur un réseau faible, ce qui est reçu reste acquis et la suite
 * reprend à la prochaine ouverture ou au retour du réseau. L'ancienne version n'est effacée qu'une fois la nouvelle complète.
 * Les fichiers déjà affichés passent d'abord : ils sont dans ce navigateur, les garder ne coûte rien au réseau.
 */
function garderCoquille(affiches) {
  if (enCours) { encore = true; return enCours; } // le réseau vient de revenir : un second passage prendra ce qui a manqué
  return enCours = telechargerCoquille(new Set(affiches)).catch(() => undefined).then(() => {
    enCours = null;
    if (encore) { encore = false; return garderCoquille(affiches); }
  });
}

async function telechargerCoquille(affiches) {
  const r = await fetch('/coquille.json', {cache: 'no-store'});
  if (!r.ok) return; // développement : seuls les fichiers déjà vus sont gardés
  const liste = await r.json();
  if (!liste || !liste.version || !Array.isArray(liste.fichiers)) return;
  const nom = PREFIXE_FICHIERS + liste.version, cache = await caches.open(nom);
  if (await cache.match(COMPLETE)) return;
  const recus = new Set((await cache.keys()).map(k => new URL(k.url).pathname));
  const manquants = ['/', ...liste.fichiers].filter(f => !recus.has(new URL(f, self.location.origin).pathname))
    .sort((a, b) => affiches.has(b) - affiches.has(a));
  let rates = 0;
  const suivant = async () => {
    for (let f = manquants.shift(); f; f = manquants.shift()) {
      const connu = UNIQUE.test(f) && await caches.match(f, {ignoreVary: true});
      if (connu) { await cache.put(f, connu); continue; }
      if (!affiches.has(f)) await laisserPasserLecran();
      let garde = false;
      for (let essai = 0; essai < 3 && !garde; essai++) {
        if (essai) await new Promise(ok => setTimeout(ok, essai * 1000));
        try { const x = await recevoir(f, {cache: UNIQUE.test(f) ? 'default' : 'no-cache', priority: 'low'}); if (x.ok) { await cache.put(f, x); garde = true; } } catch (e) { /* réseau faible : on réessaie */ }
      }
      if (!garde) rates++;
    }
  };
  await Promise.all([suivant(), suivant()]);
  if (rates) return;
  await cache.put(COMPLETE, new Response(liste.version));
  await Promise.all((await caches.keys()).filter(k => k.startsWith(PREFIXE_FICHIERS) && k !== nom).map(k => caches.delete(k)));
  // Fichiers des anciennes versions : ils ne servent plus, la place est rendue au poste.
  const utiles = new Set(['/', ...liste.fichiers]), vus = await caches.open(COQUILLE);
  await Promise.all((await vus.keys()).filter(k => !utiles.has(new URL(k.url).pathname)).map(k => vus.delete(k)));
}

/** Page d'accueil (ou police, logo) d'une version entièrement gardée : une version à moitié reçue ouvrirait une page blanche. */
async function dansVersionComplete(chemin) {
  for (const nom of (await caches.keys()).filter(k => k.startsWith(PREFIXE_FICHIERS)).reverse()) {
    const cache = await caches.open(nom);
    if (await cache.match(COMPLETE)) return cache.match(chemin, {ignoreVary: true});
  }
  return undefined;
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(COQUILLE).then(c => c.addAll(['/', '/favicon.ico']).catch(() => undefined)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith('keneyaso-coquille-') && k !== COQUILLE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  // À chaque ouverture de l'application : nouvelle version publiée ? on la garde pour les coupures.
  if (event.data && event.data.type === 'coquille') event.waitUntil(Promise.all([garderCoquille(event.data.vus), effacerAnciennes()]));
  if (event.data && event.data.type === 'envoi') envoiJusqua = event.data.fini ? 0 : Date.now() + 60_000;
  // La page demande si quelque chose arrive encore du serveur, avant de déclarer une coupure.
  if (event.data && event.data.type === 'vivant' && event.ports[0]) event.ports[0].postMessage(Date.now() - dernierMorceau);
  // À la déconnexion, les données gardées sont effacées : le poste peut être partagé.
  if (event.data && event.data.type === 'oublier') {
    event.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(k => k.startsWith(PREFIXE_DONNEES)).map(k => caches.delete(k)))));
  }
});

function compte(requete) {
  const entete = requete.headers.get('Authorization') || '';
  const jeton = entete.replace(/^Bearer\s+/i, '');
  try {
    const charge = JSON.parse(atob(jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return String(charge.sub || charge.id || '');
  } catch (e) {
    return '';
  }
}

/** Au-delà, la connexion est trop lente pour travailler : on montre la dernière copie, et l'écran le dit. */
const LENTEUR_MS = 8000;
/** La page et ses fichiers : passé ce délai, ceux de ce poste, sinon l'écran resterait blanc. */
const LENTEUR_PAGE_MS = 4000;
/** L'écran sait déjà que rien ne passe (en-tête X-Keneyaso-Coupure) : la copie vient presque tout de suite. */
const COUPURE_MS = 1200;
/** Une attente vient d'être perdue : la suivante est plus courte pendant une minute. */
const LENTEUR_REPETEE_MS = 4000;
let coupureVue = 0, lenteurVue = 0;
/** Dernière écriture partie de ce poste : une copie plus ancienne montrerait un travail déjà fait comme « à faire ». */
let derniereEcriture = 0;

async function copieGardee(qui, cle, cause) {
  if (!qui) return undefined;
  const gardee = await (await caches.open(PREFIXE_DONNEES + qui)).match(cle);
  if (!gardee) return undefined;
  const du = gardee.headers.get('X-Keneyaso-Copie-Du') || '';
  if (cause === 'lent' && Date.parse(du) < derniereEcriture) return undefined;
  const entetes = new Headers(gardee.headers);
  entetes.set('X-Keneyaso-Copie-Cause', cause);
  return new Response(await gardee.blob(), {status: 200, headers: entetes});
}

async function donnees(event) {
  const requete = event.request, qui = compte(requete);
  const cle = new Request(requete.url, {method: 'GET'});
  const coupe = requete.headers.has('X-Keneyaso-Coupure');
  if (coupe) coupureVue = Date.now();
  const reseau = suivre(recevoir(requete)).then(async reponse => {
    // Le programme derrière la porte d'entrée est arrêté (mise à jour, panne) : même chose qu'une coupure.
    if (reponse.status === 502 || reponse.status === 504) throw new TypeError('Serveur arrêté');
    coupureVue = lenteurVue = 0;
    if (qui && reponse.ok && ((reponse.headers.get('Content-Type') || '').includes('json') || /^\/api\/structure\/(logo|cachet)$/.test(new URL(requete.url).pathname))) {
      const copie = reponse.clone();
      const corps = await copie.blob();
      const entetes = new Headers(copie.headers);
      entetes.set('X-Keneyaso-Copie-Du', new Date().toISOString());
      caches.open(PREFIXE_DONNEES + qui).then(c => c.put(cle, new Response(corps, {status: 200, headers: entetes}))).catch(() => undefined);
    }
    return reponse;
  });
  // La réponse lente finit d'arriver derrière l'écran et remplace la copie.
  event.waitUntil(reseau.catch(() => undefined));
  try {
    const premiere = await Promise.race([reseau, pause(coupe ? COUPURE_MS : Date.now() - lenteurVue < 60_000 ? LENTEUR_REPETEE_MS : LENTEUR_MS)]);
    if (!premiere) lenteurVue = Date.now();
    return premiere || await copieGardee(qui, cle, coupe ? 'coupure' : 'lent') || await reseau;
  } catch (coupure) {
    const gardee = await copieGardee(qui, cle, 'coupure');
    if (gardee) return gardee;
    throw coupure;
  }
}

/** Les copies de plus de cinq jours sont effacées : elles ne servent plus et le poste garde le moins possible. */
async function effacerAnciennes() {
  const limite = Date.now() - 5 * 24 * 3600 * 1000;
  for (const nom of (await caches.keys()).filter(k => k.startsWith(PREFIXE_DONNEES))) {
    const cache = await caches.open(nom);
    for (const cle of await cache.keys()) {
      const r = await cache.match(cle);
      if (r && Date.parse(r.headers.get('X-Keneyaso-Copie-Du') || '') < limite) await cache.delete(cle);
    }
  }
}

async function fichier(event, navigation) {
  const requete = event.request;
  const chemin = new URL(requete.url).pathname;
  if (!navigation && (UNIQUE.test(chemin) || chemin.startsWith('/assets/'))) {
    const gardee = UNIQUE.test(chemin) ? await caches.match(requete, {ignoreVary: true}) : await dansVersionComplete(chemin);
    if (gardee) return gardee;
  }
  const garde = async () => (navigation && await dansVersionComplete('/')) || await caches.match(navigation ? '/' : requete, {ignoreVary: true});
  const reseau = suivre(recevoir(requete)).then(reponse => {
    if (reponse.ok && new URL(requete.url).origin === self.location.origin) {
      const copie = reponse.clone();
      caches.open(COQUILLE).then(c => c.put(navigation ? '/' : requete, copie)).catch(() => undefined);
    }
    return reponse;
  });
  event.waitUntil(reseau.catch(() => undefined));
  try {
    const premiere = await Promise.race([reseau, pause(Date.now() - coupureVue < 60_000 ? COUPURE_MS : LENTEUR_PAGE_MS)]);
    if (!premiere) lenteurVue = Date.now();
    return premiere || await garde() || await reseau;
  } catch (coupure) {
    const gardee = await garde();
    if (gardee) return gardee;
    throw coupure;
  }
}

self.addEventListener('fetch', event => {
  const requete = event.request;
  if (requete.method !== 'GET') { derniereEcriture = derniereDemande = Date.now(); return; }
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) {
    derniereDemande = Date.now();
    if (NON_GARDEES.some(m => m.test(url.pathname))) return;
    event.respondWith(donnees(event));
    return;
  }
  if (url.pathname.startsWith('/ng-cli-ws') || url.pathname.includes('@vite') || url.pathname.startsWith('/@')) return;
  event.respondWith(fichier(event, requete.mode === 'navigate'));
});
