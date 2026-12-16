import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { jetonWeb } from '../service/session-web';
import { Component, inject, OnInit, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ACTIONS_JOURNAL, LigneJournal, ROLES_JOURNAL } from '../shared/historique.component';

interface PageJournal { lignes: LigneJournal[]; total: number; page: number; pages: number; }

/** Direction : tout le journal d'activité de l'établissement, le plus récent d'abord. */
@Component({
  selector: 'app-journal',
  standalone: true,
  imports: [MatIconModule, DatePipe],
  template: `
<main class="ui-page">
  <header class="page-header">
    <div><h1>Journal d’activité</h1>
      <p>Qui a créé ou modifié une fiche patient, un ticket, un mot de passe, et quand. Les lignes ne peuvent être ni modifiées ni effacées.</p></div>
  </header>
  <nav class="filtres" aria-label="Filtrer le journal">
    @for (f of filtres; track f.code) {
      <button type="button" class="ui-button" [class.primary]="objet === f.code" (click)="filtrer(f.code)">{{ f.libelle }}</button>
    }
  </nav>
  <section class="ui-panel">
    @if (!page()) { <p role="status">Chargement…</p> }
    @else if (!page()!.lignes.length) { <p>Aucune action enregistrée.</p> }
    @else {
      <table>
        <thead><tr><th>Quand</th><th>Qui</th><th>Fiche</th><th>Action</th><th>Détail</th></tr></thead>
        <tbody>
          @for (l of page()!.lignes; track l.id) {
            <tr>
              <td class="quand">{{ l.quand | date:'dd/MM/yyyy HH:mm' }}</td>
              <td>{{ l.auteur || 'Système' }}@if (l.role) { <br><small>{{ role(l.role) }}</small> }</td>
              <td>{{ fiche(l) }}</td>
              <td><span class="action"><mat-icon aria-hidden="true">{{ action(l.action).icone }}</mat-icon>{{ action(l.action).libelle }}</span></td>
              <td class="detail">{{ l.detail }}</td>
            </tr>
          }
        </tbody>
      </table>
      <div class="pages">
        <button type="button" class="ui-button" [disabled]="page()!.page === 0" (click)="aller(page()!.page - 1)">Plus récents</button>
        <span>Page {{ page()!.page + 1 }} / {{ page()!.pages || 1 }} · {{ page()!.total }} action(s)</span>
        <button type="button" class="ui-button" [disabled]="page()!.page + 1 >= page()!.pages" (click)="aller(page()!.page + 1)">Plus anciens</button>
      </div>
    }
  </section>
</main>`,
  styles: [`
    .filtres { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 1rem; }
    .ui-panel { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: .55rem .5rem; border-bottom: 1px solid var(--line, #e3ebe8); vertical-align: top; }
    th { font-size: .82rem; color: var(--muted, #5d6f6b); text-transform: uppercase; letter-spacing: .03em; }
    .quand { white-space: nowrap; }
    small { color: var(--muted, #5d6f6b); }
    .action { display: inline-flex; align-items: center; gap: .3rem; white-space: nowrap; }
    .action mat-icon { font-size: 18px; width: 18px; height: 18px; color: var(--accent, #0f766e); }
    .detail { max-width: 32rem; overflow-wrap: anywhere; }
    .pages { display: flex; justify-content: space-between; align-items: center; gap: .6rem; padding-top: .8rem; flex-wrap: wrap; }
  `],
})
export class JournalComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly filtres = [{code: '', libelle: 'Tout'}, {code: 'PATIENT', libelle: 'Patients'}, {code: 'TICKET', libelle: 'Tickets'},
    {code: 'COMPTE', libelle: 'Comptes et mots de passe'}];
  readonly page = signal<PageJournal | null>(null);
  objet = '';

  ngOnInit(): void { this.aller(0); }

  filtrer(objet: string): void { this.objet = objet; this.aller(0); }

  aller(n: number): void {
    this.page.set(null);
    const params: Record<string, string> = {page: String(n)};
    if (this.objet) params['objet'] = this.objet;
    this.http.get<PageJournal>('/api/journal', {params, headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({
      next: p => this.page.set(p),
      error: () => this.page.set({lignes: [], total: 0, page: 0, pages: 0}),
    });
  }

  fiche(l: LigneJournal): string {
    return l.objet === 'PATIENT' ? `Patient nº ${l.objetId}` : l.objet === 'TICKET' ? `Ticket nº ${l.objetId}` : `Compte nº ${l.objetId}`;
  }
  action(code: string) { return ACTIONS_JOURNAL[code] ?? {libelle: code, icone: 'radio_button_checked'}; }
  role(code: string) { return ROLES_JOURNAL[code] ?? code; }
}
