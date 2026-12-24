import { Component, inject } from '@angular/core';
import { CanActivateFn, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Permission } from './interfaces/permission.model';
import { AuthService } from './service/auth.service';

type StaffAccess = readonly Permission[] | 'ADMIN' | 'PLATEFORME';

export const staffNavigation = [
  {path: 'plateforme', label: 'Structures et abonnements', icon: 'domain', access: 'PLATEFORME'},
  {path: 'plateforme/facturation', label: 'Facturation des abonnements', icon: 'receipt_long', access: 'PLATEFORME'},
  {path: 'plateforme/retours', label: 'Retours des structures', icon: 'forum', access: 'PLATEFORME'},
  {path: 'abonnement', label: 'Mon abonnement', icon: 'workspace_premium', access: 'ADMIN'},
  {path: 'structure', label: 'Paramètres de la structure', icon: 'business', access: 'ADMIN'},
  {path: 'modes-paiement', label: 'Modes de paiement', icon: 'account_balance_wallet', access: 'ADMIN'},
  {path: 'mon-compte', label: 'Mon compte', icon: 'manage_accounts', access: []},
  {path: 'synchronisation', label: 'Saisies hors connexion', icon: 'cloud_sync', access: []},
  {path: 'dashboard', label: 'Tableau de bord', icon: 'dashboard', access: []},
  {path: 'assistant', label: 'Assistant', icon: 'smart_toy', access: []},
  {path: 'tickets', label: 'Accueil et tickets', icon: 'assignment', access: ['ACCUEIL.READ']},
  {path: 'caisse', label: 'Caisse (tous les paiements)', icon: 'point_of_sale', access: ['CAISSE.READ']},
  {path: 'depenses', label: 'Dépenses de la structure', icon: 'request_quote', access: ['DEPENSES.READ']},
  {path: 'rapports', label: 'Rapport mensuel (SNIS / DHIS2)', icon: 'summarize', access: ['RAPPORTS.READ']},
  {path: 'caisse/clotures', label: 'Clôtures de caisse', icon: 'fact_check', access: ['CAISSE.READ']},
  {path: 'patient', label: 'Patients', icon: 'people', access: ['PATIENTS.READ']},
  {path: 'consultation', label: 'Consultations', icon: 'assignment_ind', access: ['CONSULTATIONS.READ']},
  {path: 'prescription', label: 'Prescriptions', icon: 'local_hospital', access: ['PRESCRIPTIONS.READ']},
  {path: 'analyse', label: 'Analyses', icon: 'science', access: ['LABORATOIRE.READ', 'LABORATOIRE.UPDATE']},
  {path: 'laboratoire', label: 'Demandes du laboratoire', icon: 'biotech', access: ['LABORATOIRE.READ']},
  {path: 'pharmacie', label: 'Pharmacie et stock', icon: 'medication', access: ['PHARMACIE.READ']},
  {path: 'hospitalisation', label: 'Hospitalisation et lits', icon: 'bed', access: ['HOSPITALISATION.READ']},
  {path: 'soins', label: 'Soins infirmiers', icon: 'vaccines', access: ['SOINS.READ']},
  {path: 'maternite', label: 'Maternité', icon: 'pregnant_woman', access: ['MATERNITE.READ']},
  {path: 'reeducation', label: 'Rééducation et kinésithérapie', icon: 'accessible_forward', access: ['REEDUCATION.READ']},
  {path: 'assurances', label: 'Assurances et tiers payant', icon: 'verified_user', access: ['ASSURANCES.READ']},
  {path: 'resultatExamen', label: 'Résultats d’analyse', icon: 'list_alt', access: ['LABORATOIRE.READ', 'LABORATOIRE.UPDATE']},
  {path: 'emplois', label: 'Rendez-vous et planning', icon: 'calendar_today', access: ['RENDEZ_VOUS.READ']},
  {path: 'motifconsultation', label: 'Motifs de consultation', icon: 'assignment', access: ['ACCUEIL.MOTIFS']},
  {path: 'categorie', label: 'Catégories d’analyse', icon: 'category', access: ['LABORATOIRE.READ']},
  {path: 'typeAnalyse', label: 'Types d’analyse', icon: 'local_laundry_service', access: ['LABORATOIRE.READ']},
  {path: 'departement', label: 'Départements', icon: 'account_balance', access: 'ADMIN'},
  {path: 'utilisateurs', label: 'Comptes du personnel', icon: 'supervisor_account', access: 'ADMIN'},
  {path: 'droits-acces', label: 'Droits d’accès', icon: 'admin_panel_settings', access: 'ADMIN'},
  {path: 'mots-de-passe', label: 'Mots de passe oubliés', icon: 'lock_reset', access: 'ADMIN'},
  {path: 'journal', label: 'Journal d’activité', icon: 'history', access: 'ADMIN'},
  {path: 'retours', label: 'Signaler un problème ou une idée', icon: 'feedback', access: []},
] as const satisfies readonly {path: string; label: string; icon: string; access: StaffAccess}[];

export function canAccess(auth: AuthService, access?: StaffAccess): boolean {
  if (access === 'PLATEFORME') return auth.isPlatformAdmin();
  if (auth.isPlatformAdmin()) return false;
  return access === 'ADMIN' ? auth.isUserAdmin() : (access ?? []).every(permission => auth.hasPermission(permission));
}

export const requireStaffAccess: CanActivateFn = route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.verifierSansAttendre(() => void router.navigate([auth.isAuthenticated() ? '/acces-indisponible' : '/login'])).pipe(map(verified => {
    if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
    if (verified && auth.doitChangerMotDePasse()) return router.createUrlTree(['/mot-de-passe']);
    if (verified && canAccess(auth, route.data['access'])) return true;
    return router.createUrlTree(['/acces-indisponible']);
  }));
};

export const onlyWhenSignedOut: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) return true;
  return auth.refreshPermissions().pipe(map(verified => verified
    ? router.createUrlTree([auth.accueil()]) : true));
};

/** Écran du mot de passe provisoire : seulement pour un compte connecté. */
export const requireSignedIn: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated()) return router.createUrlTree(['/login']);
  return auth.refreshPermissions().pipe(map(ok => ok ? true : router.createUrlTree(['/login'])));
};

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <section style="padding: 1.5rem">
      <h1>Accès indisponible</h1>
      <p>Cette page est inaccessible avec les droits actuels de votre compte ou vos droits n’ont pas pu être vérifiés.</p>
      <a routerLink="/dashboard">Revenir au tableau de bord</a>
    </section>
  `,
})
export class AccessUnavailableComponent {}
