import { getTestBed, TestBed } from '@angular/core/testing';
import { BrowserDynamicTestingModule, platformBrowserDynamicTesting } from '@angular/platform-browser-dynamic/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

declare const require: (path: string) => unknown;

getTestBed().initTestEnvironment(BrowserDynamicTestingModule, platformBrowserDynamicTesting());

beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(),
      {provide: MAT_DIALOG_DATA, useValue: null},
      {provide: MatDialogRef, useValue: {close: () => undefined}},
    ],
  });
});

require('./app/utilisateurs/utilisateurs.component.spec.ts');
require('./app/utilisateurs/ajouter-utilisateurisateur/ajouter-utilisateur.component.spec.ts');
require('./app/type-analyse/type-analyse.component.spec.ts');
require('./app/analyse-liste/analyse-liste.component.spec.ts');
require('./app/roles/roles.component.spec.ts');
require('./app/analyse/analyse.component.spec.ts');
require('./app/tickets/tickets.component.spec.ts');
require('./app/recu-analyse/recu-analyse.component.spec.ts');
require('./app/motifconsultation/motifconsultation.component.spec.ts');
require('./app/patient/patient.component.spec.ts');
require('./app/resultat-examen/resultat-examen.component.spec.ts');
require('./app/dashboard/dashboard.component.spec.ts');
require('./app/agenda/agenda.component.spec.ts');
require('./app/patient/ajouter-patient/ajouter-patient.component.spec.ts');
require('./app/prescription-detail/prescription-detail.component.spec.ts');
require('./app/login/login.component.spec.ts');
require('./app/ordonnance-detail/ordonnance-detail.component.spec.ts');
require('./app/shared/message-erreur.spec.ts');
require('./app/staff-access.spec.ts');
require('./app/consultation/consultation.component.spec.ts');
require('./app/ordonnance-dialog/ordonnance-dialog.component.spec.ts');
require('./app/prescription/prescription.component.spec.ts');
require('./app/recupayement/recupayement.component.spec.ts');
require('./app/departement/departement.component.spec.ts');
require('./app/categorie-analyse/categorie-analyse.component.spec.ts');
require('./app/shared/reponse-texte.interceptor.spec.ts');
require('./app/agenda/prise-rdv.component.spec.ts');
require('./app/hors-ligne/regles-hors-ligne.spec.ts');
require('./app/hors-ligne/vues-locales.spec.ts');
require('./app/prescription/alertes-locales.spec.ts');
