import { DOCUMENT } from '@angular/common';
import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { PapierService } from '../shared/papier.service';

export type FormatRecu = 'A5' | 'TICKET';

/**
 * Ce que tous les reçus de ce poste ont en commun : l'en-tête de la structure, le cachet, et le papier choisi
 * (feuille ou imprimante de caisse 80 mm). À fournir par la page qui imprime.
 */
@Injectable()
export class PosteRecu implements OnDestroy {
  private readonly papierStructure = inject(PapierService);
  private readonly document = inject(DOCUMENT);
  private readonly page = this.document.createElement('style');
  private feuille = 'A5';
  readonly structure = this.papierStructure.structure;
  readonly cachet = this.papierStructure.cachet;
  readonly format = signal<FormatRecu>(typeof localStorage !== 'undefined' && localStorage.getItem('keneyaso.recu.format') === 'TICKET' ? 'TICKET' : 'A5');

  constructor() {
    this.document.head.appendChild(this.page);
    this.appliquer();
    void this.papierStructure.charger();
  }

  ngOnDestroy(): void {
    this.page.remove();
  }

  choisir(format: FormatRecu): void {
    this.format.set(format);
    if (typeof localStorage !== 'undefined') localStorage.setItem('keneyaso.recu.format', format);
    this.appliquer();
  }

  /** Papier utilisé hors imprimante de caisse : A5 pour un reçu, A4 pour un relevé. */
  papier(feuille: 'A5' | 'A4'): void { this.feuille = feuille; this.appliquer(); }

  private appliquer(): void {
    this.page.textContent = this.format() === 'TICKET' ? '@page { size: 80mm auto; margin: 3mm; @bottom-right { content: none; } }' : `@page { size: ${this.feuille} portrait; margin: 10mm; }`;
  }
}
