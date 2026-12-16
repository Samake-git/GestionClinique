import { Component, inject, OnInit } from '@angular/core';
import { DictionnaireLabo, LaboratoireService } from '../service/laboratoire.service';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { AuthService } from '../service/auth.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { ConfigReferentiel, ReferentielComponent } from '../shared/referentiel.component';

@Component({
  selector: 'app-type-analyse',
  standalone: true,
  imports: [ReferentielComponent],
  template: `<app-referentiel [config]="config" />`,
})
export class TypeAnalyseComponent implements OnInit {
  private readonly service = inject(TypeAnalyseService);
  private readonly auth = inject(AuthService);
  private readonly labo = inject(LaboratoireService);
  private dictionnaire: DictionnaireLabo | null = null;
  readonly config: ConfigReferentiel<TypeAnalyse> = {
    titre: 'Types d’analyses',
    description: 'Le catalogue des analyses et leur tarif, facturé en caisse. La catégorie d’analyse est créée automatiquement à partir de la discipline.',
    element: 'le type d’analyse', nouveau: 'Nouveau type d’analyse', icone: 'biotech',
    champs: [
      {cle: 'nom', libelle: 'Nom', requis: true, placeholder: 'Ex. Goutte épaisse', maxLength: 120},
      {cle: 'prix', libelle: 'Tarif', type: 'montant', requis: true, placeholder: 'Ex. 2500'},
      {cle: 'discipline', libelle: 'Catégorie (discipline)', placeholder: 'Ex. Parasitologie', maxLength: 60,
        suggestions: () => this.dictionnaire?.disciplines ?? []},
      {cle: 'echantillon', libelle: 'Échantillon', placeholder: 'Ex. Sang total EDTA', maxLength: 120,
        suggestions: () => this.dictionnaire?.echantillons ?? []},
    ],
    lister: () => this.service.getAllTypeAnalyses(),
    creer: this.auth.hasPermission('LABORATOIRE.VALIDER') ? v => this.service.createTypeAnalyse(v as TypeAnalyse) : undefined,
    modifier: this.auth.hasPermission('LABORATOIRE.VALIDER') ? (id, v) => this.service.updateTypeAnalyse(id, v as TypeAnalyse) : undefined,
    supprimer: this.auth.hasPermission('LABORATOIRE.VALIDER') ? id => this.service.deleteTypeAnalyse(id) : undefined,
  };

  ngOnInit(): void {
    this.labo.dictionnaire().subscribe({next: dictionnaire => this.dictionnaire = dictionnaire, error: () => this.dictionnaire = null});
  }
}
