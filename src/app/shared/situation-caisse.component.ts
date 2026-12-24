import { CommonModule } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { CaisseCentraleService, ICONES_SOURCE, Situation, SourceDu } from '../service/caisse-centrale.service';

/**
 * Bandeau « payé / à régler à la caisse » pour les services : le soignant voit ce que le patient doit encore, sans jamais
 * encaisser. Seul un compte de caisse voit le bouton qui ouvre la caisse sur ce patient.
 * <app-situation-caisse [patientId]="..." [source]="'PHARMACIE'" [sourceId]="ordonnance.id" />
 */
@Component({
  selector: 'app-situation-caisse',
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink],
  template: `
@if (situation(); as s) {
  @let dettes = concernees(s);
  @let reste = total(dettes);
  <aside class="situation" [class.regle]="reste === 0 && s.totalDu === 0" role="status">
    <mat-icon aria-hidden="true">{{ reste === 0 && s.totalDu === 0 ? 'verified' : 'point_of_sale' }}</mat-icon>
    <div class="texte">
      @if (reste === 0) {
        <strong>{{ source() ? 'Rien à régler pour ce service' : 'Rien à régler à la caisse' }}</strong>
        <small>{{ s.totalDu > 0 ? 'Il reste ' + fcfa(s.totalDu) + ' à payer à la caisse pour d’autres services.' : 'Ce patient ne doit rien pour le moment.' }}</small>
      } @else {
        <strong>À régler à la caisse : {{ fcfa(reste) }}</strong>
        <small>@for (d of dettes; track d.source + d.id) { <span class="ligne"><mat-icon aria-hidden="true">{{ icone(d.source) }}</mat-icon>{{ d.libelle }} · {{ fcfa(d.reste) }}</span> }</small>
        @if (source() && s.totalDu > reste) { <small class="autre">Il doit aussi {{ fcfa(s.totalDu - reste) }} à d’autres services.</small> }
        @if (!auth.hasPermission('CAISSE.CREATE')) { <small class="consigne">Envoyez le patient à la caisse : vous n’encaissez pas vous-même.</small> }
      }
    </div>
    @if (reste > 0 && auth.hasPermission('CAISSE.CREATE')) {
      <a class="ui-button primary" routerLink="/caisse" [queryParams]="{patient: s.patient.id}"><mat-icon aria-hidden="true">payments</mat-icon> Encaisser à la caisse</a>
    }
  </aside>
}
`,
  styles: [`
    .situation { display: flex; align-items: center; gap: .8rem; padding: .7rem .9rem; border-radius: 12px; border: 1px solid #f1d39a;
      background: #fff7e8; color: #5c3a00; margin: 0 0 1rem; }
    .situation > mat-icon { color: #b06d00; }
    .situation.regle { border-color: #b5dcd1; background: var(--accent-soft, #e6f4f0); color: #14564e; }
    .situation.regle > mat-icon { color: var(--accent, #0f766e); }
    .texte { display: grid; gap: .15rem; flex: 1; min-width: 0; }
    .texte small { font-size: .8rem; display: flex; flex-wrap: wrap; gap: .2rem .8rem; }
    .ligne { display: inline-flex; align-items: center; gap: .2rem; }
    .ligne mat-icon { font-size: .95rem; width: .95rem; height: .95rem; }
    .consigne { font-weight: 600; }
    .autre { opacity: .85; }
  `],
})
export class SituationCaisseComponent {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  readonly patientId = input<number | null | undefined>(null);
  /** Facultatif : limite l'affichage à un document précis (ordonnance, séjour, programme…). */
  readonly source = input<SourceDu | null>(null);
  readonly sourceId = input<number | null | undefined>(null);
  /** Changez cette valeur pour relire la situation (après une délivrance, un acte…). */
  readonly version = input<number>(0);
  readonly situation = signal<Situation | null>(null);

  constructor() {
    effect(() => {
      const id = this.patientId();
      this.version();
      if (!id) { this.situation.set(null); return; }
      this.caisse.situation(id).subscribe({next: s => this.situation.set(s), error: () => this.situation.set(null)});
    }, {allowSignalWrites: true});
  }

  concernees(s: Situation) {
    const source = this.source();
    const id = this.sourceId();
    return source ? s.dettes.filter(d => d.source === source && (id == null || d.id === id)) : s.dettes;
  }

  total(dettes: {reste: number}[]): number { return dettes.reduce((t, d) => t + d.reste, 0); }
  icone(source: SourceDu): string { return ICONES_SOURCE[source]; }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
}
