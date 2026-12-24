import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { messageErreur } from '../shared/message-erreur';
import { Lot, PharmacieService, TypeSortie } from '../service/pharmacie.service';
import { ModaleComponent } from '../shared/modale.component';

export interface DepartSortie { lot: Lot; inventaire?: boolean; }

/** Sortie hors vente (périmé, cassé…) ou comptage d'un lot. Le stock n'est jamais corrigé sans laisser de trace. */
@Component({
  selector: 'app-sortie-stock',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent],
  template: `
<app-modale [ouverte]="!!depart()" [titre]="depart()?.inventaire ? 'Compter ce lot' : 'Sortir du stock'" [icone]="depart()?.inventaire ? 'fact_check' : 'remove_shopping_cart'"
  largeur="36rem" [sousTitre]="depart() ? depart()!.lot.produit + ' · lot ' + depart()!.lot.numeroLot + ' · ' + depart()!.lot.disponible + ' en stock' : ''"
  [occupee]="envoi()" (fermee)="fermee.emit()">
  @if (depart(); as d) {
    <form id="form-sortie-stock" class="ui-grille" (ngSubmit)="enregistrer()">
      @if (!d.inventaire) {
        <fieldset class="ui-choix-groupe large"><legend>Pourquoi ?</legend>
          @for (t of types; track t.cle) {
            <label class="ui-choix"><input type="radio" name="type" [value]="t.cle" [ngModel]="type()" (ngModelChange)="type.set($event)" [disabled]="t.cle === 'PERIME' && !d.lot.expire"> {{ t.libelle }}</label>
          }
        </fieldset>
        <label class="ui-field">Quantité à sortir
          <input type="number" name="quantite" min="1" [max]="d.lot.disponible" step="1" inputmode="numeric" required [ngModel]="quantite()" (ngModelChange)="quantite.set($event)"></label>
        <p class="reste">Il restera <strong>{{ reste() }}</strong></p>
      } @else {
        <label class="ui-field">Quantité comptée sur l’étagère
          <input type="number" name="compte" min="0" step="1" inputmode="numeric" required [ngModel]="quantite()" (ngModelChange)="quantite.set($event)"></label>
        <p class="reste" [class.ecart]="ecart() !== 0">{{ ecart() === 0 ? 'Aucun écart' : ecart() > 0 ? ecart() + ' de plus que prévu' : -ecart() + ' manquant(s)' }}</p>
      }
      <label class="ui-field large">Explication {{ motifRequis() ? '' : '(facultatif)' }}
        <input name="motif" maxlength="300" [required]="motifRequis()" [ngModel]="motif()" (ngModelChange)="motif.set($event)"
               [placeholder]="d.inventaire ? 'Ex. inventaire du mois' : 'Ex. flacon tombé, carton remis au dépôt'"></label>
    </form>
  }
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermee.emit()" [disabled]="envoi()">Annuler</button>
    <button type="submit" form="form-sortie-stock" class="ui-button primary" [disabled]="envoi()">{{ envoi() ? 'Enregistrement…' : depart()?.inventaire ? 'Valider le comptage' : 'Sortir du stock' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`.reste { align-self: end; margin: 0 0 .6rem; color: var(--muted); } .reste strong { color: var(--ink); } .ecart { color: #8f540c; font-weight: 700; }`],
})
export class SortieStockComponent {
  private readonly pharmacie = inject(PharmacieService);
  readonly depart = input<DepartSortie | null>(null);
  readonly fermee = output<void>();
  readonly enregistre = output<{lot: Lot; message: string}>();
  readonly types: {cle: TypeSortie; libelle: string}[] = [
    {cle: 'PERIME', libelle: 'Périmé'}, {cle: 'CASSE', libelle: 'Cassé ou abîmé'}, {cle: 'PERTE', libelle: 'Perdu ou volé'},
    {cle: 'USAGE_INTERNE', libelle: 'Utilisé par l’établissement'}, {cle: 'RETOUR_FOURNISSEUR', libelle: 'Rendu au fournisseur'}];
  readonly type = signal<TypeSortie>('CASSE');
  readonly quantite = signal<number | null>(null);
  readonly motif = signal('');
  readonly envoi = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      const d = this.depart();
      untracked(() => {
        if (!d) return;
        this.erreur.set('');
        this.motif.set('');
        this.type.set(d.lot.expire ? 'PERIME' : 'CASSE');
        // Un lot périmé sort en entier ; un lot compté part du stock affiché.
        this.quantite.set(d.lot.expire || d.inventaire ? d.lot.disponible : null);
      });
    });
  }

  reste(): number { return Math.max(0, (this.depart()?.lot.disponible ?? 0) - (this.quantite() ?? 0)); }
  ecart(): number { return (this.quantite() ?? this.depart()?.lot.disponible ?? 0) - (this.depart()?.lot.disponible ?? 0); }
  motifRequis(): boolean { return this.depart()?.inventaire ? this.ecart() !== 0 : this.type() === 'PERTE'; }

  enregistrer(): void {
    const d = this.depart(), n = this.quantite();
    if (!d || this.envoi()) return;
    if (n === null || !Number.isSafeInteger(n) || n < (d.inventaire ? 0 : 1)) { this.erreur.set('Indiquez une quantité entière.'); return; }
    if (!d.inventaire && n > d.lot.disponible) { this.erreur.set(`Il n’y a que ${d.lot.disponible} unité(s) dans ce lot.`); return; }
    if (this.motifRequis() && !this.motif().trim()) { this.erreur.set('Expliquez en quelques mots.'); return; }
    this.erreur.set('');
    this.envoi.set(true);
    const motif = this.motif().trim() || null;
    (d.inventaire ? this.pharmacie.inventorier(d.lot.id, n, d.lot.disponible, motif) : this.pharmacie.sortir(d.lot.id, this.type(), n, motif))
      .pipe(finalize(() => this.envoi.set(false))).subscribe({
        next: lot => this.enregistre.emit({lot, message: `${lot.produit}, lot ${lot.numeroLot} : ${lot.disponible} en stock.`}),
        error: e => this.erreur.set(messageErreur(e, 'Le stock n’a pas pu être modifié.')),
      });
  }
}
