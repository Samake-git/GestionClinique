import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, LOCALE_ID, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { horsLigneInterceptor } from './hors-ligne/hors-ligne.interceptor';
import { reponseTexteInterceptor } from './shared/reponse-texte.interceptor';

import { routes } from './app.routes';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [provideZoneChangeDetection({ eventCoalescing: true }),
     // Les autres pages ne sont pas chargées d'avance ici : le service worker (public/sw.js) les garde en laissant l'écran passer devant.
     provideRouter(routes), provideAnimationsAsync(),
     provideHttpClient(withFetch(), withInterceptors([horsLigneInterceptor, reponseTexteInterceptor])), {provide: LOCALE_ID, useValue: 'fr'}]
};
