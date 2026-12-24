import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { finalize, Subscription } from 'rxjs';
import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
import { ContextePatient, DocumentsMedicauxService } from '../service/documents-medicaux.service';

/** Allergies toujours visibles, visites précédentes à déplier : le médecin écrit en sachant ce qui s'est passé avant. */
@Component({
  selector: 'app-contexte-patient',
  standalone: true,
  imports: [DatePipe, MatIconModule],
  template: `
@if (chargement()) { <p class="etat" role="status">Lecture des visites précédentes…</p> }
@else if (echec()) { <p class="etat">Les visites précédentes n’ont pas pu être lues.</p> }
@else if (contexte(); as c) {
  @if (c.allergies.length) { <p class="allergies" role="alert"><mat-icon aria-hidden="true">warning</mat-icon><span><strong>Allergies :</strong> {{ c.allergies.join(', ') }}</span></p> }
  @if (c.antecedents.length) { <p class="etat"><strong>Antécédents du dossier :</strong> {{ c.antecedents.join(', ') }}</p> }
  @if (visites().length) {
    <details><summary>Visites précédentes ({{ visites().length }})</summary>
      <ol>
        @for (v of visites(); track v.id) {
          <li><strong>{{ v.date | date:'dd/MM/yyyy' }}{{ v.medecin ? ' · ' + v.medecin : '' }}</strong>
            @if (v.antecedents && v.antecedents !== 'Aucun antécédent connu') { <small>{{ v.antecedents }}</small> }<p>{{ v.note }}</p></li>
        }
      </ol></details>
  } @else if (!c.masquees) { <p class="etat">Première consultation de ce patient ici.</p> }
  @if (c.masquees) { <p class="etat"><mat-icon aria-hidden="true">lock</mat-icon> {{ c.masquees }} visite(s) d’un dossier protégé ne s’affichent pas : demandez l’accès depuis le dossier du patient.</p> }
}`,
  styles: [`
    :host { display: grid; gap: .5rem; }
    .allergies { display: flex; align-items: center; gap: .5rem; margin: 0; padding: .6rem .8rem; border-radius: 10px; background: #fde9ec; color: #8f1d2c; }
    .etat { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; margin: 0; color: var(--muted); font-size: .9rem; }
    .etat mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    details { border: 1px solid var(--line); border-radius: 10px; background: #f8fbfa; }
    summary { padding: .6rem .8rem; cursor: pointer; font-weight: 600; }
    ol { list-style: none; margin: 0; padding: 0 .8rem .8rem; display: grid; gap: .7rem; max-height: 15rem; overflow: auto; }
    li { padding-left: .7rem; border-left: 3px solid var(--accent); } li p { margin: .15rem 0 0; white-space: pre-line; } li small { display: block; color: var(--muted); }
  `],
})
export class ContextePatientComponent {
  private readonly documents = inject(DocumentsMedicauxService);
  readonly patientId = input<number | null>(null);
  /** Consultation en cours de modification : elle n'est pas « précédente ». */
  readonly sauf = input<number | null>(null);
  readonly contexte = signal<ContextePatient | null>(null);
  readonly chargement = signal(false);
  readonly echec = signal(false);
  private demande?: Subscription;

  constructor() {
    effect(() => {
      const id = this.patientId();
      untracked(() => {
        this.demande?.unsubscribe();
        this.contexte.set(null);
        this.echec.set(false);
        if (!id || estProvisoire(id)) return; // inscrit à l'instant sur ce poste : rien à lire
        this.chargement.set(true);
        this.demande = this.documents.contexte(id).pipe(finalize(() => this.chargement.set(false))).subscribe({next: c => this.contexte.set(c), error: () => this.echec.set(true)});
      });
    });
  }

  visites() { return (this.contexte()?.visites ?? []).filter(v => v.id !== this.sauf()); }
}
