import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { AccessUnavailableComponent, onlyWhenSignedOut, requireStaffAccess, staffNavigation } from './staff-access';

const menuComponents = {
  dashboard: () => import('./dashboard/dashboard.component').then(module => module.DashboardComponent),
  departement: () => import('./departement/departement.component').then(module => module.DepartementComponent),
  utilisateurs: () => import('./utilisateurs/utilisateurs.component').then(module => module.UtilisateursComponent),
  tickets: () => import('./tickets/tickets.component').then(module => module.TicketsComponent),
  motifconsultation: () => import('./motifconsultation/motifconsultation.component').then(module => module.MotifconsultationComponent),
  consultation: () => import('./consultation/consultation.component').then(module => module.ConsultationComponent),
  prescription: () => import('./prescription/prescription.component').then(module => module.PrescriptionComponent),
  typeAnalyse: () => import('./type-analyse/type-analyse.component').then(module => module.TypeAnalyseComponent),
  analyse: () => import('./analyse/analyse.component').then(module => module.AnalyseComponent),
  categorie: () => import('./categorie-analyse/categorie-analyse.component').then(module => module.CategorieAnalyseComponent),
  resultatExamen: () => import('./resultat-examen/resultat-examen.component').then(module => module.ResultatExamenComponent),
  emplois: () => import('./emplois-du-temps/emplois-du-temps.component').then(module => module.EmploisDuTempsComponent),
  patient: () => import('./patient/patient.component').then(module => module.PatientComponent),
};

const staffRoutes: Routes = [
  ...staffNavigation.map(({path, access}) => ({path, loadComponent: menuComponents[path], data: {access}})),
  {path: 'role', loadComponent: () => import('./roles/roles.component').then(module => module.RolesComponent), data: {access: 'ADMIN'}},
  {path: 'prescription-detail/:id', loadComponent: () => import('./prescription-detail/prescription-detail.component').then(module => module.PrescriptionDetailComponent), data: {access: ['PRESCRIPTIONS.READ']}},
  {path: 'payer-ticket/:id', loadComponent: () => import('./ticketpayement/ticketpayement.component').then(module => module.TicketpayementComponent), data: {access: ['ACCUEIL.READ', 'CAISSE.READ']}},
  {path: 'payer-analyse/:id', loadComponent: () => import('./analyse-payement/analyse-payement.component').then(module => module.AnalysePayementComponent), data: {access: ['LABORATOIRE.READ', 'CAISSE.READ']}},
  {path: 'recu/:id', loadComponent: () => import('./recupayement/recupayement.component').then(module => module.RecupayementComponent), data: {access: ['ACCUEIL.READ', 'CAISSE.READ']}},
  {path: 'recuAnalyse/:id', loadComponent: () => import('./recu-analyse/recu-analyse.component').then(module => module.RecuAnalyseComponent), data: {access: ['LABORATOIRE.READ', 'CAISSE.READ']}},
  {path: 'rendezvous/:id', loadComponent: () => import('./rendez-vous/rendez-vous.component').then(module => module.RendezVousComponent), data: {access: ['RENDEZ_VOUS.READ']}},
];

export const routes: Routes = [
  {path: 'login', component: LoginComponent, canActivate: [onlyWhenSignedOut]},
  {path: 'acces-indisponible', component: AccessUnavailableComponent},
  ...staffRoutes.map(route => ({...route, canActivate: [requireStaffAccess]})),
  {path: '', redirectTo: '/dashboard', pathMatch: 'full'},
  {path: '**', redirectTo: '/dashboard'},
];
