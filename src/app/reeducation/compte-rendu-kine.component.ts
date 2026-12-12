import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  Bilan, DossierProgramme, libellesBilans, libellesHorizons, libellesTechniques, ReeducationService, ReferencesReeducation, Technique,
} from '../service/reeducation.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { EvolutionKineComponent } from './evolution-kine.component';

/**
 * Compte rendu de rééducation adressé au médecin prescripteur : diagnostic, bilan de départ et d'arrivée (échelles validées et
 * profil CIF de l'OMS), objectifs et leur atteinte (GAS), déroulement, conclusion, conseils et programme à domicile. Prêt à imprimer.
 */
@Component({
  standalone: true,
  imports: [CommonModule, MatIconModule, RouterLink, EvolutionKineComponent],
  templateUrl: './compte-rendu-kine.component.html',
  styleUrl: './compte-rendu-kine.component.css',
})
export class CompteRenduKineComponent implements OnInit, OnDestroy {
  private readonly service = inject(ReeducationService);
  private readonly structures = inject(StructureService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;
  readonly imprimeLe = new Date();
  readonly bilans = libellesBilans;

  dossier?: DossierProgramme;
  references?: ReferencesReeducation;
  structure?: StructureOfficielle;
  logoUrl?: string;
  erreur = '';

  get initial(): Bilan | undefined { return this.dossier?.bilans.find(b => b.type === 'INITIAL') ?? this.dossier?.bilans[0]; }
  get final(): Bilan | undefined {
    const b = this.dossier?.bilans ?? [];
    return b.find(x => x.type === 'FINAL') ?? (b.length > 1 ? b[b.length - 1] : undefined);
  }
  get clos(): boolean { return this.dossier?.statut === 'TERMINE' || this.dossier?.statut === 'ABANDONNE'; }

  /** Techniques utilisées pendant les séances faites, des plus fréquentes aux plus rares. */
  get techniques(): {libelle: string; n: number}[] {
    const compte = new Map<Technique, number>();
    for (const s of this.dossier?.seances ?? []) {
      if (s.statut === 'REALISEE') s.techniques.forEach(t => compte.set(t, (compte.get(t) ?? 0) + 1));
    }
    return [...compte.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => ({libelle: libellesTechniques[t], n}));
  }

  get periode(): {debut: string | null; fin: string | null} {
    const faites = (this.dossier?.seances ?? []).filter(s => s.statut === 'REALISEE').map(s => s.debut.slice(0, 10)).sort();
    return {debut: faites[0] ?? this.dossier?.dateDebut ?? null, fin: this.dossier?.dateFin ?? faites[faites.length - 1] ?? null};
  }

  ngOnInit(): void {
    this.stylePage = this.document.createElement('style');
    this.stylePage.textContent = '@page { size: A4 portrait; margin: 12mm; }';
    this.document.head.appendChild(this.stylePage);
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.references().subscribe({next: r => this.references = r});
    this.service.dossier(id).subscribe({
      next: d => this.dossier = d,
      error: e => this.erreur = e.status === 404 ? 'Ce programme n’existe pas.' : 'Impossible de charger le compte rendu.',
    });
    this.structures.lire().subscribe({next: s => {
      this.structure = s;
      if (s.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
    }});
  }

  ngOnDestroy(): void { if (this.logoUrl) URL.revokeObjectURL(this.logoUrl); this.stylePage?.remove(); }

  horizon(h: string | null): string { return h ? libellesHorizons[h as keyof typeof libellesHorizons] : ''; }

  imprimer(): void { window.print(); }
}
