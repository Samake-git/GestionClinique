import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { classements, LaboratoireService, libelleReference, RapportLaboratoire } from '../service/laboratoire.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './rapport-laboratoire.component.html',
  styleUrl: './rapport-laboratoire.component.css',
})
export class RapportLaboratoireComponent implements OnInit, OnDestroy {
  private readonly labo = inject(LaboratoireService);
  private readonly route = inject(ActivatedRoute);
  private readonly structures = inject(StructureService);
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  readonly classements = classements;
  readonly libelleReference = libelleReference;
  rapport?: RapportLaboratoire;
  versionActive = 0;
  regle: boolean | null = null;
  chargement = true;
  erreur = false;

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }, error: () => this.erreur = true});
    this.route.paramMap.pipe(switchMap(params => {
      this.rapport = undefined;
      this.erreur = false;
      this.chargement = true;
      return this.labo.rapport(Number(params.get('id')), Number(params.get('revision')))
        .pipe(finalize(() => this.chargement = false));
    })).subscribe({
      next: ({rapport, versionActive, regle}) => {
        this.rapport = rapport;
        this.versionActive = versionActive;
        this.regle = regle ?? null;
      },
      error: () => this.erreur = true,
    });
  }

  imprimer(): void {
    window.print();
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
}
