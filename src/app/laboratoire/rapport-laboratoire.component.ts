import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { classements, LaboratoireService, libelleReference, RapportLaboratoire } from '../service/laboratoire.service';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';
import { PapierService } from '../shared/papier.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, EnteteDocumentComponent],
  templateUrl: './rapport-laboratoire.component.html',
  styleUrl: './rapport-laboratoire.component.css',
})
export class RapportLaboratoireComponent implements OnInit {
  private readonly labo = inject(LaboratoireService);
  private readonly route = inject(ActivatedRoute);
  readonly papier = inject(PapierService);
  readonly classements = classements;
  readonly libelleReference = libelleReference;
  rapport?: RapportLaboratoire;
  versionActive = 0;
  regle: boolean | null = null;
  chargement = true;
  erreur = false;

  ngOnInit(): void {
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
}
