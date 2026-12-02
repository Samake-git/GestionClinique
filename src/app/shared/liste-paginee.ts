import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, Observable, Subject, Subscription } from 'rxjs';
import { DemandePage, PageResultat } from './table-pages.component';

/**
 * État d'une liste paginée par le serveur : recherche (attente de 300 ms après la frappe),
 * page courante, total et chargement. Une seule requête à la fois : une nouvelle annule la précédente.
 *
 *   readonly liste = new ListePaginee((q, page, taille) => this.service.page(q, page, taille), inject(DestroyRef));
 */
export class ListePaginee<T> {
  items: T[] = [];
  total = 0;
  recherche = '';
  chargement = false;
  /** Vrai tant que la toute première page n'est pas arrivée (affiche « Chargement… » au lieu d'un tableau vide). */
  premierChargement = true;
  erreur = false;
  demande: DemandePage;
  private readonly saisies = new Subject<string>();
  private requete?: Subscription;

  constructor(
    private readonly source: (q: string, page: number, taille: number) => Observable<PageResultat<T>>,
    destroy: DestroyRef,
    taille = 25,
  ) {
    this.demande = {page: 0, taille};
    this.saisies.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(destroy)).subscribe(terme => {
      this.recherche = terme;
      this.demande = {...this.demande, page: 0};
      this.charger();
    });
    destroy.onDestroy(() => this.requete?.unsubscribe());
  }

  filtrer(saisie: string): void { this.saisies.next(saisie.trim()); }

  changerPage(demande: DemandePage): void {
    this.demande = demande;
    this.charger();
  }

  /** Recharge la page courante (après une création, une modification ou une suppression). */
  charger(): void {
    this.requete?.unsubscribe();
    this.chargement = true;
    this.erreur = false;
    this.requete = this.source(this.recherche, this.demande.page, this.demande.taille).subscribe({
      next: resultat => {
        // La dernière ligne d'une page a été supprimée : on revient à la page précédente.
        if (!resultat.contenu.length && this.demande.page > 0 && resultat.total > 0) {
          this.demande = {...this.demande, page: Math.max(0, Math.ceil(resultat.total / this.demande.taille) - 1)};
          this.charger();
          return;
        }
        this.items = resultat.contenu;
        this.total = resultat.total;
        this.terminer();
      },
      error: () => { this.erreur = true; this.terminer(); },
    });
  }

  private terminer(): void {
    this.chargement = false;
    this.premierChargement = false;
  }
}
