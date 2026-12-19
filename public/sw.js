/*
 * Keneyaso : travail pendant les coupures.
 * - Les fichiers de l'application sont gardés pour qu'elle s'ouvre et change de page sans réseau.
 * - Les données consultées (listes, fiches, carnets) sont gardées par compte : sans réseau, on revoit la dernière version.
 * - Rien n'est inventé : sans copie, la requête échoue comme une vraie coupure, et l'écran le dit.
 * Le réseau passe toujours en premier : en ligne, on voit toujours les données à jour.
 */
const VERSION = 'v1';
const COQUILLE = `keneyaso-coquille-${VERSION}`;
const PREFIXE_DONNEES = 'keneyaso-donnees-';
const NON_GARDEES = [/^\/api\/auth\//, /^\/api\/assistant\//, /\/csv$/, /\/dhis2$/, /\/justificatif$/, /\/pdf/];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(COQUILLE).then(c => c.addAll(['/', '/favicon.ico']).catch(() => undefined)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith('keneyaso-coquille-') && k !== COQUILLE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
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

async function donnees(requete) {
  const qui = compte(requete);
  const cle = new Request(requete.url, {method: 'GET'});
  try {
    const reponse = await fetch(requete);
    if (qui && reponse.ok && (reponse.headers.get('Content-Type') || '').includes('json')) {
      const copie = reponse.clone();
      const corps = await copie.blob();
      const entetes = new Headers(copie.headers);
      entetes.set('X-Keneyaso-Copie-Du', new Date().toISOString());
      caches.open(PREFIXE_DONNEES + qui).then(c => c.put(cle, new Response(corps, {status: 200, headers: entetes}))).catch(() => undefined);
    }
    return reponse;
  } catch (coupure) {
    const gardee = qui ? await caches.open(PREFIXE_DONNEES + qui).then(c => c.match(cle)) : undefined;
    if (gardee) return gardee;
    throw coupure;
  }
}

async function fichier(requete, navigation) {
  try {
    const reponse = await fetch(requete);
    if (reponse.ok && new URL(requete.url).origin === self.location.origin) {
      const copie = reponse.clone();
      caches.open(COQUILLE).then(c => c.put(navigation ? '/' : requete, copie)).catch(() => undefined);
    }
    return reponse;
  } catch (coupure) {
    const gardee = await caches.match(navigation ? '/' : requete);
    if (gardee) return gardee;
    throw coupure;
  }
}

self.addEventListener('fetch', event => {
  const requete = event.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) {
    if (NON_GARDEES.some(m => m.test(url.pathname))) return;
    event.respondWith(donnees(requete));
    return;
  }
  if (url.pathname.startsWith('/ng-cli-ws') || url.pathname.includes('@vite') || url.pathname.startsWith('/@')) return;
  event.respondWith(fichier(requete, requete.mode === 'navigate'));
});
