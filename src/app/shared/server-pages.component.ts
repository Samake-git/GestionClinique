import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-server-pages',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <nav class="page-controls" [attr.aria-label]="'Pagination · ' + label">
      <span role="status">Page {{ page + 1 }} · {{ count }} ligne(s)</span>
      <div class="page-buttons">
        <button type="button" aria-label="Page précédente" [disabled]="busy || page === 0" (click)="navigate.emit(page - 1)">
          <mat-icon aria-hidden="true">chevron_left</mat-icon>
        </button>
        <button type="button" aria-label="Page suivante" [disabled]="busy || !hasNext" (click)="navigate.emit(page + 1)">
          <mat-icon aria-hidden="true">chevron_right</mat-icon>
        </button>
      </div>
    </nav>
  `,
})
export class ServerPagesComponent {
  @Input({required: true}) page = 0;
  @Input({required: true}) count = 0;
  @Input({required: true}) hasNext = false;
  @Input() busy = false;
  @Input() label = 'Liste';
  @Output() navigate = new EventEmitter<number>();
}
