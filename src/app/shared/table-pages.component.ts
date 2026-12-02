import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Page demandée au serveur (mode serveur) : numéro à partir de 0 et nombre de lignes. */
export interface DemandePage { page: number; taille: number; }
/** Réponse paginée du serveur (PageResultat côté Java). */
export interface PageResultat<T> { contenu: T[]; total: number; page: number; taille: number; }

/**
 * Pagination des tableaux.
 * - Mode local (par défaut) : `items` contient toute la liste, découpée ici.
 * - Mode serveur : `total` est renseigné, `items` ne contient que la page courante et
 *   chaque changement de page est émis par `pageChange` pour que l'écran recharge la page.
 */
@Component({
  selector: 'app-table-pages',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="data-table-scroll" tabindex="0" role="region" [attr.aria-label]="label"><ng-content /></div>
    @if (!count) { <p class="empty-state" role="status">{{ emptyLabel }}</p> }
    @if (count) {
    <nav class="page-controls" [attr.aria-label]="'Pagination · ' + label">
      <label>Lignes par page
        <select [value]="size" (change)="resize($event)">
          <option value="10">10</option><option value="25">25</option><option value="50">50</option>
        </select>
      </label>
      <span role="status">{{ page * size + 1 }}–{{ end }} sur {{ count }}</span>
      <div class="page-buttons">
        <button type="button" aria-label="Page précédente" [disabled]="page === 0" (click)="go(page - 1)">
          <mat-icon aria-hidden="true">chevron_left</mat-icon>
        </button>
        <button type="button" aria-label="Page suivante" [disabled]="end >= count" (click)="go(page + 1)">
          <mat-icon aria-hidden="true">chevron_right</mat-icon>
        </button>
      </div>
    </nav>
    }
  `,
})
export class TablePagesComponent<T> implements OnChanges {
  @Input({required: true}) items: readonly T[] = [];
  @Input() label = 'Liste';
  @Input() filterKey = '';
  @Input() emptyLabel = 'Aucun élément à afficher.';
  /** Nombre total de lignes côté serveur ; active le mode serveur. */
  @Input() total: number | null = null;
  @Input() size = 10;
  /** Mode serveur : page affichée, quand l'écran la change lui-même (recherche, suppression de la dernière ligne). */
  @Input() numeroPage: number | null = null;
  @Output() pageChange = new EventEmitter<DemandePage>();
  page = 0;
  rows: T[] = [];

  get serveur(): boolean { return this.total !== null; }
  get count(): number { return this.serveur ? this.total! : this.items.length; }
  get end(): number { return Math.min((this.page + 1) * this.size, this.count); }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['filterKey'] && !changes['filterKey'].firstChange) this.page = 0;
    if (this.serveur) {
      if (this.numeroPage !== null) this.page = this.numeroPage;
      this.rows = [...this.items];
      return;
    }
    this.go(Math.min(this.page, Math.max(0, Math.ceil(this.items.length / this.size) - 1)));
  }

  go(page: number): void {
    this.page = page;
    if (this.serveur) { this.pageChange.emit({page, taille: this.size}); return; }
    this.rows = this.items.slice(this.page * this.size, this.end);
  }

  resize(event: Event): void {
    this.size = Number((event.target as HTMLSelectElement).value);
    this.go(0);
  }
}
