import { DatePipe } from '@angular/common';
import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { ouvrirPdf } from '../prescription/posologie';
import { PrescriptionService } from '../service/prescription.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';

/** Aperçu de l’ordonnance telle qu’elle sera imprimée ; l’impression et le téléchargement passent par le PDF officiel. */
@Component({
  selector: 'app-ordonnance-detail',
  standalone: true,
  imports: [DatePipe, MatIconModule],
  templateUrl: './ordonnance-detail.component.html',
  styleUrls: ['./ordonnance-detail.component.css'],
})
export class OrdonnanceDetailComponent implements OnInit, OnDestroy {
  private readonly structures = inject(StructureService);
  private readonly prescriptions = inject(PrescriptionService);
  @Input() prescription!: Prescription;
  @Input() prescriptionDetails!: PrescriptionDetail[];
  structure?: StructureOfficielle;
  logoUrl?: string;
  preparation = false;
  erreur = '';

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
    }});
  }

  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
  }

  /** « 1 comprimé, 3 fois par jour, pendant 5 jours ». */
  posologie(ligne: PrescriptionDetail): string {
    const duree = ligne.duree?.trim();
    return [ligne.dosage?.trim(), ligne.frequence?.trim(), duree ? (duree.toLowerCase().startsWith('pendant') ? duree : 'pendant ' + duree) : '']
      .filter(Boolean).join(', ');
  }

  pdf(telecharger = false): void {
    if (this.preparation || !this.prescription?.id) return;
    this.preparation = true;
    this.erreur = '';
    this.prescriptions.pdf(this.prescription.id).pipe(finalize(() => this.preparation = false)).subscribe({
      next: fichier => {
        const nom = `ordonnance-${this.prescription.id}.pdf`;
        if (!telecharger) { ouvrirPdf(fichier, nom); return; }
        const url = URL.createObjectURL(fichier);
        const lien = document.createElement('a');
        lien.href = url;
        lien.download = nom;
        lien.click();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      },
      error: () => this.erreur = this.prescriptionDetails.length
        ? 'Impossible de préparer le PDF. Vérifiez votre connexion.' : 'Ajoutez au moins un médicament avant d’imprimer.',
    });
  }
}
