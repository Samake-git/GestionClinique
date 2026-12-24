import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { CompteRendu, LaboratoireService } from '../service/laboratoire.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { CompteRenduPapierComponent } from './compte-rendu-papier.component';
import { AuthService } from '../service/auth.service';
import { messageErreur } from '../shared/message-erreur';

/** Compte rendu complet d’une demande : tous les examens validés, regroupés par discipline, avec antériorités. */
@Component({
  standalone: true,
  imports: [RouterLink, MatIconModule, CompteRenduPapierComponent],
  templateUrl: './compte-rendu.component.html',
  styleUrl: './compte-rendu.component.css',
})
export class CompteRenduComponent implements OnInit, OnDestroy {
  private readonly labo = inject(LaboratoireService);
  private readonly route = inject(ActivatedRoute);
  private readonly structures = inject(StructureService);
  private readonly auth = inject(AuthService);
  /** Le laboratoire revient à sa demande ; le médecin à ses consultations. */
  readonly equipeLabo = this.auth.isUserAdmin() || this.auth.hasPermission('LABORATOIRE.UPDATE') || this.auth.hasPermission('LABORATOIRE.VALIDER');
  /** La sage-femme n'ouvre pas les consultations : elle revient à la maternité. */
  readonly consulte = this.auth.hasPermission('CONSULTATIONS.READ');
  readonly retour = this.equipeLabo ? '/laboratoire' : this.consulte ? '/consultation' : '/maternite';
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  compte?: CompteRendu;
  chargement = true;
  erreur = '';

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
    this.route.paramMap.pipe(switchMap(params => {
      this.compte = undefined;
      this.erreur = '';
      this.chargement = true;
      return this.labo.compteRendu(Number(params.get('consultationId'))).pipe(finalize(() => this.chargement = false));
    })).subscribe({next: compte => this.compte = compte, error: e => this.erreur = messageErreur(e, 'Compte rendu indisponible pour cette demande.')});
  }

  imprimer(): void {
    // L’impression est tracée dans le journal des examens : on sait ce qui a été remis et quand.
    if (this.compte) this.labo.tracerImpression([this.compte.consultationId]).subscribe({error: () => undefined});
    window.print();
  }

  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
}
