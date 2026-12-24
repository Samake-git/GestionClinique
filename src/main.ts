import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

// Tant que la police des icônes n'est pas arrivée (réseau lent), leur nom en anglais s'afficherait à leur place : on les laisse invisibles.
if (typeof document !== 'undefined' && document.fonts?.load) {
  const page = document.documentElement.classList;
  page.add('icones-attendues');
  document.fonts.load('24px "Material Icons"').then(() => page.remove('icones-attendues')).catch(() => undefined);
}

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));

// Travail pendant les coupures : l'application et les dernières données consultées restent disponibles sans réseau.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js')
    .then(() => garderFichiers()).catch(() => undefined); });
  // Réseau revenu : les fichiers qui manquaient encore sur ce poste arrivent.
  window.addEventListener('online', () => void garderFichiers());
  // Réseau très lent : ce qui n'a pas fini d'arriver reprend plus tard, sans attendre la prochaine ouverture.
  setInterval(() => void garderFichiers(), 30 * 60_000);
}

function garderFichiers(): Promise<void> {
  // Les fichiers déjà affichés sont gardés en premier : si le réseau tombe juste après, la page se rouvre quand même.
  const vus = performance.getEntriesByType('resource').map(r => new URL(r.name)).filter(u => u.origin === location.origin && !u.pathname.startsWith('/api/'))
    .map(u => u.pathname);
  return navigator.serviceWorker.ready.then(r => r.active?.postMessage({type: 'coquille', vus}));
}
