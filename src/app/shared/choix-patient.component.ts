import { Component, DestroyRef, ElementRef, inject, input, output, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { catchError, debounceTime, distinctUntilChanged, from, map, Observable, of, Subject, switchMap, tap, throwError } from 'rxjs';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
import { RepertoirePatientsService } from '../hors-ligne/repertoire-patients.service';
import { PatientService } from '../service/patient.service';
import { FicheIdentiteComponent } from './fiche-identite.component';
import { resumeIdentite } from './identite';
import { messageErreur } from './message-erreur';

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
        <span class="identite"><strong data-malade>{{ p.prenom }} {{ p.nom }}</strong>
          <small>{{ resume(p) }}{{ p.phone ? ' · ' + p.phone : '' }}</small></span>
        @if (!provisoire(p.id)) { <app-fiche-identite [patientId]="p.id" [nom]="p.prenom + ' ' + p.nom" /> }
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
      @if (introuvable && nouveauHorsLigne() && !hl.enLigne()) {
        <div class="nouveau">
          <p>Première visite ? Recopiez son nom et son téléphone comme sur son ticket : au retour du réseau, sa fiche rejoindra celle de l’accueil.</p>
          <label class="ui-field">Prénom et nom<input #nomComplet [value]="terme" maxlength="120" autocomplete="off" placeholder="Ex. Awa DIARRA"></label>
          <label class="ui-field">Téléphone<input #tel type="tel" maxlength="30" autocomplete="off" placeholder="Ex. 70 00 00 00" (keydown.enter)="$event.preventDefault(); inscrire(nomComplet.value, tel.value)"></label>
          @if (erreurNouveau) { <p class="ui-alerte" role="alert">{{ erreurNouveau }}</p> }
          <button type="button" class="ui-button primary" (click)="inscrire(nomComplet.value, tel.value)">
            <mat-icon aria-hidden="true">person_add</mat-icon> Continuer avec ce patient</button>
        </div>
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
    .nouveau { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .7rem; padding: .85rem; border: 1px solid #c7e6dc; border-radius: 12px; background: var(--accent-soft); }
    .nouveau p { grid-column: 1 / -1; margin: 0; font-size: .88rem; }
    .nouveau button { justify-self: start; grid-column: 1 / -1; }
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
  private readonly repertoire = inject(RepertoirePatientsService);
  readonly hl = inject(HorsLigneService);
  readonly provisoire = estProvisoire;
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
  /** Pendant une coupure, un patient inconnu de ce poste s'inscrit ici avec son nom et son téléphone. */
  readonly nouveauHorsLigne = input(false);
  erreurNouveau = '';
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
      tap(t => { this.message = t.length < 2 ? '' : 'Recherche…'; this.introuvable = false; this.erreurNouveau = ''; }),
      switchMap(t => t.length < 2 ? of([]) : this.rechercher(t).pipe(
        tap(r => {
          this.introuvable = !r.length;
          this.message = r.length ? '' : !this.hl.enLigne() && !this.repertoire.recuLe() ? 'Hors connexion : la recherche de patients n’est pas disponible sur ce poste.'
            : this.peutCreer() ? 'Aucun patient trouvé. Vérifiez l’orthographe, ou créez sa fiche s’il vient pour la première fois.'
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

  inscrire(nomComplet: string, tel: string): void {
    const nom = nomComplet.trim().replace(/\s+/g, ' ');
    this.erreurNouveau = nom.split(' ').length < 2 ? 'Indiquez le prénom et le nom.' : tel.replace(/\D/g, '').length < 6 ? 'Indiquez le numéro de téléphone.' : '';
    if (this.erreurNouveau) return;
    this.patients.inscrireRapide(nom, tel.trim()).subscribe({
      next: p => this.choisir(p as PatientChoisi),
      error: e => this.erreurNouveau = messageErreur(e, 'Le patient n’a pas été gardé. Réessayez.'),
    });
  }

  private rechercher(terme: string): Observable<PatientChoisi[]> {
    const source = this.source();
    if (source) return source(terme);
    // Coupure : la recherche continue dans le répertoire gardé sur ce poste.
    const local = () => from(this.repertoire.chercher(terme, 8)) as Observable<PatientChoisi[]>;
    return !this.hl.enLigne() ? local() : this.patients.getPatientsPage(terme, 0, 8).pipe(map(r => r.contenu as PatientChoisi[]),
      catchError(e => e.status === 0 ? local() : throwError(() => e)));
  }
}
