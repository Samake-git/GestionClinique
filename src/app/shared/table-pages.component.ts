import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-table-pages',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <div class="data-table-scroll" tabindex="0" role="region" [attr.aria-label]="label"><ng-content /></div>
    @if (!items.length) { <p class="empty-state" role="status">{{ emptyLabel }}</p> }
    @if (items.length) {
    <nav class="page-controls" [attr.aria-label]="'Pagination · ' + label">
      <label>Lignes par page
        <select [value]="size" (change)="resize($event)">
          <option value="10">10</option><option value="25">25</option><option value="50">50</option>
        </select>
      </label>
      <span role="status">{{ items.length ? page * size + 1 : 0 }}–{{ end }} sur {{ items.length }}</span>
      <div class="page-buttons">
        <button type="button" aria-label="Page précédente" [disabled]="page === 0" (click)="go(page - 1)">
          <mat-icon aria-hidden="true">chevron_left</mat-icon>
        </button>
        <button type="button" aria-label="Page suivante" [disabled]="end >= items.length" (click)="go(page + 1)">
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
  page = 0;
  size = 10;
  rows: T[] = [];

  get end(): number { return Math.min((this.page + 1) * this.size, this.items.length); }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['filterKey']) this.page = 0;
    this.go(Math.min(this.page, Math.max(0, Math.ceil(this.items.length / this.size) - 1)));
  }

  go(page: number): void {
    this.page = page;
    this.rows = this.items.slice(this.page * this.size, this.end);
  }

  resize(event: Event): void {
    this.size = Number((event.target as HTMLSelectElement).value);
    this.go(0);
  }
}
