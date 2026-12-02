import { Component, inject } from '@angular/core';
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
export class TypeAnalyseComponent {
  private readonly service = inject(TypeAnalyseService);
  private readonly auth = inject(AuthService);
  readonly config: ConfigReferentiel<TypeAnalyse> = {
    titre: 'Types d’analyses', description: 'Le catalogue des analyses et leur tarif, facturé en caisse.',
    element: 'le type d’analyse', nouveau: 'Nouveau type d’analyse', icone: 'biotech',
    champs: [
      {cle: 'nom', libelle: 'Nom', requis: true, placeholder: 'Ex. Goutte épaisse', maxLength: 120},
      {cle: 'prix', libelle: 'Tarif', type: 'montant', requis: true, placeholder: 'Ex. 2500'},
    ],
    lister: () => this.service.getAllTypeAnalyses(),
    creer: this.auth.hasPermission('LABORATOIRE.CREATE') ? v => this.service.createTypeAnalyse(v as TypeAnalyse) : undefined,
    modifier: this.auth.hasPermission('LABORATOIRE.UPDATE') ? (id, v) => this.service.updateTypeAnalyse(id, v as TypeAnalyse) : undefined,
    supprimer: this.auth.hasPermission('LABORATOIRE.DELETE') ? id => this.service.deleteTypeAnalyse(id) : undefined,
  };
}
