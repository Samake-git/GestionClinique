import { activerTableauxEnCartes } from './shared/tableaux-en-cartes';
import { isPlatformBrowser } from '@angular/common';
import { PreparationService } from './hors-ligne/preparation.service';
import { BrouillonsService } from './hors-ligne/brouillons.service';
import { RepertoirePatientsService } from './hors-ligne/repertoire-patients.service';
import { ouverteHorsConnexion } from './service/session-web';
import { Component, effect, inject, signal, untracked, PLATFORM_ID } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { filter, map } from 'rxjs';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthService } from './service/auth.service';
import { AssistantFlottantComponent } from './assistant/assistant-flottant.component';
import { canAccess, staffNavigation } from './staff-access';
import { BandeauHorsLigneComponent } from './hors-ligne/bandeau-hors-ligne.component';
import { HorsLigneService } from './hors-ligne/hors-ligne.service';
import { EntreeMenu, LienMenu, menuDepenses, menuLaboratoire, menuMaternite, menuReeducation, MenuService } from './navigation-services';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, MatButtonModule, MatIconModule, MatListModule, MatSidenavModule, MatToolbarModule, AssistantFlottantComponent, BandeauHorsLigneComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  readonly title = 'clinic-management';
  assistantEnPleinePage(): boolean { return this.router.url.split(/[?#]/)[0] === '/assistant'; }
  readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width: 760px)').pipe(map(state => state.matches)),
    {initialValue: false});
  /** Les services riches (laboratoire, maternité) se déplient en sous-menus ; les autres restent des liens simples. */
  readonly groups: {label: string; items: EntreeMenu[]}[] = [
    {label: 'Vue d’ensemble', items: ['dashboard', 'assistant', 'retours']},
    {label: 'Parcours patient', items: ['tickets', 'patient', 'consultation', 'prescription', 'emplois']},
    {label: 'Services', items: [menuLaboratoire, 'pharmacie', 'hospitalisation', 'soins', menuMaternite, menuReeducation, 'caisse', 'assurances']},
    {label: 'Gestion', items: [menuDepenses, 'caisse/clotures', 'rapports']},
    {label: 'Administration', items: ['plateforme', 'plateforme/facturation', 'plateforme/retours', 'abonnement', 'structure', 'modes-paiement', 'utilisateurs', 'droits-acces', 'mots-de-passe', 'journal', 'departement', 'motifconsultation']},
  ].map(group => ({label: group.label, items: group.items.map(item => typeof item === 'string'
    ? {...staffNavigation.find(lien => lien.path === item)!} as LienMenu : item)}));

  /** Sous-menus dépliés : celui de la page ouverte l’est d’office, les autres au clic. */
  readonly deplies = signal(new Set<string>());

  private readonly horsLigne = inject(HorsLigneService);
  private readonly repertoire = inject(RepertoirePatientsService);
  private readonly preparation = inject(PreparationService);
  private readonly brouillons = inject(BrouillonsService);

  /** Relit d'avance, sans gêner, ce dont ce compte aura besoin si le réseau tombe. */
  private preparer(): void {
    if (!this.horsLigne.enLigne() || !this.auth.isAuthenticated()) return;
    // Le répertoire complet n'est donné qu'à l'accueil et aux médecins (même règle que le serveur).
    if (this.auth.hasPermission('ACCUEIL.CREATE') || this.auth.hasPermission('ACCUEIL.UPDATE')) void this.repertoire.actualiser();
    void this.preparation.preparer();
  }

  constructor(readonly auth: AuthService, private router: Router) {
    const plateforme = inject(PLATFORM_ID);
    // Dès la connexion, les saisies faites pendant une coupure (même la veille) partent.
    effect(() => { if (this.auth.isAuthenticated()) setTimeout(() => this.horsLigne.synchroniser(), 1500); });
    // Répertoire des patients et données du métier : gardés sur le poste (renouvelés toutes les 30 minutes) pour les coupures.
    effect(() => {
      if (!this.horsLigne.enLigne() || !this.auth.isAuthenticated()) return;
      untracked(() => { if (isPlatformBrowser(plateforme)) setTimeout(() => this.preparer(), 6000); });
    });
    if (isPlatformBrowser(plateforme)) activerTableauxEnCartes();
    if (isPlatformBrowser(plateforme)) setInterval(() => this.preparer(), 10 * 60 * 1000);
    // Session rouverte pendant une coupure : au retour du réseau, on revérifie le compte auprès du serveur.
    // Jeton expiré ou révoqué : retour à la connexion ; les saisies gardées partiront juste après.
    effect(() => {
      if (!this.horsLigne.enLigne() || !this.auth.isAuthenticated() || !ouverteHorsConnexion()) return;
      untracked(() => this.auth.refreshPermissions().subscribe(ok => {
        if (!ok && !this.auth.isAuthenticated()) void this.router.navigate(['/login'], {state: {apresCoupure: true}});
      }));
    });
    this.router.events.pipe(filter(evenement => evenement instanceof NavigationEnd)).subscribe(() => {
      this.brouillons.reperer();
      const actif = this.groups.flatMap(group => group.items).find(item => 'enfants' in item && this.dansMenu(item));
      // Seul le sous-menu de la page ouverte reste déplié, et l'entrée active est amenée sous les yeux.
      this.deplies.set(new Set(actif && 'enfants' in actif ? [actif.label] : []));
      if (isPlatformBrowser(plateforme)) setTimeout(() =>
        document.querySelector('#services-nav a.active, #services-nav .dans-menu')?.scrollIntoView({block: 'nearest'}), 80);
    });
  }

  readonly canOpen = (item: EntreeMenu): boolean => 'enfants' in item
    ? item.enfants.some(enfant => canAccess(this.auth, enfant.access))
    : canAccess(this.auth, item.access);

  sousMenu(item: EntreeMenu): MenuService | null { return 'enfants' in item ? item : null; }
  lien(item: EntreeMenu): LienMenu | null { return 'enfants' in item ? null : item; }

  estDeplie(menu: MenuService): boolean { return this.deplies().has(menu.label); }

  basculer(menu: MenuService): void {
    this.deplies.update(ouverts => {
      const suite = new Set(ouverts);
      if (suite.has(menu.label)) suite.delete(menu.label); else suite.add(menu.label);
      return suite;
    });
  }

  dansMenu(menu: MenuService): boolean {
    const chemin = this.router.url.split(/[?#]/)[0];
    return menu.racines.some(racine => chemin === '/' + racine || chemin.startsWith('/' + racine + '/'));
  }

  /** Lien actif : même page et mêmes paramètres (« ?outil=… » distingue les outils d’une même page). */
  estActif(lien: LienMenu): boolean {
    return this.router.isActive(this.router.createUrlTree(['/' + lien.path], {queryParams: lien.query ?? {}}),
      {paths: 'exact', queryParams: 'exact', fragment: 'ignored', matrixParams: 'ignored'});
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
