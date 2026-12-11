import { Component, inject } from '@angular/core';
import { MotifConsultation } from '../interfaces/motifconsultation.model';
import { AuthService } from '../service/auth.service';
import { MotifConsultationService } from '../service/motifconsultation.service';
import { ConfigReferentiel, ReferentielComponent } from '../shared/referentiel.component';

@Component({
  selector: 'app-motifconsultation',
  standalone: true,
  imports: [ReferentielComponent],
  template: `<app-referentiel [config]="config" />`,
})
export class MotifconsultationComponent {
  private readonly service = inject(MotifConsultationService);
  private readonly auth = inject(AuthService);
  readonly config: ConfigReferentiel<MotifConsultation> = {
    titre: 'Motifs de consultation', description: 'Les motifs proposés à l’accueil et leur tarif, repris en caisse.',
    element: 'le motif', nouveau: 'Nouveau motif', icone: 'assignment', guide: 'motifs', unique: 'nom',
    champs: [
      {cle: 'nom', libelle: 'Motif', requis: true, placeholder: 'Ex. Consultation générale', maxLength: 120},
      {cle: 'prix', libelle: 'Tarif', type: 'montant', requis: true, placeholder: 'Ex. 5000'},
      {cle: 'description', libelle: 'Description', type: 'zone'},
    ],
    lister: () => this.service.getAllmotifconsultations(),
    creer: this.auth.hasPermission('ACCUEIL.CREATE') ? v => this.service.createMotifconsultation(v) : undefined,
    modifier: this.auth.hasPermission('ACCUEIL.UPDATE') ? (id, v) => this.service.updateMotifconsultation({...v, id}) : undefined,
    supprimer: this.auth.hasPermission('ACCUEIL.DELETE') ? id => this.service.deleteMotifconsultation(id) : undefined,
  };
}
