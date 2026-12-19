import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { AccessUnavailableComponent, onlyWhenSignedOut, requireSignedIn, requireStaffAccess, staffNavigation } from './staff-access';

const menuComponents = {
  plateforme: () => import('./structure/plateforme.component').then(module => module.PlateformeComponent),
  'modes-paiement': () => import('./compte/modes-paiement.component').then(module => module.ModesPaiementComponent),
  'mon-compte': () => import('./compte/mon-compte.component').then(module => module.MonCompteComponent),
  structure: () => import('./structure/structure.component').then(module => module.StructureComponent),
  abonnement: () => import('./abonnement/abonnement.component').then(module => module.AbonnementComponent),
  'plateforme/facturation': () => import('./abonnement/plateforme-facturation.component').then(module => module.PlateformeFacturationComponent),
  dashboard: () => import('./dashboard/dashboard.component').then(module => module.DashboardComponent),
  assistant: () => import('./assistant/assistant.component').then(module => module.AssistantComponent),
  retours: () => import('./retours/retours.component').then(module => module.RetoursComponent),
  'plateforme/retours': () => import('./retours/plateforme-retours.component').then(module => module.PlateformeRetoursComponent),
  departement: () => import('./departement/departement.component').then(module => module.DepartementComponent),
  utilisateurs: () => import('./utilisateurs/utilisateurs.component').then(module => module.UtilisateursComponent),
  'droits-acces': () => import('./droits-acces/droits-acces.component').then(module => module.DroitsAccesComponent),
  'mots-de-passe': () => import('./utilisateurs/mots-de-passe.component').then(module => module.MotsDePasseComponent),
  journal: () => import('./utilisateurs/journal.component').then(module => module.JournalComponent),
  tickets: () => import('./tickets/tickets.component').then(module => module.TicketsComponent),
  caisse: () => import('./caisse/file-caisse.component').then(module => module.FileCaisseComponent),
  depenses: () => import('./depenses/depenses.component').then(module => module.DepensesComponent),
  synchronisation: () => import('./hors-ligne/synchronisation.component').then(module => module.SynchronisationComponent),
  rapports: () => import('./rapports/rapport-mensuel.component').then(module => module.RapportMensuelComponent),
  'caisse/clotures': () => import('./caisse/clotures.component').then(module => module.CloturesComponent),
  motifconsultation: () => import('./motifconsultation/motifconsultation.component').then(module => module.MotifconsultationComponent),
  consultation: () => import('./consultation/consultation.component').then(module => module.ConsultationComponent),
  prescription: () => import('./prescription/prescription.component').then(module => module.PrescriptionComponent),
  typeAnalyse: () => import('./type-analyse/type-analyse.component').then(module => module.TypeAnalyseComponent),
  analyse: () => import('./analyse/analyse.component').then(module => module.AnalyseComponent),
  laboratoire: () => import('./laboratoire/laboratoire.component').then(module => module.LaboratoireComponent),
  pharmacie: () => import('./pharmacie/pharmacie.component').then(module => module.PharmacieComponent),
  hospitalisation: () => import('./hospitalisation/hospitalisation.component').then(module => module.HospitalisationComponent),
  assurances: () => import('./assurances/assurances.component').then(module => module.AssurancesComponent),
  soins: () => import('./soins/soins.component').then(module => module.SoinsComponent),
  maternite: () => import('./maternite/maternite.component').then(module => module.MaterniteComponent),
  reeducation: () => import('./reeducation/reeducation.component').then(module => module.ReeducationComponent),
  categorie: () => import('./categorie-analyse/categorie-analyse.component').then(module => module.CategorieAnalyseComponent),
  resultatExamen: () => import('./resultat-examen/resultat-examen.component').then(module => module.ResultatExamenComponent),
  emplois: () => import('./emplois-du-temps/emplois-du-temps.component').then(module => module.EmploisDuTempsComponent),
  patient: () => import('./patient/patient.component').then(module => module.PatientComponent),
};

const documentAbonnement = () => import('./abonnement/document-abonnement.component').then(module => module.DocumentAbonnementComponent);

const staffRoutes: Routes = [
  ...staffNavigation.map(({path, access}) => ({path, loadComponent: menuComponents[path], data: {access}})),
  {path: 'abonnement/factures/:id', loadComponent: documentAbonnement, data: {access: 'ADMIN', document: 'facture'}},
  {path: 'abonnement/recus/:id', loadComponent: documentAbonnement, data: {access: 'ADMIN', document: 'recu'}},
  {path: 'plateforme/facturation/:id', loadComponent: documentAbonnement, data: {access: 'PLATEFORME', source: 'plateforme', document: 'facture'}},
  {path: 'depenses/:id/bon', loadComponent: () => import('./depenses/bon-depense.component').then(module => module.BonDepenseComponent), data: {access: ['DEPENSES.READ']}},
  {path: 'caisse/visites', loadComponent: () => import('./caisse/caisse.component').then(module => module.CaisseComponent), data: {access: ['CAISSE.READ']}},
  {path: 'vaccination', loadComponent: () => import('./vaccination/vaccination.component').then(module => module.VaccinationComponent), data: {access: ['VACCINATION.READ']}},
  {path: 'vaccination/carnet/:id', loadComponent: () => import('./vaccination/carnet.component').then(module => module.CarnetComponent), data: {access: ['VACCINATION.READ']}},
  {path: 'caisse/clotures/:id', loadComponent: () => import('./caisse/pv-cloture.component').then(module => module.PvClotureComponent), data: {access: ['CAISSE.READ']}},
  {path: 'caisse/recus/:id', loadComponent: () => import('./caisse/recu-caisse.component').then(module => module.RecuCaisseComponent), data: {access: ['CAISSE.READ']}},
  {path: 'caisse/:ticketId', loadComponent: () => import('./caisse/caisse.component').then(module => module.CaisseComponent), data: {access: ['CAISSE.READ']}},
  {path: 'laboratoire/consultation/:consultationId', loadComponent: menuComponents.laboratoire, data: {access: ['LABORATOIRE.READ', 'CONSULTATIONS.READ']}},
  {path: 'laboratoire/suivis-critiques', loadComponent: () => import('./laboratoire/suivis-critiques.component')
    .then(module => module.SuivisCritiquesComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'laboratoire/qualite', loadComponent: () => import('./laboratoire/qualite-labo.component')
    .then(module => module.QualiteLaboComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'laboratoire/etiquettes', loadComponent: () => import('./laboratoire/etiquettes.component')
    .then(module => module.EtiquettesComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'laboratoire/comptes-rendus', loadComponent: () => import('./laboratoire/impression-comptes-rendus.component')
    .then(module => module.ImpressionComptesRendusComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'laboratoire/comptes-rendus/:consultationId', loadComponent: () => import('./laboratoire/compte-rendu.component')
    .then(module => module.CompteRenduComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'laboratoire/:id/rapports/:revision', loadComponent: () => import('./laboratoire/rapport-laboratoire.component')
    .then(module => module.RapportLaboratoireComponent), data: {access: ['LABORATOIRE.READ']}},
  {path: 'triage/:ticketId', loadComponent: () => import('./triage/triage.component').then(module => module.TriageComponent), data: {access: ['TRIAGE.READ']}},
  {path: 'soins/sejours/:id/temperature', loadComponent: () => import('./soins/feuille-temperature.component').then(module => module.FeuilleTemperatureComponent), data: {access: ['SOINS.READ']}},
  {path: 'soins/sejours/:id', loadComponent: () => import('./soins/fiche-soins.component').then(module => module.FicheSoinsComponent), data: {access: ['SOINS.READ']}},
  {path: 'maternite/grossesses/:id/dossier-obstetrical', loadComponent: () => import('./maternite/fiche-obstetricale-impression.component')
    .then(module => module.FicheObstetricaleImpressionComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'maternite/femmes/:id', loadComponent: () => import('./maternite/dossier-femme.component').then(module => module.DossierFemmeComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'maternite/enfants/:id', loadComponent: () => import('./maternite/dossier-enfant.component').then(module => module.DossierEnfantComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'maternite/naissance/:id', loadComponent: () => import('./maternite/dossier-enfant.component').then(module => module.DossierEnfantComponent),
    data: {access: ['MATERNITE.READ'], parPatient: true}},
  {path: 'maternite/grossesses/:id/carnet', loadComponent: () => import('./maternite/carnet.component').then(module => module.CarnetComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'maternite/grossesses/:id/partogramme', loadComponent: () => import('./maternite/partogramme.component').then(module => module.PartogrammeComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'maternite/grossesses/:id', loadComponent: () => import('./maternite/grossesse.component').then(module => module.GrossesseComponent), data: {access: ['MATERNITE.READ']}},
  {path: 'reeducation/programmes/:id/recus/:reglement', loadComponent: () => import('./reeducation/recu-kine.component').then(module => module.RecuKineComponent), data: {access: ['REEDUCATION.READ']}},
  {path: 'reeducation/programmes/:id/compte-rendu', loadComponent: () => import('./reeducation/compte-rendu-kine.component').then(module => module.CompteRenduKineComponent), data: {access: ['REEDUCATION.READ']}},
  {path: 'reeducation/programmes/:id', loadComponent: () => import('./reeducation/programme.component').then(module => module.ProgrammeComponent), data: {access: ['REEDUCATION.READ']}},
  {path: 'hospitalisation/sejours/:id', loadComponent: () => import('./hospitalisation/sejour.component').then(module => module.SejourComponent), data: {access: ['HOSPITALISATION.READ']}},
  {path: 'dossier/:patientId', loadComponent: () => import('./dossier/dossier-patient.component').then(module => module.DossierPatientComponent), data: {access: ['DOSSIER.READ']}},
  {path: 'role', loadComponent: () => import('./roles/roles.component').then(module => module.RolesComponent), data: {access: 'ADMIN'}},
  {path: 'prescription-detail/:id', loadComponent: () => import('./prescription-detail/prescription-detail.component').then(module => module.PrescriptionDetailComponent), data: {access: ['PRESCRIPTIONS.READ']}},
  {path: 'recu/:id', loadComponent: () => import('./recupayement/recupayement.component').then(module => module.RecupayementComponent), data: {access: ['ACCUEIL.READ', 'CAISSE.READ']}},
  {path: 'recuAnalyse/:id', loadComponent: () => import('./recu-analyse/recu-analyse.component').then(module => module.RecuAnalyseComponent), data: {access: ['LABORATOIRE.READ', 'CAISSE.READ']}},
  {path: 'rendezvous/:id', loadComponent: () => import('./rendez-vous/rendez-vous.component').then(module => module.RendezVousComponent), data: {access: ['RENDEZ_VOUS.READ']}},
];

export const routes: Routes = [
  {path: 'inscription', loadComponent: () => import('./structure/inscription.component').then(module => module.InscriptionComponent), canActivate: [onlyWhenSignedOut]},
  {path: 'login', component: LoginComponent, canActivate: [onlyWhenSignedOut]},
  {path: 'mot-de-passe-oublie', loadComponent: () => import('./login/mot-de-passe-oublie.component').then(m => m.MotDePasseOublieComponent),
    canActivate: [onlyWhenSignedOut]},
  {path: 'reinitialiser-mot-de-passe', loadComponent: () => import('./login/mot-de-passe-oublie.component').then(m => m.MotDePasseOublieComponent),
    canActivate: [onlyWhenSignedOut]},
  {path: 'acces-indisponible', component: AccessUnavailableComponent},
  {path: 'mot-de-passe', loadComponent: () => import('./login/changer-mot-de-passe.component').then(m => m.ChangerMotDePasseComponent),
    canActivate: [requireSignedIn]},
  ...staffRoutes.map(route => ({...route, canActivate: [requireStaffAccess]})),
  {path: '', redirectTo: '/dashboard', pathMatch: 'full'},
  {path: '**', redirectTo: '/dashboard'},
];
