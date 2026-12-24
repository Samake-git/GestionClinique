import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { HorsLigneService } from './hors-ligne.service';

/** Pendant une coupure, le ticket fait sur un autre poste n'arrive pas ici : quoi faire quand le patient, lui, est là. */
@Component({
  selector: 'app-autre-poste',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
@if (!hl.enLigne()) {
  <p class="ui-info no-print" role="note"><mat-icon aria-hidden="true">devices</mat-icon>
    <span><b>Un ticket fait sur un autre poste n’apparaît pas ici pendant la coupure.</b>
      @if (auth.hasPermission('ACCUEIL.CREATE')) { Refaites-le sur ce poste avec le même patient et le même motif : au retour du réseau, il ne comptera qu’une fois. }
      @else if (auth.hasPermission('CONSULTATIONS.CREATE')) { Ouvrez une <a routerLink="/consultation">nouvelle consultation</a> et cherchez le patient par son nom : au retour du réseau, elle rejoindra son ticket. }
      @else { Notez sur papier, puis saisissez au retour du réseau. }</span></p>
}`,
  styles: [`
    p { display: flex; gap: .6rem; margin-bottom: 1rem; font-size: .9rem; }
    mat-icon { flex: none; }
    a { font-weight: 700; color: inherit; }
  `],
})
export class AutrePosteComponent {
  readonly hl = inject(HorsLigneService);
  readonly auth = inject(AuthService);
}
