import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { Analyse } from '../interfaces/analyse.model';
import { CategorieAnalyse } from '../interfaces/CategorieAnalyse.model';
import { Patient } from '../interfaces/patient.model';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { AnalyseService } from '../service/analyse.service';
import { AuthService } from '../service/auth.service';
import { CategorieAnalyseService } from '../service/categorieAnalyse.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { LaboratoireService } from '../service/laboratoire.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ListePaginee } from '../shared/liste-paginee';
import { ModaleComponent } from '../shared/modale.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';
import { messageErreur } from '../shared/message-erreur';

@Component({
  selector: 'app-analyse',
  standalone: true,
  imports: [GuideComponent, DatePipe, DecimalPipe, ReactiveFormsModule, MatIconModule, TablePagesComponent, ModaleComponent, ChoixPatientComponent],
  templateUrl: './analyse.component.html',
  styleUrl: './analyse.component.css',
})
export class AnalyseComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly analyses = inject(AnalyseService);
  private readonly types = inject(TypeAnalyseService);
  private readonly categories = inject(CategorieAnalyseService);
  private readonly labo = inject(LaboratoireService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  readonly liste = new ListePaginee<Analyse>((q, page, taille) => this.analyses.getAnalysesPage(q, page, taille), inject(DestroyRef));
  readonly form = inject(FormBuilder).nonNullable.group({
    appareilUtilise: ['', [Validators.required, Validators.maxLength(120)]],
    typeAnalyseId: [0, Validators.min(1)],
    categorieId: [0],
  });

  typeAnalyses: TypeAnalyse[] = [];
  categoriesAnalyse: CategorieAnalyse[] = [];
  modaleOuverte = false;
  selection: Analyse | null = null;
  patient: PatientChoisi | null = null;
  enregistrement = false;
  suppression?: number;
  erreurFormulaire = '';

  get peutCreer(): boolean {
    return this.authService.hasPermission('PATIENTS.READ') && this.authService.hasPermission('LABORATOIRE.UPDATE');
  }

  /** Catégorie déduite de l'examen (le serveur la fixe de toute façon) : affichée, jamais à choisir. */
  get categorieAuto(): string {
    const type = this.typeAnalyses.find(t => t.id === Number(this.form.controls.typeAnalyseId.value));
    const id = Number(this.form.controls.categorieId.value);
    return this.categoriesAnalyse.find(c => c.id === id)?.nom ?? type?.discipline ?? '';
  }
  get peutModifier(): boolean {
    return this.authService.hasPermission('PATIENTS.READ') && this.authService.hasPermission('LABORATOIRE.UPDATE');
  }

  ngOnInit(): void {
    this.liste.charger();
    if (this.peutCreer || this.peutModifier) {
      this.types.getAllTypeAnalyses().subscribe({next: t => this.typeAnalyses = t});
      const categories = this.authService.hasPermission('LABORATOIRE.VALIDER')
        ? this.labo.categoriesUsuelles() : this.categories.getAllCategoriesAnalyse();
      categories.subscribe({next: c => this.categoriesAnalyse = c});
    }
  }

  /** La catégorie suit la discipline du type d’analyse choisi. */
  categorieDuType(): void {
    const type = this.typeAnalyses.find(t => t.id === Number(this.form.controls.typeAnalyseId.value));
    const discipline = type?.discipline?.trim().toLocaleLowerCase('fr');
    if (!discipline) return;
    const categorie = this.categoriesAnalyse.find(c => c.nom?.trim().toLocaleLowerCase('fr') === discipline);
    if (categorie) this.form.controls.categorieId.setValue(categorie.id);
  }

  ouvrir(analyse: Analyse | null): void {
    this.selection = analyse;
    this.patient = analyse?.patient ?? null;
    this.erreurFormulaire = '';
    this.form.reset();
    if (analyse) {
      this.form.setValue({appareilUtilise: analyse.appareilUtilise ?? '', typeAnalyseId: analyse.typeAnalyse?.id ?? 0,
        categorieId: analyse.categorieAnalyse?.id ?? 0});
    }
    this.modaleOuverte = true;
  }

  fermer(): void { if (!this.enregistrement) this.modaleOuverte = false; }

  enregistrer(): void {
    if (this.enregistrement) return;
    if (!this.patient || this.form.invalid) {
      this.form.markAllAsTouched();
      this.erreurFormulaire = this.patient ? 'Indiquez l’appareil et le type d’analyse.' : 'Choisissez le patient.';
      return;
    }
    const v = this.form.getRawValue();
    const corps = {
      ...(this.selection ?? {id: 0}),
      appareilUtilise: v.appareilUtilise.trim(),
      typeAnalyse: this.typeAnalyses.find(t => t.id === Number(v.typeAnalyseId)),
      categorieAnalyse: this.categoriesAnalyse.find(c => c.id === Number(v.categorieId)) ?? null,
      patient: {id: this.patient.id} as Patient,
    } as Analyse;
    const selection = this.selection;
    const requete = selection ? this.analyses.updateAnalyse(selection.id, corps) : this.analyses.createAnalyse(corps);
    this.erreurFormulaire = '';
    this.enregistrement = true;
    requete.pipe(finalize(() => this.enregistrement = false)).subscribe({
      next: () => {
        this.modaleOuverte = false;
        this.snackBar.open(selection ? 'Analyse modifiée.' : 'Analyse enregistrée.', 'Fermer', {duration: 3000});
        this.liste.charger();
      },
      error: e => this.erreurFormulaire = messageErreur(e, 'Enregistrement impossible. Réessayez.'),
    });
  }

  supprimer(analyse: Analyse): void {
    if (this.suppression) return;
    this.confirmations.confirmer({titre: `Supprimer l’analyse nº ${analyse.numero ?? analyse.id} ?`, bouton: 'Supprimer', danger: true,
      texte: `${analyse.typeAnalyse?.nom ?? 'Analyse'} de ${analyse.patient?.prenom ?? ''} ${analyse.patient?.nom ?? ''} sera supprimée définitivement.`})
      .subscribe(ok => {
        if (!ok) return;
        this.suppression = analyse.id;
        this.analyses.deleteAnalyse(analyse.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
          next: () => { this.snackBar.open('Analyse supprimée.', 'Fermer', {duration: 3000}); this.liste.charger(); },
          error: e => this.snackBar.open(messageErreur(e, 'Suppression impossible : des résultats y sont peut-être rattachés.'), 'Fermer', {duration: 5000}),
        });
      });
  }

  imprimerRecu(analyse: Analyse): void { void this.router.navigate(['/recuAnalyse', analyse.id]); }
}
