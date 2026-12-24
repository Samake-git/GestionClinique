// Après « ng build » : liste les fichiers de l'application (coquille.json) que le service worker garde sur le poste
// dès son installation. Ainsi Keneyaso s'ouvre et change de page pendant une coupure, même vers une page jamais visitée.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dossier = process.argv[2] ?? 'dist/clinic-management/browser';
if (!existsSync(dossier)) { console.error(`coquille : dossier introuvable (${dossier})`); process.exit(1); }
const GARDES = /\.(js|mjs|css|woff2?|ttf|ico|svg|png|webp|json)$/i;
const EXCLUS = /(\.map$|^coquille\.json$|^sw\.js$|^assets\/(?!icones?\/|logo-leger\.).*\.(png|jpe?g|webp)$|^assets\/logo\.svg$)/i;
// Limite pour les images seulement : sans un seul de ses fichiers de code, l'application resterait blanche.
const TAILLE_MAX = 600 * 1024, CODE = /\.(js|mjs|css)$/i;

const fichiers = [];
const empreinte = createHash('sha256');
(function parcourir(d) {
  for (const nom of readdirSync(d).sort()) {
    const chemin = join(d, nom);
    const st = statSync(chemin);
    if (st.isDirectory()) { parcourir(chemin); continue; }
    const rel = relative(dossier, chemin).split(sep).join('/');
    if (!GARDES.test(rel) || EXCLUS.test(rel) || (st.size > TAILLE_MAX && !CODE.test(rel))) continue;
    fichiers.push('/' + rel);
    empreinte.update(rel).update(readFileSync(chemin));
  }
})(dossier);
const version = empreinte.digest('hex').slice(0, 16);
writeFileSync(join(dossier, 'coquille.json'), JSON.stringify({version, fichiers}));
console.log(`coquille : ${fichiers.length} fichiers, version ${version}`);
