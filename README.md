# GestionClinique

## Serveur de rendu Angular

Le build de production utilise Angular 21. Démarrez le serveur compilé avec
`npm run serve:ssr:clinic-management`. En déploiement, définissez
`KENEYASO_WEB_ORIGIN` à l’origine HTTPS publique du site et configurez le proxy
pour transmettre les routes `/api` au backend. En local, l’origine par défaut
est `http://localhost:4000`, ajustée si `PORT` est défini.
