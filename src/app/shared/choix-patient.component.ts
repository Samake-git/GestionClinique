import { Component, DestroyRef, ElementRef, inject, input, output, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { catchError, debounceTime, distinctUntilChanged, map, Observable, of, Subject, switchMap, tap } from 'rxjs';
import { PatientService } from '../service/patient.service';
import { FicheIdentiteComponent } from './fiche-identite.component';
import { resumeIdentite } from './identite';

export interface PatientChoisi {
  id: number; nom: string; prenom: string; phone?: string | null;
  numeroDossier?: string | null; sexe?: string | null; age?: number | null; ageActuel?: number | null; ageEstime?: boolean | null;
  dateNaissance?: string | null; dateNaissanceEstimee?: boolean | null;
}

/**
 * Choix d'un patient par recherche (nom, téléphone, e-mail ou nº de dossier) : seuls 8 résultats sont demandés
 * au serveur, la liste complète des patients n'est jamais chargée.
 */
@Component({
  selector: 'app-choix-patient',
  standalone: true,
  imports: [MatIconModule, FicheIdentiteComponent],
  template: `
    @if (patient(); as p) {
      <div class="choisi">
        <span class="avatar" aria-hidden="true">{{ (p.prenom[0] || '') + (p.nom[0] || '') }}</span>
        <span class="identite"><strong>{{ p.prenom }} {{ p.nom }}</strong>
          <small>{{ resume(p) }}{{ p.phone ? ' · ' + p.phone : '' }}</small></span>
        <app-fiche-identite [patientId]="p.id" [nom]="p.prenom + ' ' + p.nom" />
        @if (!verrouille()) {
          <button type="button" class="ui-button" (click)="patientChange.emit(null)">Changer</button>
        }
      </div>
    } @else {
      <label class="ui-field">{{ libelle() }}
        <span class="saisie">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input #saisie type="search" [value]="terme" (input)="chercher($any($event.target).value)" maxlength="100"
                 placeholder="Nom, téléphone ou nº de dossier" autocomplete="off" aria-controls="choix-patient-resultats">
        </span>
      </label>
      <div id="choix-patient-resultats" class="resultats" role="listbox" aria-label="Patients trouvés">
        @for (p of resultats; track p.id) {
          <div class="resultat">
            <button type="button" role="option" aria-selected="false" (click)="choisir(p)">
              <span class="avatar" aria-hidden="true">{{ (p.prenom[0] || '') + (p.nom[0] || '') }}</span>
              <span class="identite"><strong>{{ p.prenom }} {{ p.nom }}</strong>
                <small>{{ resume(p) }}{{ p.phone ? ' · ' + p.phone : '' }}</small></span>
            </button>
            <app-fiche-identite [patientId]="p.id" [nom]="p.prenom + ' ' + p.nom" />
          </div>
        }
      </div>
      <p class="etat" role="status">{{ message }}</p>
      @if (introuvable && peutCreer()) {
        <button type="button" class="ui-button primary creer" (click)="creerFiche.emit(terme.trim())">
          <mat-icon aria-hidden="true">person_add</mat-icon> Créer sa fiche</button>
      }
    }
  `,
  styles: [`
    :host { display: grid; gap: .45rem; }
    .saisie { position: relative; display: block; }
    .saisie mat-icon { position: absolute; left: .7rem; top: 50%; transform: translateY(-50%); color: var(--muted); font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .saisie input { width: 100%; padding-left: 2.3rem; }
    .resultats { display: grid; gap: .3rem; max-height: 15rem; overflow: auto; }
    .resultats:empty { display: none; }
    .resultat { display: flex; align-items: center; gap: .4rem; }
    .resultat > button { flex: 1; }
    .creer { justify-self: start; }
    .resultats button, .choisi { display: flex; align-items: center; gap: .7rem; width: 100%; padding: .55rem .7rem;
      border: 1px solid var(--line); border-radius: 12px; background: #fff; text-align: left; font: inherit; color: var(--ink); }
    .resultats button { cursor: pointer; }
    .resultats button:hover, .resultats button:focus-visible { border-color: var(--accent); background: var(--accent-soft); }
    .choisi { background: var(--accent-soft); border-color: #bfe3d9; }
    .avatar { display: grid; place-items: center; flex: none; width: 2.2rem; height: 2.2rem; border-radius: 50%;
      background: var(--accent); color: #fff; font-weight: 700; font-size: .8rem; text-transform: uppercase; }
    .identite { display: grid; flex: 1; min-width: 0; }
    .identite small { color: var(--muted); }
    .etat { margin: 0; color: var(--muted); font-size: .88rem; }
    .etat:empty { display: none; }
  `],
})
export class ChoixPatientComponent {
  private readonly patients = inject(PatientService);
  readonly patient = input<PatientChoisi | null>(null);
  readonly libelle = input('Patient');
  /** Patient imposé (ticket, modification) : on ne peut pas en changer. */
  readonly verrouille = input(false);
  /** Source de recherche ; par défaut l'annuaire des patients. */
  readonly source = input<((terme: string) => Observable<PatientChoisi[]>) | null>(null);
  readonly patientChange = output<PatientChoisi | null>();
  /** Bouton « Créer sa fiche » quand la recherche ne trouve personne (le terme saisi est transmis). */
  readonly peutCreer = input(false);
  readonly creerFiche = output<string>();
  /** Le curseur se place dans la recherche dès l'ouverture. */
  readonly focusAuto = input(false);
  @ViewChild('saisie') set champ(element: ElementRef<HTMLInputElement> | undefined) {
    if (element && this.focusAuto()) setTimeout(() => element.nativeElement.focus());
  }
  readonly resume = resumeIdentite;
  introuvable = false;

  terme = '';
  resultats: PatientChoisi[] = [];
  message = '';
  private readonly saisies = new Subject<string>();

  constructor() {
    this.saisies.pipe(
      map(t => t.trim()),
      debounceTime(300),
      distinctUntilChanged(),
      tap(t => { this.message = t.length < 2 ? '' : 'Recherche…'; this.introuvable = false; }),
      switchMap(t => t.length < 2 ? of([]) : this.rechercher(t).pipe(
        tap(r => {
          this.introuvable = !r.length;
          this.message = r.length ? '' : this.peutCreer() ? 'Aucun patient trouvé. Vérifiez l’orthographe, ou créez sa fiche s’il vient pour la première fois.'
            : 'Aucun patient trouvé. Vérifiez l’orthographe.';
        }),
        catchError(() => { this.message = 'La recherche a échoué. Réessayez.'; return of([]); }))),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(r => this.resultats = r);
  }

  chercher(valeur: string): void {
    this.terme = valeur;
    this.saisies.next(valeur);
  }

  choisir(p: PatientChoisi): void {
    this.introuvable = false;
    this.terme = '';
    this.resultats = [];
    this.message = '';
    this.saisies.next('');
    this.patientChange.emit(p);
  }

  private rechercher(terme: string): Observable<PatientChoisi[]> {
    const source = this.source();
    return source ? source(terme) : this.patients.getPatientsPage(terme, 0, 8).pipe(map(r => r.contenu));
  }
}
