import { DatePipe } from '@angular/common';
import { afterNextRender, Component, inject, Injector, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { CompteRendu, CompteRenduAImprimer, LaboratoireService } from '../service/laboratoire.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { GuideComponent } from '../shared/guide.component';
import { CompteRenduPapierComponent } from './compte-rendu-papier.component';

type Filtre = 'aImprimer' | 'tous';

/**
 * Impression des résultats en lot : les comptes rendus validés d’une journée, une feuille par patient,
 * imprimés en une fois. Les demandes non réglées ou partielles sont signalées et ne sont pas cochées d’office.
 */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, DatePipe, FormsModule, RouterLink, MatIconModule, GuideComponent, CompteRenduPapierComponent],
  templateUrl: './impression-comptes-rendus.component.html',
  styleUrl: './impression-comptes-rendus.component.css',
})
export class ImpressionComptesRendusComponent implements OnInit, OnDestroy {
  private readonly labo = inject(LaboratoireService);
  private readonly structures = inject(StructureService);
  private readonly injector = inject(Injector);

  jour = aujourdhui();
  filtre: Filtre = 'aImprimer';
  lignes: CompteRenduAImprimer[] = [];
  choix = new Set<number>();
  chargement = false;
  preparation = false;
  erreur = '';
  confirmation = '';
  feuilles: CompteRendu[] = [];
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
    this.charger();
  }

  get visibles(): CompteRenduAImprimer[] {
    return this.filtre === 'tous' ? this.lignes : this.lignes.filter(l => !l.imprimeLe);
  }

  get aImprimer(): number { return this.lignes.filter(l => !l.imprimeLe).length; }

  get tousCoches(): boolean {
    return this.visibles.length > 0 && this.visibles.every(l => this.choix.has(l.consultationId));
  }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.labo.comptesRendusDuJour(this.jour).pipe(finalize(() => this.chargement = false)).subscribe({
      next: lignes => {
        this.lignes = lignes;
        // Coché d’office : ce qui est complet, réglé et pas encore imprimé.
        this.choix = new Set(lignes.filter(l => !l.imprimeLe && l.regle && !l.enCours).map(l => l.consultationId));
      },
      error: () => this.erreur = 'Impossible de charger les comptes rendus de cette journée.',
    });
  }

  basculer(ligne: CompteRenduAImprimer): void {
    if (this.choix.has(ligne.consultationId)) this.choix.delete(ligne.consultationId);
    else this.choix.add(ligne.consultationId);
  }

  toutBasculer(): void {
    const cocher = !this.tousCoches;
    for (const ligne of this.visibles) {
      if (cocher) this.choix.add(ligne.consultationId); else this.choix.delete(ligne.consultationId);
    }
  }

  /** Charge les comptes rendus choisis, les met en page (une feuille par patient), trace l’impression puis ouvre l’impression. */
  imprimer(ids: number[] = this.lignes.map(l => l.consultationId).filter(id => this.choix.has(id))): void {
    if (!ids.length || this.preparation) return;
    this.preparation = true;
    this.erreur = '';
    this.confirmation = '';
    forkJoin(ids.map(id => this.labo.compteRendu(id))).pipe(finalize(() => this.preparation = false)).subscribe({
      next: comptes => {
        this.feuilles = comptes.filter(c => c.sections.length);
        if (!this.feuilles.length) { this.erreur = 'Aucun résultat validé dans la sélection.'; return; }
        this.labo.tracerImpression(this.feuilles.map(c => c.consultationId)).subscribe({error: () => undefined});
        afterNextRender(() => {
          window.print();
          this.confirmation = `${this.feuilles.length} compte(s) rendu(s) envoyés à l’impression.`;
          this.charger();
        }, {injector: this.injector});
      },
      error: () => this.erreur = 'Un compte rendu n’a pas pu être chargé : réessayez.',
    });
  }

  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
}

function aujourdhui(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
