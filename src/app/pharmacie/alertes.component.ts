import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AlertesPharmacie, Lot, Medicament, PharmacieService, TypeAlerte } from '../service/pharmacie.service';
import { AuthService } from '../service/auth.service';
import { DepartSortie, SortieStockComponent } from './sortie-stock.component';
import { ServerPagesComponent } from '../shared/server-pages.component';

interface Section<T> { items: T[]; page: number; suite: boolean; chargement: boolean; }

/** Alertes de stock : seuils atteints, péremptions proches et lots périmés encore en stock. */
@Component({
  selector: 'app-alertes-pharmacie',
  standalone: true,
  imports: [CommonModule, MatIconModule, ServerPagesComponent, SortieStockComponent],
  templateUrl: './alertes.component.html',
  styleUrl: './alertes.component.css',
})
export class AlertesComponent implements OnInit {
  private readonly pharmacie = inject(PharmacieService);
  readonly peutSortir = inject(AuthService).hasPermission('PHARMACIE.STOCK');
  sortie: DepartSortie | null = null;
  /** Nombre total d'alertes, pour le badge de l'onglet. */
  @Output() total = new EventEmitter<number>();
  resume?: AlertesPharmacie;
  erreur = '';
  chargement = false;
  stockBas: Section<Medicament> = this.section();
  peremptions: Section<Lot> = this.section();
  perimes: Section<Lot> = this.section();

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.pharmacie.alertes().subscribe({
      next: resume => {
        this.chargement = false;
        this.resume = resume;
        this.stockBas = this.section(resume.stockBas, resume.nombreStockBas > resume.stockBas.length);
        this.peremptions = this.section(resume.peremptionsProches, resume.nombrePeremptionsProches > resume.peremptionsProches.length);
        this.perimes = this.section(resume.perimes, resume.nombrePerimes > resume.perimes.length);
        this.total.emit(resume.nombreStockBas + resume.nombrePeremptionsProches + resume.nombrePerimes);
      },
      error: () => { this.chargement = false; this.erreur = 'Impossible de calculer les alertes de stock.'; },
    });
  }

  pageStock(page: number): void { this.paginer('stock-bas', page, this.stockBas); }
  pagePeremptions(page: number): void { this.paginer('peremptions', page, this.peremptions); }
  pagePerimes(page: number): void { this.paginer('perimes', page, this.perimes); }

  /** Jours restants avant la péremption (négatif si déjà périmé). */
  jours(lot: Lot): number {
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    return Math.round((new Date(lot.peremption + 'T00:00:00').getTime() - aujourdhui.getTime()) / 86_400_000);
  }

  private paginer<T>(type: TypeAlerte, page: number, section: Section<T>): void {
    section.chargement = true;
    this.pharmacie.alertesPage<T>(type, page).subscribe({
      next: ({items, suite}) => Object.assign(section, {items, suite, page, chargement: false}),
      error: () => { section.chargement = false; this.erreur = 'Impossible de charger cette page d’alertes.'; },
    });
  }

  private section<T>(items: T[] = [], suite = false): Section<T> {
    return {items, page: 0, suite, chargement: false};
  }
}
