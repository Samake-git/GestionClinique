import { Component, computed, input, model } from '@angular/core';
import { Choix } from '../service/maternite.service';

/** Liste déroulante groupée par grands types (médical, chirurgical…) ; chaque choix devient une étiquette retirable. */
@Component({
  selector: 'app-choix-groupes',
  standalone: true,
  template: `
    <div class="ajout">
      <select [attr.aria-label]="titre()" (change)="ajouter($event)">
        <option value="">{{ invite() }}</option>
        @for (g of groupes(); track g.nom) {
          <optgroup [label]="g.nom">
            @for (c of g.choix; track c.code) {
              <option [value]="c.code" [disabled]="valeur().includes(c.code)">{{ c.libelle }}{{ valeur().includes(c.code) ? ' ✓' : '' }}</option>
            }
          </optgroup>
        }
      </select>
    </div>
    @if (coches().length) {
      <ul class="etiquettes" [attr.aria-label]="titre() + ' cochés'">
        @for (c of coches(); track c.code) {
          <li [class.danger]="c.groupe === 'DANGER'">
            @if (c.groupe && c.groupe !== 'DANGER') { <small>{{ c.groupe }}</small> }
            {{ c.libelle }}
            <button type="button" (click)="retirer(c.code)" [attr.aria-label]="'Retirer ' + c.libelle">×</button>
          </li>
        }
      </ul>
    } @else { <p class="vide">{{ vide() }}</p> }
  `,
  styles: [`
    :host { display: grid; gap: .5rem; }
    select { width: 100%; }
    .etiquettes { display: flex; flex-wrap: wrap; gap: .4rem; margin: 0; padding: 0; list-style: none; }
    .etiquettes li { display: inline-flex; align-items: center; gap: .35rem; padding: .25rem .3rem .25rem .65rem; border-radius: 999px;
      background: #fdf2f6; color: #5b1638; font-size: .85rem; border: 1px solid #f3cfe0; }
    .etiquettes li.danger { background: #fdecec; color: #8a1c1c; border-color: #f5c2c2; }
    .etiquettes small { color: #a0567a; font-size: .7rem; text-transform: uppercase; letter-spacing: .03em; }
    .etiquettes button { border: 0; background: transparent; color: inherit; cursor: pointer; font-size: 1rem; line-height: 1;
      padding: 0 .3rem; border-radius: 50%; }
    .etiquettes button:hover { background: rgba(0,0,0,.08); }
    .vide { margin: 0; color: var(--muted); font-size: .85rem; }
  `],
})
export class ChoixGroupesComponent {
  readonly choix = input.required<Choix[]>();
  readonly valeur = model<string[]>([]);
  readonly titre = input('Choix');
  readonly invite = input('— Ajouter —');
  readonly vide = input('Aucun élément coché.');

  readonly groupes = computed(() => {
    const groupes: {nom: string; choix: Choix[]}[] = [];
    for (const c of this.choix()) {
      const nom = c.groupe === 'DANGER' ? 'Signes de danger' : c.groupe ?? 'Autres';
      let g = groupes.find(x => x.nom === nom);
      if (!g) groupes.push(g = {nom, choix: []});
      g.choix.push(c);
    }
    return groupes;
  });
  readonly coches = computed(() => this.choix().filter(c => this.valeur().includes(c.code)));

  ajouter(e: Event): void {
    const select = e.target as HTMLSelectElement;
    const code = select.value;
    select.value = '';
    if (code && !this.valeur().includes(code)) this.valeur.set([...this.valeur(), code]);
  }

  retirer(code: string): void { this.valeur.set(this.valeur().filter(c => c !== code)); }
}
