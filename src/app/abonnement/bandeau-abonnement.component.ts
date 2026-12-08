import { ApiAbonnement } from './api-abonnement.service';
import { Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { EtatPersonnel } from './abonnement.models';

/** Bandeau d’échéance affiché au personnel quand l’abonnement approche de son terme ou a expiré. */
@Component({
  selector: 'app-bandeau-abonnement',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
    @if (etat?.message; as message) {
      <aside class="bandeau" [attr.data-etat]="etat!.etat" role="note">
        <mat-icon aria-hidden="true">{{ etat!.etat === 'A_RENOUVELER' ? 'schedule' : 'info' }}</mat-icon>
        <span>{{ message }}
          @if (!admin && etat!.etat !== 'A_RENOUVELER') { Prévenez l’administrateur de votre structure. }</span>
        @if (admin) { <a class="ui-button" routerLink="/abonnement">Mon abonnement</a> }
      </aside>
    }
  `,
  styles: [`
    .bandeau { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem; padding: .8rem 1rem; border-radius: 12px; border: 1px solid #f3d49b; background: #fff6e6; color: #6b4300; font-weight: 600; }
    .bandeau span { flex: 1 1 16rem; }
    .bandeau[data-etat='EXPIRE'], .bandeau[data-etat='SUSPENDU'] { border-color: #f2bcc4; background: #fdeef0; color: #7d1f2d; }
    .bandeau[data-etat='SANS_MODULE'] { border-color: #bfe3d8; background: #eaf6f3; color: #134a42; }
  `],
})
export class BandeauAbonnementComponent implements OnInit {
  private readonly http = inject(ApiAbonnement);
  readonly admin = inject(AuthService).isUserAdmin();
  etat?: EtatPersonnel;

  ngOnInit(): void {
    this.http.get<EtatPersonnel>('/api/abonnement/etat').subscribe({next: etat => this.etat = etat, error: () => {}});
  }
}
