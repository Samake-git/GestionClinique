import { DatePipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { classements, CompteRendu, libelleReference, MesureLaboratoire } from '../service/laboratoire.service';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';
import { StructureOfficielle } from '../service/structure.service';

const etapes: Record<string, string> = {
  DEMANDEE: 'en attente de prélèvement', PRELEVEE: 'prélevée, en cours d’analyse',
  A_VALIDER: 'résultats en attente de validation', VALIDEE: 'validée',
};

/** Feuille imprimable d’un compte rendu (en-tête de la structure, patient, résultats par discipline, cachet). */
@Component({
  selector: 'app-compte-rendu-papier',
  standalone: true,
  imports: [DatePipe, RouterLink, MatIconModule, EnteteDocumentComponent],
  templateUrl: './compte-rendu-papier.component.html',
  styleUrl: './compte-rendu.component.css',
})
export class CompteRenduPapierComponent {
  @Input({required: true}) compte!: CompteRendu;
  @Input() structure?: StructureOfficielle;
  @Input() logoUrl?: string;
  @Input() cachetUrl?: string;
  readonly classements = classements;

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

  get sexe(): string {
    const s = (this.compte?.patient.sexe ?? '').toUpperCase();
    if (['F', 'FEMME', 'FÉMININ', 'FEMININ'].includes(s)) return 'Femme';
    if (['M', 'H', 'HOMME', 'MASCULIN'].includes(s)) return 'Homme';
    return '';
  }

  get enCours(): string {
    return this.compte?.enCours.map(e => e.examen + ' : ' + (etapes[e.etape] ?? e.etape)).join(' ; ') ?? '';
  }

  get rectificatifs(): number {
    return this.compte?.sections.reduce((n, s) => n + s.examens.filter(e => e.revision > 1).length, 0) ?? 0;
  }
}
