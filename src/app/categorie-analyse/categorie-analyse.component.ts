import { Component, inject } from '@angular/core';
import { CategorieAnalyse } from '../interfaces/CategorieAnalyse.model';
import { AuthService } from '../service/auth.service';
import { CategorieAnalyseService } from '../service/categorieAnalyse.service';
import { LaboratoireService } from '../service/laboratoire.service';
import { ConfigReferentiel, ReferentielComponent } from '../shared/referentiel.component';

@Component({
  selector: 'app-categorie-analyse',
  standalone: true,
  imports: [ReferentielComponent],
  template: `<app-referentiel [config]="config" />`,
})
export class CategorieAnalyseComponent {
  private readonly service = inject(CategorieAnalyseService);
  private readonly auth = inject(AuthService);
  private readonly labo = inject(LaboratoireService);
  readonly config: ConfigReferentiel<CategorieAnalyse> = {
    titre: 'Catégories d’analyses', description: 'Les catégories usuelles (hématologie, biochimie, parasitologie…) sont créées automatiquement ; ajoutez seulement les familles propres à votre laboratoire.',
    element: 'la catégorie', nouveau: 'Nouvelle catégorie', icone: 'category',
    champs: [
      {cle: 'nom', libelle: 'Nom', requis: true, placeholder: 'Ex. Hématologie', maxLength: 120},
      {cle: 'description', libelle: 'Description', type: 'zone'},
    ],
    lister: () => this.auth.hasPermission('LABORATOIRE.VALIDER') ? this.labo.categoriesUsuelles() : this.service.getAllCategoriesAnalyse(),
    creer: this.auth.hasPermission('LABORATOIRE.VALIDER') ? v => this.service.addCategorieAnalyse(v as CategorieAnalyse) : undefined,
    modifier: this.auth.hasPermission('LABORATOIRE.VALIDER') ? (id, v) => this.service.updateCategorieAnalyse(id, v as CategorieAnalyse) : undefined,
    supprimer: this.auth.hasPermission('LABORATOIRE.VALIDER') ? id => this.service.deleteCategorieAnalyse(id) : undefined,
  };
}
