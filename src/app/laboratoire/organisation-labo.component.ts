import { DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize, forkJoin } from 'rxjs';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { BilanLabo, duree, LaboratoireService, SuggestionBilan } from '../service/laboratoire.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';

interface LigneDelai { type: TypeAnalyse; routine: number | null; urgence: number | null; unite: 'min' | 'h'; }

/** Réglages du laboratoire : bilans prescrits en un clic et délais de rendu cibles par examen. */
@Component({
  selector: 'app-organisation-labo',
  standalone: true,
  imports: [DecimalPipe, FormsModule, MatIconModule, ModaleComponent],
  templateUrl: './organisation-labo.component.html',
  styleUrl: './organisation-labo.component.css',
})
export class OrganisationLaboComponent {
  readonly ouvert = input(false);
  readonly fermee = output<void>();
  private readonly labo = inject(LaboratoireService);
  private readonly typesService = inject(TypeAnalyseService);
  private readonly confirmation = inject(ConfirmationService);
  readonly duree = duree;

  onglet: 'bilans' | 'delais' = 'bilans';
  bilans: BilanLabo[] = [];
  suggestions: SuggestionBilan[] = [];
  types: TypeAnalyse[] = [];
  delais: LigneDelai[] = [];
  edition: {id?: number; nom: string; typeIds: Set<number>; actif: boolean} | null = null;
  chargement = false;
  envoi = false;
  erreur = '';
  message = '';

  constructor() {
    effect(() => { if (this.ouvert()) this.charger(); });
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    forkJoin({bilans: this.labo.bilans(), suggestions: this.labo.suggestionsBilans(), types: this.typesService.getAllTypeAnalyses()})
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({bilans, suggestions, types}) => {
          this.bilans = bilans;
          this.suggestions = suggestions.filter(s => !s.importe);
          this.types = [...types].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
          this.delais = this.types.map(type => this.ligne(type));
        },
        error: () => this.erreur = 'Impossible de charger les réglages du laboratoire.',
      });
  }

  /** Affiche les délais en heures quand ils tombent juste, sinon en minutes. */
  private ligne(type: TypeAnalyse): LigneDelai {
    const routine = type.delaiRoutine ?? 1440, urgence = type.delaiUrgence ?? 120;
    const heures = routine % 60 === 0 && urgence % 60 === 0;
    return {type, unite: heures ? 'h' : 'min', routine: heures ? routine / 60 : routine, urgence: heures ? urgence / 60 : urgence};
  }

  nouveauBilan(): void {
    this.edition = {nom: '', typeIds: new Set(), actif: true};
    this.message = '';
    this.erreur = '';
  }

  modifier(bilan: BilanLabo): void {
    this.edition = {id: bilan.id, nom: bilan.nom, typeIds: new Set(bilan.examens.map(e => e.typeId)), actif: bilan.actif};
    this.message = '';
    this.erreur = '';
  }

  basculer(typeId: number): void {
    if (!this.edition) return;
    if (this.edition.typeIds.has(typeId)) this.edition.typeIds.delete(typeId);
    else this.edition.typeIds.add(typeId);
  }

  get totalEdition(): number {
    return this.types.filter(t => this.edition?.typeIds.has(t.id)).reduce((s, t) => s + Math.round(t.prix), 0);
  }

  enregistrer(): void {
    const edition = this.edition;
    if (!edition || this.envoi || edition.nom.trim().length < 2 || edition.typeIds.size < 2) return;
    this.envoi = true;
    this.erreur = '';
    this.labo.enregistrerBilan({nom: edition.nom.trim(), typeIds: [...edition.typeIds], actif: edition.actif}, edition.id)
      .pipe(finalize(() => this.envoi = false)).subscribe({
        next: bilan => {
          this.message = `Bilan « ${bilan.nom} » enregistré.`;
          this.edition = null;
          this.charger();
        },
        error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’enregistrer le bilan.',
      });
  }

  supprimer(bilan: BilanLabo): void {
    this.confirmation.confirmer({titre: 'Supprimer le bilan', texte: `« ${bilan.nom} » ne sera plus proposé à la prescription. `
      + 'Les demandes déjà prescrites ne changent pas.', bouton: 'Supprimer', icone: 'delete', danger: true}).subscribe(ok => {
      if (!ok) return;
      this.envoi = true;
      this.labo.supprimerBilan(bilan.id).pipe(finalize(() => this.envoi = false)).subscribe({
        next: () => { this.message = `Bilan « ${bilan.nom} » supprimé.`; this.charger(); },
        error: erreur => this.erreur = erreur.error?.detail || 'Impossible de supprimer le bilan.',
      });
    });
  }

  importer(suggestion: SuggestionBilan): void {
    if (this.envoi || suggestion.manquants.length) return;
    this.envoi = true;
    this.erreur = '';
    this.labo.importerBilan(suggestion.code).pipe(finalize(() => this.envoi = false)).subscribe({
      next: bilan => { this.message = `Bilan « ${bilan.nom} » ajouté.`; this.charger(); },
      error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’ajouter ce bilan.',
    });
  }

  enregistrerDelai(ligne: LigneDelai): void {
    if (ligne.routine === null || ligne.urgence === null || this.envoi) return;
    const facteur = ligne.unite === 'h' ? 60 : 1;
    const routine = Math.round(ligne.routine * facteur), urgence = Math.round(ligne.urgence * facteur);
    this.envoi = true;
    this.erreur = '';
    this.message = '';
    this.labo.modifierDelais(ligne.type.id, routine, urgence).pipe(finalize(() => this.envoi = false)).subscribe({
      next: () => {
        ligne.type.delaiRoutine = routine;
        ligne.type.delaiUrgence = urgence;
        this.message = `Délais de « ${ligne.type.nom} » : ${duree(routine)} en routine, ${duree(urgence)} en urgence. `
          + 'Ils s’appliquent aux prochaines demandes.';
      },
      error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’enregistrer ces délais.',
    });
  }

  fermer(): void {
    if (this.envoi) return;
    this.edition = null;
    this.message = '';
    this.fermee.emit();
  }
}
