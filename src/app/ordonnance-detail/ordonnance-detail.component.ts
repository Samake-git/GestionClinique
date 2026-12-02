import { Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { Prescription, PrescriptionDetail } from '../interfaces/prescription.model';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { StructureOfficielle, StructureService } from '../service/structure.service';

@Component({
  selector: 'app-ordonnance-detail',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatOption,
  ],
  templateUrl: './ordonnance-detail.component.html',
  styleUrls: ['./ordonnance-detail.component.css'],
})
export class OrdonnanceDetailComponent implements OnInit, OnDestroy {
  private readonly structures = inject(StructureService);
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
  @Input() prescription!: Prescription;
  @Input() prescriptionDetails!: PrescriptionDetail[];

  async printOrdonnance() {
    if (!this.structure) return;
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.opener = null;
      printWindow.document.title = `Ordonnance ${this.prescription.id}`;
      const contenu = printWindow.document.createElement('pre');
      contenu.style.whiteSpace = 'pre-wrap';
      contenu.style.fontFamily = 'Arial, sans-serif';
      contenu.style.lineHeight = '1.6';
      contenu.style.margin = '2.5rem';
      contenu.textContent = [
        this.structure.nom,
        [this.structure.adresse, this.structure.telephone, this.structure.email].filter(Boolean).join(' · '),
        this.structure.agrement ? `Agrément ${this.structure.agrement}` : '',
        '', `ORDONNANCE Nº ${this.prescription.id}`,
        `Date ${this.prescription.datePrescription ?? ''}`,
        `Patient ${this.prescription.patient?.prenom ?? ''} ${this.prescription.patient?.nom ?? ''}`,
        `Médecin ${this.prescription.medecin?.prenom ?? ''} ${this.prescription.medecin?.nom ?? ''} · ${this.prescription.medecin?.specialite ?? ''}`,
        '', ...this.prescriptionDetails.map((detail, index) =>
          `${index + 1}. ${detail.nomMedicament ?? ''} · ${detail.dosage ?? ''} · ${detail.frequence ?? ''} · ${detail.duree ?? ''}\n   ${detail.instructions ?? ''}`),
        '', this.prescription.commentaire ?? '', '', this.structure.piedDePage ?? '',
      ].join('\n');
      printWindow.document.body.append(contenu);
      const images: HTMLImageElement[] = [];
      if (this.logoUrl) {
        const logo = printWindow.document.createElement('img');
        logo.src = this.logoUrl;
        logo.alt = 'Logo de la structure';
        logo.style.cssText = 'display:block;max-width:110px;max-height:80px;margin:2rem 2.5rem 0';
        printWindow.document.body.insertBefore(logo, contenu);
        images.push(logo);
      }
      if (this.cachetUrl) {
        const cachet = printWindow.document.createElement('img');
        cachet.src = this.cachetUrl;
        cachet.alt = 'Cachet de la structure';
        cachet.style.cssText = 'display:block;max-width:130px;max-height:90px;margin:1rem 2.5rem';
        printWindow.document.body.append(cachet);
        images.push(cachet);
      }
      await Promise.all(images.map(image => image.decode().catch(() => undefined)));
      printWindow.print();
    }
  }

  downloadOrdonnance() {
    const blob = new Blob([`
      Ordonnance
      Patient: ${this.prescription.patient?.nom} ${this.prescription.patient?.prenom}
      Âge: ${this.prescription.patient?.age} Poids: ${this.prescription.patient?.poids} Tel: ${this.prescription.patient?.phone} Adresse: ${this.prescription.patient?.adresse} Sexe: ${this.prescription.patient?.sexe} Ethnie: ${this.prescription.patient?.ethnie}
      Médecin: ${this.prescription.medecin?.nom} ${this.prescription.medecin?.prenom}
      Commentaire: ${this.prescription.commentaire}
      Détails de la Prescription:
      ${this.prescriptionDetails.map(detail =>
        `${detail.nomMedicament} - ${detail.dosage} - ${detail.frequence} - ${detail.duree} - ${detail.instructions}`
      ).join('\n')}
    `], { type: 'text/plain' });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ordonnance.txt';
    a.click();
    window.URL.revokeObjectURL(url);
  }
}
