import { Component, effect, inject, signal } from '@angular/core';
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

  constructor(readonly auth: AuthService, private router: Router) {
    // Dès la connexion, les saisies faites pendant une coupure (même la veille) partent.
    effect(() => { if (this.auth.isAuthenticated()) setTimeout(() => this.horsLigne.synchroniser(), 1500); });
    this.router.events.pipe(filter(evenement => evenement instanceof NavigationEnd)).subscribe(() => {
      const actif = this.groups.flatMap(group => group.items).find(item => 'enfants' in item && this.dansMenu(item));
      if (actif && 'enfants' in actif) this.deplies.update(ouverts => new Set(ouverts).add(actif.label));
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
