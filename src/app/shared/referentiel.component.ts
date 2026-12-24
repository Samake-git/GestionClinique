import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize, Observable } from 'rxjs';
import { ConfirmationService } from './confirmation.service';
import { ModaleComponent } from './modale.component';
import { TablePagesComponent } from './table-pages.component';
import { GuideComponent } from './guide.component';
import { messageErreur } from './message-erreur';

export interface ChampReferentiel {
  cle: string;
  libelle: string;
  type?: 'texte' | 'nombre' | 'zone' | 'montant';
  requis?: boolean;
  placeholder?: string;
  maxLength?: number;
  /** Affiché comme colonne du tableau (par défaut : oui). */
  colonne?: boolean;
  /** Valeurs connues proposées à la saisie (liste de suggestions, la saisie libre reste possible). */
  suggestions?: () => string[];
}

/** Opérations d'un référentiel ; une opération absente masque le bouton correspondant. */
export interface ConfigReferentiel<T extends {id?: number}> {
  titre: string;
  description: string;
  /** Nom d'un élément, au singulier, avec son article : « le département ». */
  element: string;
  /** Pour les boutons : « Nouveau département ». */
  nouveau: string;
  icone: string;
  /** Clé du guide de la page (bouton « Guide »). */
  guide?: string;
  /** Champ qui ne peut pas se répéter (ex. le nom d'un motif) : un doublon est refusé avant l'envoi. */
  unique?: string;
  champs: ChampReferentiel[];
  lister: () => Observable<T[]>;
  creer?: (valeur: Partial<T>) => Observable<unknown>;
  modifier?: (id: number, valeur: Partial<T>) => Observable<unknown>;
  supprimer?: (id: number) => Observable<unknown>;
}

/**
 * Écran de liste de référence (départements, motifs, catégories…) : recherche, tableau paginé,
 * création et modification en fenêtre modale, suppression après confirmation.
 */
@Component({
  selector: 'app-referentiel',
  standalone: true,
  imports: [DecimalPipe, ReactiveFormsModule, MatIconModule, ModaleComponent, TablePagesComponent, GuideComponent],
  template: `
    @let c = config();
    <main class="ui-page">
      <header class="ui-heading">
        <div><h1>{{ c.titre }}</h1><p>{{ c.description }}</p></div>
        @if (c.creer) {
          <button class="ui-button primary" type="button" (click)="ouvrir(null)">
            <mat-icon aria-hidden="true">add</mat-icon> {{ c.nouveau }}</button>
        }
        @if (c.guide) { <app-guide [cle]="c.guide" /> }
      </header>
      <section class="ui-panel" [attr.aria-label]="c.titre">
        <div class="ui-toolbar">
          <label class="ui-field">Rechercher
            <input class="ui-input" type="search" #filtre (input)="recherche.set(filtre.value)" [placeholder]="placeholderRecherche()">
          </label>
        </div>
        @if (chargement()) { <p role="status">Chargement…</p> }
        @if (erreur()) {
          <p class="ui-alerte" role="alert">Impossible de charger la liste.
            <button class="ui-button" type="button" (click)="charger()">Réessayer</button></p>
        }
        @if (!chargement() && !erreur()) {
          <app-table-pages #pagination [items]="visibles()" [filterKey]="recherche()" [size]="25" [label]="c.titre"
            [emptyLabel]="recherche() ? 'Aucun résultat pour « ' + recherche() + ' ».' : 'Aucun élément pour le moment.'">
            <table>
              <thead><tr>
                @for (champ of colonnes(); track champ.cle) { <th scope="col">{{ champ.libelle }}</th> }
                @if (c.modifier || c.supprimer) { <th scope="col" class="actions">Actions</th> }
              </tr></thead>
              <tbody>
                @for (ligne of pagination.rows; track ligne.id) {
                  <tr>
                    @for (champ of colonnes(); track champ.cle; let premier = $first) {
                      <td [class.principal]="premier">
                        @if (champ.type === 'montant') { {{ $any(ligne)[champ.cle] | number:'1.0-0':'fr' }} FCFA }
                        @else { {{ $any(ligne)[champ.cle] || '—' }} }
                      </td>
                    }
                    @if (c.modifier || c.supprimer) {
                      <td class="actions"><div class="table-actions">
                        @if (c.modifier) {
                          <button class="ui-button ui-icone" type="button" title="Modifier" (click)="ouvrir(ligne)"
                                  [attr.aria-label]="'Modifier ' + libelleDe(ligne)"><mat-icon aria-hidden="true">edit</mat-icon></button>
                        }
                        @if (c.supprimer) {
                          <button class="ui-button ui-icone danger" type="button" title="Supprimer" (click)="supprimer(ligne)"
                                  [disabled]="suppression() !== null" [attr.aria-label]="'Supprimer ' + libelleDe(ligne)">
                            <mat-icon aria-hidden="true">delete_outline</mat-icon></button>
                        }
                      </div></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </app-table-pages>
        }
      </section>
    </main>

    <app-modale [ouverte]="modale()" [titre]="selection() ? 'Modifier ' + c.element : c.nouveau" [icone]="c.icone"
      [occupee]="enregistrement()" (fermee)="fermer()">
      @if (formulaire(); as f) {
        <form id="form-referentiel" class="ui-grille" [formGroup]="f" (ngSubmit)="enregistrer()">
          @for (champ of c.champs; track champ.cle) {
            <label class="ui-field" [class.large]="champ.type === 'zone' || c.champs.length === 1">{{ champ.libelle }}
              @if (champ.type === 'zone') {
                <textarea [formControlName]="champ.cle" [attr.maxlength]="champ.maxLength || 1000" [placeholder]="champ.placeholder || ''"></textarea>
              } @else {
                <input [formControlName]="champ.cle" [type]="champ.type === 'nombre' || champ.type === 'montant' ? 'number' : 'text'"
                       [attr.min]="champ.type === 'nombre' || champ.type === 'montant' ? 0 : null"
                       [attr.inputmode]="champ.type === 'montant' ? 'numeric' : null"
                       [attr.maxlength]="champ.type === 'nombre' || champ.type === 'montant' ? null : (champ.maxLength || 255)"
                       [attr.list]="champ.suggestions ? 'suggestions-' + champ.cle : null" [attr.autocomplete]="champ.suggestions ? 'off' : null"
                       [placeholder]="champ.placeholder || ''">
                @if (champ.suggestions) {
                  <datalist [id]="'suggestions-' + champ.cle">
                    @for (suggestion of champ.suggestions(); track suggestion) { <option [value]="suggestion"></option> }
                  </datalist>
                }
              }
              @if (f.controls[champ.cle].invalid && f.controls[champ.cle].touched) {
                <small class="erreur">{{ champ.type === 'nombre' || champ.type === 'montant' ? 'Indiquez un nombre positif.' : 'Ce champ est requis.' }}</small>
              }
            </label>
          }
        </form>
      }
      @if (erreurFormulaire()) { <p class="ui-alerte" role="alert">{{ erreurFormulaire() }}</p> }
      <ng-container actions>
        <button class="ui-button" type="button" (click)="fermer()" [disabled]="enregistrement()">Annuler</button>
        <button class="ui-button primary" type="submit" form="form-referentiel" [disabled]="enregistrement()">
          {{ enregistrement() ? 'Enregistrement…' : selection() ? 'Enregistrer les modifications' : 'Ajouter' }}</button>
      </ng-container>
    </app-modale>
  `,
  styles: [`
    td.principal { font-weight: 650; }
    .actions { width: 1%; white-space: nowrap; }
  `],
})
export class ReferentielComponent<T extends {id?: number}> implements OnInit {
  private readonly confirmations = inject(ConfirmationService);
  private readonly snackBar = inject(MatSnackBar);
  readonly config = input.required<ConfigReferentiel<T>>();

  readonly elements = signal<T[]>([]);
  readonly recherche = signal('');
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly modale = signal(false);
  readonly selection = signal<T | null>(null);
  readonly formulaire = signal<FormGroup<Record<string, FormControl>> | null>(null);
  readonly enregistrement = signal(false);
  readonly suppression = signal<number | null>(null);
  readonly erreurFormulaire = signal('');

  readonly colonnes = computed(() => this.config().champs.filter(c => c.colonne !== false));
  readonly placeholderRecherche = computed(() => this.colonnes().slice(0, 2).map(c => c.libelle).join(' ou '));
  readonly visibles = computed(() => {
    const terme = this.recherche().trim().toLocaleLowerCase('fr');
    if (!terme) return this.elements();
    const cles = this.config().champs.map(c => c.cle);
    return this.elements().filter(e => cles.map(k => (e as Record<string, unknown>)[k] ?? '').join(' ')
      .toLocaleLowerCase('fr').includes(terme));
  });

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.config().lister().pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: liste => this.elements.set([...liste].sort((a, b) => (b.id ?? 0) - (a.id ?? 0))),
      error: () => this.erreur.set(true),
    });
  }

  libelleDe(ligne: T): string {
    const premier = this.config().champs[0];
    return `${this.config().element} ${String((ligne as Record<string, unknown>)[premier.cle] ?? '')}`.trim();
  }

  ouvrir(ligne: T | null): void {
    const controles: Record<string, FormControl> = {};
    for (const champ of this.config().champs) {
      const numerique = champ.type === 'nombre' || champ.type === 'montant';
      const validateurs: ValidatorFn[] = [];
      if (champ.requis) validateurs.push(Validators.required);
      if (numerique) validateurs.push(Validators.min(0));
      const valeur = ligne ? (ligne as Record<string, unknown>)[champ.cle] : null;
      controles[champ.cle] = new FormControl(valeur ?? (numerique ? null : ''), validateurs);
    }
    this.formulaire.set(new FormGroup(controles));
    this.selection.set(ligne);
    this.erreurFormulaire.set('');
    this.modale.set(true);
  }

  fermer(): void { if (!this.enregistrement()) this.modale.set(false); }

  enregistrer(): void {
    const f = this.formulaire();
    const c = this.config();
    if (!f || this.enregistrement()) return;
    if (f.invalid) {
      f.markAllAsTouched();
      this.erreurFormulaire.set('Vérifiez les champs signalés.');
      return;
    }
    const valeur = {...(this.selection() ?? {}), ...f.getRawValue()} as Partial<T>;
    for (const champ of c.champs) {
      const v = (valeur as Record<string, unknown>)[champ.cle];
      if (typeof v === 'string') (valeur as Record<string, unknown>)[champ.cle] = v.trim();
    }
    const selection = this.selection();
    if (c.unique) {
      const cle = c.unique, normal = (v: unknown) => String(v ?? '').trim().toLocaleLowerCase('fr');
      const nouveau = normal((valeur as unknown as Record<string, unknown>)[cle]);
      // Deux fiches anciennes peuvent déjà porter le même nom : on bloque seulement un nom qu'on vient de saisir.
      const ancien = normal((selection as unknown as Record<string, unknown> | null)?.[cle]);
      if (nouveau && nouveau !== ancien && this.elements().some(e => e.id !== selection?.id && normal((e as unknown as Record<string, unknown>)[cle]) === nouveau)) {
        this.erreurFormulaire.set(`Ce nom existe déjà : modifiez ${c.element} existant plutôt que d’en créer un second.`);
        return;
      }
    }
    const requete = selection?.id != null ? c.modifier?.(selection.id, valeur) : c.creer?.(valeur);
    if (!requete) return;
    this.erreurFormulaire.set('');
    this.enregistrement.set(true);
    requete.pipe(finalize(() => this.enregistrement.set(false))).subscribe({
      next: () => {
        this.modale.set(false);
        this.snackBar.open(selection ? 'Modifications enregistrées.' : 'Ajout enregistré.', 'Fermer', {duration: 3000});
        this.charger();
      },
      error: e => this.erreurFormulaire.set(messageErreur(e, 'L’enregistrement a échoué. Réessayez.')),
    });
  }

  supprimer(ligne: T): void {
    const c = this.config();
    if (ligne.id == null || !c.supprimer || this.suppression() !== null) return;
    const id = ligne.id;
    this.confirmations.confirmer({
      titre: `Supprimer ${this.libelleDe(ligne)} ?`, bouton: 'Supprimer', danger: true,
      texte: 'Cette suppression est définitive.',
    }).subscribe(ok => {
      if (!ok) return;
      this.suppression.set(id);
      c.supprimer!(id).pipe(finalize(() => this.suppression.set(null))).subscribe({
        next: () => { this.snackBar.open('Suppression effectuée.', 'Fermer', {duration: 3000}); this.charger(); },
        error: e => this.snackBar.open(messageErreur(e, 'Suppression impossible : l’élément est peut-être encore utilisé.'), 'Fermer', {duration: 5000}),
      });
    });
  }
}
