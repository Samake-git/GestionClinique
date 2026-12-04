import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Etiquette, LaboratoireService } from '../service/laboratoire.service';
import { Barre, code128 } from './code128';

interface EtiquetteImprimee extends Etiquette { barres: Barre[]; largeur: number; }

/** Étiquettes d’échantillon à coller sur les tubes : code-barres, identité, examens, urgence. */
@Component({
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, RouterLink],
  templateUrl: './etiquettes.component.html',
  styleUrl: './etiquettes.component.css',
})
export class EtiquettesComponent implements OnInit, OnDestroy {
  private readonly labo = inject(LaboratoireService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private stylePage?: HTMLStyleElement;
  etiquettes: EtiquetteImprimee[] = [];
  format: 'rouleau' | 'planche' = 'rouleau';
  copies = 1;
  chargement = true;
  erreur = '';
  consultationId?: number;

  ngOnInit(): void {
    const ids = (this.route.snapshot.queryParamMap.get('ids') ?? '').split(',').map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
    if (!ids.length) {
      this.chargement = false;
      this.erreur = 'Aucun échantillon à étiqueter.';
      return;
    }
    const format = localStorage.getItem('keneyaso.etiquettes.format');
    if (format === 'planche' || format === 'rouleau') this.format = format;
    this.reglerPage();
    this.labo.etiquettes(ids).pipe(finalize(() => this.chargement = false)).subscribe({
      next: etiquettes => {
        this.etiquettes = etiquettes.map(e => ({...e, ...code128(e.code)}));
        this.consultationId = etiquettes[0]?.consultationId;
      },
      error: erreur => this.erreur = erreur.error?.detail || 'Impossible de préparer les étiquettes.',
    });
  }

  get feuilles(): EtiquetteImprimee[] {
    const copies = Math.min(Math.max(Math.round(this.copies) || 1, 1), 5);
    return this.etiquettes.flatMap(e => Array.from({length: copies}, () => e));
  }

  changerFormat(): void {
    localStorage.setItem('keneyaso.etiquettes.format', this.format);
    this.reglerPage();
  }

  /** Taille de page d’impression : une étiquette par page sur rouleau, planche A4 sinon. */
  private reglerPage(): void {
    if (!this.stylePage) {
      this.stylePage = this.document.createElement('style');
      this.document.head.appendChild(this.stylePage);
    }
    this.stylePage.textContent = this.format === 'rouleau' ? '@page { size: 50mm 30mm; margin: 0; }' : '@page { size: A4; margin: 8mm; }';
  }

  ngOnDestroy(): void {
    this.stylePage?.remove();
  }

  sexe(e: Etiquette): string {
    return e.sexe === 'F' ? 'F' : e.sexe === 'M' ? 'M' : '';
  }

  imprimer(): void {
    window.print();
  }
}
