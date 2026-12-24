import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine, isMainModule } from '@angular/ssr/node';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import bootstrap from './src/main.server';

function originePublique(port: string | number): URL {
  const adresse = process.env['KENEYASO_WEB_ORIGIN'] || `http://localhost:${port}`;
  const origine = new URL(adresse);
  if (!['http:', 'https:'].includes(origine.protocol) || origine.username || origine.password
      || origine.pathname !== '/' || origine.search || origine.hash) {
    throw new Error('KENEYASO_WEB_ORIGIN doit être une origine HTTP(S) sans chemin ni identifiants.');
  }
  return origine;
}

// The Express app is exported so that it can be used by serverless Functions.
export function app(): express.Express {
  const server = express();
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');
  const indexHtml = join(serverDistFolder, 'index.server.html');
  const origine = originePublique(process.env['PORT'] || 4000);
  const commonEngine = new CommonEngine();

  server.disable('x-powered-by');
  // Pas d'affichage de l'application dans un autre site (clic piégé), ni de fuite d'adresse de page vers l'extérieur.
  server.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
    });
    next();
  });
  server.use(express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    setHeaders: (res, chemin) => {
      if (chemin.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
    },
  }));

  server.get('/{*route}', (req, res, next) => {
    let url: URL;
    try {
      url = new URL(req.originalUrl, origine);
      if (url.origin !== origine.origin || url.username || url.password) {
        res.sendStatus(400);
        return;
      }
    } catch {
      res.sendStatus(400);
      return;
    }

    commonEngine
      .render({
        bootstrap,
        documentFilePath: indexHtml,
        url: url.href,
        publicPath: browserDistFolder,
        providers: [{ provide: APP_BASE_HREF, useValue: req.baseUrl }],
      })
      .then((html) => res.set('Cache-Control', 'no-store').send(html))
      .catch((err) => next(err));
  });

  return server;
}

function run(): void {
  const port = process.env['PORT'] || 4000;

  // Start up the Node server
  const server = app();
  server.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

if (isMainModule(import.meta.url)) run();
