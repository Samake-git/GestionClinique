import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { map } from 'rxjs';
import { Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { LoginComponent } from './login/login.component';
import { AuthService } from './service/auth.service';
import { canAccess, staffNavigation } from './staff-access';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, MatButtonModule, MatIconModule, MatListModule, MatSidenavModule, MatToolbarModule, LoginComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  readonly title = 'clinic-management';
  readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width: 760px)').pipe(map(state => state.matches)),
    {initialValue: false});
  readonly groups = [
    {label: 'Vue d’ensemble', paths: ['dashboard']},
    {label: 'Parcours patient', paths: ['tickets', 'patient', 'consultation', 'prescription', 'emplois']},
    {label: 'Services', paths: ['laboratoire', 'analyse', 'resultatExamen', 'pharmacie', 'hospitalisation', 'soins', 'maternite', 'reeducation', 'caisse', 'assurances']},
    {label: 'Administration', paths: ['plateforme', 'plateforme/facturation', 'abonnement', 'structure', 'utilisateurs', 'droits-acces', 'departement', 'motifconsultation', 'categorie', 'typeAnalyse']},
  ].map(group => ({label: group.label, items: group.paths.map(path => staffNavigation.find(item => item.path === path)!)}));

  constructor(readonly auth: AuthService, private router: Router) {}

  readonly canOpen = (item: typeof staffNavigation[number]): boolean => canAccess(this.auth, item.access);

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
