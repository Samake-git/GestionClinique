import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { MouvementStock, PharmacieService } from '../service/pharmacie.service';
import { ServerPagesComponent } from '../shared/server-pages.component';

/** Tout ce qui a quitté le stock sans être vendu, et les écarts d'inventaire. */
@Component({
  selector: 'app-mouvements-stock',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, ServerPagesComponent],
  template: `
<section class="ui-panel" aria-label="Sorties et inventaires">
  <form class="ui-toolbar" (ngSubmit)="charger(0)">
    <label class="ui-field">Rechercher un produit ou un lot <input type="search" name="recherche" [(ngModel)]="recherche" maxlength="120"></label>
    <button class="ui-button" type="submit" [disabled]="occupe()"><mat-icon aria-hidden="true">search</mat-icon> Rechercher</button>
  </form>
  @if (erreur()) { <p class="ui-alerte" role="alert">Impossible de charger les mouvements. <button class="ui-button" type="button" (click)="charger(page())">Réessayer</button></p> }
  @else if (occupe() && !lignes().length) { <p role="status">Chargement…</p> }
  @else if (!lignes().length) {
    <div class="ui-etat-vide"><mat-icon aria-hidden="true">swap_vert</mat-icon><h3>Aucun mouvement</h3>
      <p>Les lots périmés, cassés ou perdus que vous sortez du stock, et les écarts d’inventaire, s’affichent ici. Les ventes sont dans chaque ordonnance.</p></div>
  } @else {
    <div class="data-table-scroll" tabindex="0" role="region" aria-label="Mouvements de stock">
      <table>
        <thead><tr><th scope="col">Date</th><th scope="col">Produit</th><th scope="col">Raison</th><th scope="col">Quantité</th><th scope="col">Par</th></tr></thead>
        <tbody>
          @for (m of lignes(); track m.id) {
            <tr>
              <td>{{ m.faitLe | date:'dd/MM/yyyy HH:mm' }}</td>
              <td><span class="table-person">{{ m.produit }}</span><span class="table-secondary">Lot {{ m.numeroLot }}</span></td>
              <td>{{ m.libelle }}<span class="table-secondary">{{ m.motif }}</span></td>
              <td><strong [class.moins]="m.variation < 0">{{ m.variation > 0 ? '+' : '' }}{{ m.variation }}</strong><span class="table-secondary">reste {{ m.stockApres }}</span></td>
              <td>{{ m.auteur }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  }
  @if (page() > 0 || suite()) { <app-server-pages [page]="page()" [count]="lignes().length" [hasNext]="suite()" [busy]="occupe()" label="Mouvements de stock" (navigate)="charger($event)" /> }
</section>`,
  styles: ['.moins { color: #b42335; }'],
})
export class MouvementsStockComponent implements OnInit {
  private readonly pharmacie = inject(PharmacieService);
  recherche = '';
  readonly lignes = signal<MouvementStock[]>([]);
  readonly page = signal(0);
  readonly suite = signal(false);
  readonly occupe = signal(false);
  readonly erreur = signal(false);

  ngOnInit(): void { this.charger(0); }

  charger(page: number): void {
    this.occupe.set(true);
    this.erreur.set(false);
    this.pharmacie.mouvementsStock(this.recherche.trim(), page).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: ({items, suite}) => { this.lignes.set(items); this.suite.set(suite); this.page.set(page); },
      error: () => this.erreur.set(true),
    });
  }
}
