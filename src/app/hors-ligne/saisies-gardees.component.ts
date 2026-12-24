import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { HorsLigneService } from './hors-ligne.service';
import { chemin, contenuDe } from './regles-hors-ligne';

/** Sur une fiche : ce qui y a été saisi pendant la coupure et n'est pas encore parti, pour ne pas le refaire. */
@Component({
  selector: 'app-saisies-gardees',
  standalone: true,
  imports: [DatePipe, MatIconModule],
  template: `
@if (lignes().length) {
  <section class="gardees no-print" aria-label="Saisies gardées sur ce poste">
    <strong><mat-icon aria-hidden="true">cloud_upload</mat-icon>Gardé sur ce poste, envoyé dès le retour du réseau</strong>
    <ul>@for (l of lignes(); track l.cle) {
      <li [class.refusee]="l.refusee"><time>{{ l.le | date:'HH:mm' }}</time><span><b>{{ l.libelle }}</b>{{ l.texte ? ' · ' + l.texte : '' }}
        @if (l.erreur) { <em>Refusée : {{ l.erreur }}</em> }</span></li>
    }</ul>
  </section>
}`,
  styles: [`
    .gardees { display: grid; gap: .4rem; margin-bottom: 1rem; padding: .75rem 1rem; border: 1px solid #fcd34d; border-radius: 12px; background: #fffbeb; color: #5b3d07; }
    strong { display: flex; align-items: center; gap: .4rem; }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: .25rem; font-size: .92rem; }
    li { display: flex; gap: .6rem; }
    time { font-weight: 700; font-variant-numeric: tabular-nums; }
    .refusee, em { color: #9f1d1d; font-style: normal; }
    em { display: block; }
  `],
})
export class SaisiesGardeesComponent {
  private readonly hl = inject(HorsLigneService);
  /** Début d'adresse des saisies de cette fiche. */
  readonly racines = input.required<string[]>();
  readonly lignes = computed(() => this.hl.saisies().filter(s => this.racines().some(r => chemin(s.url).startsWith(r)))
    .map(s => ({cle: s.cle, le: s.saisiLe, libelle: s.libelle, texte: contenuDe(s).join(' · '), refusee: s.etat === 'REFUSEE', erreur: s.erreur})));
}
