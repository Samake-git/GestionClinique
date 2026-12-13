import { Component, inject } from '@angular/core';
import { Department } from '../interfaces/department.model';
import { DepartmentService } from '../service/departement.service';
import { ConfigReferentiel, ReferentielComponent } from '../shared/referentiel.component';

@Component({
  selector: 'app-departement',
  standalone: true,
  imports: [ReferentielComponent],
  template: `<app-referentiel [config]="config" />`,
})
export class DepartementComponent {
  private readonly service = inject(DepartmentService);
  readonly config: ConfigReferentiel<Department> = {
    titre: 'Départements', description: 'Organisez les services de la structure et rattachez-y le personnel.',
    element: 'le département', nouveau: 'Nouveau département', icone: 'domain', guide: 'departements', unique: 'nom',
    champs: [
      {cle: 'nom', libelle: 'Nom', requis: true, placeholder: 'Ex. Pédiatrie', maxLength: 120},
      {cle: 'description', libelle: 'Description', type: 'zone', placeholder: 'Missions, localisation…'},
    ],
    lister: () => this.service.getAllDepartments(),
    creer: v => this.service.createDepartment(v),
    modifier: (id, v) => this.service.updateDepartment({...v, id}),
    supprimer: id => this.service.deleteDepartment(id),
  };
}
