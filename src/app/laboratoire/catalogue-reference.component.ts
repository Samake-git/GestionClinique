import { Component, effect, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize, forkJoin } from 'rxjs';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { ExamenCatalogue, LaboratoireService, libelleReference, ReferenceLaboratoire } from '../service/laboratoire.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';

/** Ajout d’examens depuis le catalogue de référence Keneyaso (LOINC, normes par sexe, âge et grossesse). */
@Component({
  selector: 'app-catalogue-reference',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent],
  templateUrl: './catalogue-reference.component.html',
  styleUrl: './catalogue-reference.component.css',
})
export class CatalogueReferenceComponent {
  readonly ouvert = input(false);
  readonly fermee = output<void>();
  readonly importe = output<void>();
  private readonly labo = inject(LaboratoireService);
  private readonly typesService = inject(TypeAnalyseService);
  private readonly confirmation = inject(ConfirmationService);
  readonly libelleReference = libelleReference;

  version = '';
  examens: ExamenCatalogue[] = [];
  types: TypeAnalyse[] = [];
  recherche = '';
  discipline = '';
  choisis = new Map<string, number | null>();
  detail: string | null = null;
  chargement = false;
  envoi = false;
  erreur = '';
  message = '';
  liaisonType: number | null = null;
  liaisonCode = '';

  constructor() {
    effect(() => { if (this.ouvert()) this.charger(); });
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    forkJoin({catalogue: this.labo.catalogueReference(), types: this.typesService.getAllTypeAnalyses()})
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({catalogue, types}) => {
          this.version = catalogue.version;
          this.examens = catalogue.examens;
          this.types = types;
        },
        error: () => this.erreur = 'Impossible de charger le catalogue de référence.',
      });
  }

  get disciplines(): string[] {
    return [...new Set(this.examens.map(e => e.discipline))];
  }

  get groupes(): {discipline: string; examens: ExamenCatalogue[]}[] {
    const motif = this.recherche.trim().toLocaleLowerCase('fr');
    const visibles = this.examens.filter(e => (!this.discipline || e.discipline === this.discipline)
      && (!motif || (e.nom + ' ' + e.code + ' ' + e.parametres.join(' ') + ' ' + (e.loinc ?? '')).toLocaleLowerCase('fr').includes(motif)));
    return this.disciplines.map(discipline => ({discipline, examens: visibles.filter(e => e.discipline === discipline)}))
      .filter(groupe => groupe.examens.length);
  }

  basculer(examen: ExamenCatalogue): void {
    if (examen.typeId) return;
    if (this.choisis.has(examen.code)) this.choisis.delete(examen.code);
    else this.choisis.set(examen.code, null);
  }

  get choixValides(): boolean {
    return this.choisis.size > 0 && [...this.choisis.values()].every(prix => prix !== null && prix >= 0 && Number.isInteger(prix));
  }

  normes(examen: ExamenCatalogue): {parametre: string; references: ReferenceLaboratoire[]}[] {
    return examen.parametres.map(parametre => ({parametre, references: examen.references.filter(r => r.parametre === parametre)}));
  }

  critere(reference: ReferenceLaboratoire): string {
    return reference.contexte || 'Tous les patients';
  }

  importer(): void {
    if (!this.choixValides || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.message = '';
    const examens = [...this.choisis.entries()].map(([code, prix]) => ({code, prix: prix ?? 0}));
    this.labo.importerCatalogue(examens).pipe(finalize(() => this.envoi = false)).subscribe({
      next: crees => {
        this.message = `${crees.length} examen(s) ajouté(s) à votre catalogue avec leurs normes. Le biologiste peut les ajuster dans « Valeurs de référence ».`;
        this.choisis.clear();
        this.importe.emit();
        this.charger();
      },
      error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’ajouter ces examens.',
    });
  }

  get typesSansCatalogue(): TypeAnalyse[] {
    return this.types.filter(type => !type.codeCatalogue);
  }

  get examensLibres(): ExamenCatalogue[] {
    return this.examens.filter(examen => !examen.typeId);
  }

  relier(): void {
    const type = this.types.find(t => t.id === this.liaisonType);
    const examen = this.examens.find(e => e.code === this.liaisonCode);
    if (!type || !examen || this.envoi) return;
    this.confirmation.confirmer({
      titre: 'Appliquer les normes du catalogue',
      texte: `Les valeurs de référence actuelles de « ${type.nom} » seront remplacées par celles de « ${examen.nom} » `
        + `(${examen.parametres.length} paramètres). Le nom et le tarif de l’examen ne changent pas.`,
      bouton: 'Appliquer', icone: 'library_add',
    }).subscribe(ok => {
      if (!ok) return;
      this.envoi = true;
      this.erreur = '';
      this.message = '';
      this.labo.appliquerCatalogue(type.id, examen.code).pipe(finalize(() => this.envoi = false)).subscribe({
        next: () => {
          this.message = `« ${type.nom} » utilise désormais les normes de « ${examen.nom} ».`;
          this.liaisonType = null;
          this.liaisonCode = '';
          this.importe.emit();
          this.charger();
        },
        error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’appliquer ces normes.',
      });
    });
  }

  fermer(): void {
    if (this.envoi) return;
    this.message = '';
    this.erreur = '';
    this.fermee.emit();
  }
}
