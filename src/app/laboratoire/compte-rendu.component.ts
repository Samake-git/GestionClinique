import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { classements, CompteRendu, LaboratoireService, libelleReference, MesureLaboratoire } from '../service/laboratoire.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';

const etapes: Record<string, string> = {
  DEMANDEE: 'en attente de prélèvement', PRELEVEE: 'prélevée, en cours d’analyse',
  A_VALIDER: 'résultats en attente de validation', VALIDEE: 'validée',
};

/** Compte rendu complet d’une demande : tous les examens validés, regroupés par discipline, avec antériorités. */
@Component({
  standalone: true,
  imports: [DatePipe, RouterLink, MatIconModule],
  templateUrl: './compte-rendu.component.html',
  styleUrl: './compte-rendu.component.css',
})
export class CompteRenduComponent implements OnInit, OnDestroy {
  private readonly labo = inject(LaboratoireService);
  private readonly route = inject(ActivatedRoute);
  private readonly structures = inject(StructureService);
  readonly classements = classements;
  readonly libelleReference = libelleReference;
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  compte?: CompteRendu;
  chargement = true;
  erreur = false;

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
    this.route.paramMap.pipe(switchMap(params => {
      this.compte = undefined;
      this.erreur = false;
      this.chargement = true;
      return this.labo.compteRendu(Number(params.get('consultationId'))).pipe(finalize(() => this.chargement = false));
    })).subscribe({next: compte => this.compte = compte, error: () => this.erreur = true});
  }

  /** Flèche ↑/↓ à côté du résultat, comme sur les comptes rendus de biologie usuels. */
  drapeau(mesure: MesureLaboratoire): string {
    switch (mesure.classement) {
      case 'HAUT': return '↑';
      case 'BAS': return '↓';
      case 'CRITIQUE_HAUT': return '↑↑';
      case 'CRITIQUE_BAS': return '↓↓';
      case 'HORS_REFERENCE': return '*';
      default: return '';
    }
  }

  anormal(mesure: MesureLaboratoire): boolean {
    return !!mesure.classement && !['DANS_REFERENCE', 'NON_CLASSE', 'A_VERIFIER'].includes(mesure.classement);
  }

  reference(mesure: MesureLaboratoire): string {
    const r = mesure.reference;
    if (r.typeReference === 'QUALITATIVE' || r.typeReference === 'QUANTITATIVE' || r.norme) return libelleReference(r);
    return '';
  }

  etape(code: string): string {
    return etapes[code] ?? code;
  }

  get sexe(): string {
    const s = (this.compte?.patient.sexe ?? '').toUpperCase();
    if (['F', 'FEMME', 'FÉMININ', 'FEMININ'].includes(s)) return 'Femme';
    if (['M', 'H', 'HOMME', 'MASCULIN'].includes(s)) return 'Homme';
    return '';
  }

  get enCours(): string {
    return this.compte?.enCours.map(e => e.examen + ' : ' + this.etape(e.etape)).join(' ; ') ?? '';
  }

  get rectificatifs(): number {
    return this.compte?.sections.reduce((n, s) => n + s.examens.filter(e => e.revision > 1).length, 0) ?? 0;
  }

  imprimer(): void {
    window.print();
  }

  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
}
