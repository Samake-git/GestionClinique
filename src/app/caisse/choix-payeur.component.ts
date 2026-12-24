import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, of, startWith, Subject, switchMap } from 'rxjs';
import { CaisseCentraleService, PatientCaisse } from '../service/caisse-centrale.service';
import { messageErreur } from '../shared/message-erreur';

/** Retrouver un patient qui a déjà payé, même s'il ne doit plus rien et n'est donc plus dans la file. */
@Component({
  selector: 'app-choix-payeur',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
<section class="ui-panel" aria-labelledby="titre-payeurs">
  <h2 id="titre-payeurs">Reçus d’un patient</h2>
  <p>Choisissez le patient : vous verrez tous ses reçus et vous pourrez les imprimer en une fois.</p>
  <label class="ui-field">Patient
    <input type="search" class="ui-input" maxlength="100" placeholder="Nom, téléphone ou nº de dossier" autocomplete="off" (input)="termes.next($any($event.target).value)"></label>
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  @if (patients(); as liste) {
    @if (!recherche() && liste.length) { <h3>Derniers patients passés à la caisse</h3> }
    <ul>
      @for (p of liste; track p.id) {
        <li><a [routerLink]="['/caisse/patients', p.id, 'recus']">
          <span class="avatar" aria-hidden="true">{{ initiales(p.nom) }}</span>
          <span class="identite"><strong>{{ p.nom }}</strong>
            <small>{{ p.numeroDossier ?? 'Sans nº de dossier' }}@if (p.telephone) { · {{ p.telephone }} }@if (p.age) { · {{ p.age }} }</small></span>
          <span class="voir">Voir ses reçus <mat-icon aria-hidden="true">chevron_right</mat-icon></span></a></li>
      } @empty { @if (!erreur()) { <li class="vide">{{ recherche() ? 'Aucun reçu à ce nom.' : 'Aucun reçu pour le moment.' }}</li> } }
    </ul>
  } @else if (!erreur()) { <p class="vide" role="status">Chargement…</p> }
</section>`,
  styles: [`
    section { display: grid; gap: .8rem; }
    h2 { margin: 0; }
    h3 { margin: .3rem 0 0; font-size: .9rem; color: var(--muted); }
    p { margin: 0; color: var(--muted); }
    p.ui-alerte { color: #8f2131; }
    ul { display: grid; gap: .45rem; margin: 0; padding: 0; list-style: none; }
    li a { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: .8rem; padding: .7rem .85rem; border: 1px solid var(--line); border-radius: 12px;
      background: #fff; color: var(--ink); text-decoration: none; }
    li a:hover, li a:focus-visible { border-color: var(--accent); background: var(--accent-soft); }
    .avatar { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: var(--accent-soft); color: #14564e; font-weight: 700; }
    .identite { display: grid; min-width: 0; }
    small { color: var(--muted); }
    .voir { display: flex; align-items: center; color: var(--accent); font-weight: 600; }
    .vide { padding: 1rem 0; color: var(--muted); }
    @media (max-width: 560px) { .voir { font-size: 0; } }
  `],
})
export class ChoixPayeurComponent {
  private readonly caisse = inject(CaisseCentraleService);
  readonly termes = new Subject<string>();
  readonly recherche = signal('');
  readonly patients = signal<PatientCaisse[] | null>(null);
  readonly erreur = signal('');

  constructor() {
    this.termes.pipe(debounceTime(250), startWith(''), distinctUntilChanged(), switchMap(t => {
      this.recherche.set(t.trim());
      return this.caisse.payeurs(t.trim()).pipe(catchError(e => {
        this.patients.set(null);
        this.erreur.set(e.status === 0 ? 'Hors connexion : cette recherche demande le réseau. Les reçus du jour restent dans l’onglet « Reçus et journal du jour ».'
          : messageErreur(e, 'La recherche n’a pas abouti. Réessayez.'));
        return of(null);
      }));
    }), takeUntilDestroyed()).subscribe(liste => { if (liste) { this.erreur.set(''); this.patients.set(liste); } });
  }

  initiales(nom: string): string { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]?.toUpperCase()).join(''); }
}
