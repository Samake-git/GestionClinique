import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FicheGrossesse, libellesRisques, Risque, sa } from '../service/maternite.service';

/** Champs d'une grossesse (dates, antécédents obstétricaux, risques), partagés par l'ouverture et la modification. */
@Component({
  selector: 'app-formulaire-grossesse',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    @let f = fiche();
    <fieldset class="dates">
      <legend>Datation</legend>
      <div class="ui-choix-groupe" role="radiogroup" aria-label="Datation de la grossesse">
        <label class="ui-choix"><input type="radio" name="datation" value="ddr" [(ngModel)]="datation" (ngModelChange)="f.termePrevu = null"> Dernières règles</label>
        <label class="ui-choix"><input type="radio" name="datation" value="echo" [(ngModel)]="datation" (ngModelChange)="f.ddr = null"> Terme échographique</label>
      </div>
      <div class="ui-grille">
        @if (datation === 'ddr') {
          <label class="ui-field">Date des dernières règles
            <input type="date" name="ddr" [(ngModel)]="f.ddr" [max]="aujourdhui" required></label>
        } @else {
          <label class="ui-field">Terme prévu (échographie)
            <input type="date" name="termePrevu" [(ngModel)]="f.termePrevu" required></label>
        }
        <div class="calcul" aria-live="polite">
          @if (terme) {
            <span>Terme prévu <strong>{{ terme | date:'d MMMM y':'':'fr' }}</strong></span>
            <span>Aujourd’hui <strong>{{ ageTexte }}</strong></span>
          } @else { <span>Le terme et l’âge gestationnel se calculent ici.</span> }
        </div>
      </div>
    </fieldset>

    <fieldset>
      <legend>Antécédents obstétricaux</legend>
      <div class="compteurs">
        <label class="ui-field">Gestité <input type="number" name="gestite" [(ngModel)]="f.gestite" min="1" max="25" required
          title="Nombre de grossesses, celle-ci comprise"></label>
        <label class="ui-field">Parité <input type="number" name="parite" [(ngModel)]="f.parite" min="0" max="24"
          title="Nombre d’accouchements antérieurs"></label>
        <label class="ui-field">Enfants vivants <input type="number" name="vivants" [(ngModel)]="f.enfantsVivants" min="0" max="30"></label>
        <label class="ui-field">Avortements <input type="number" name="avortements" [(ngModel)]="f.avortements" min="0" max="24"></label>
        <label class="ui-field">Césariennes <input type="number" name="cesariennes" [(ngModel)]="f.cesariennes" min="0" max="10"></label>
      </div>
      @if (incoherent) { <p class="ui-erreur-champ">Parité + avortements ne peuvent dépasser la gestité moins un.</p> }
    </fieldset>

    <fieldset>
      <legend>Facteurs de risque</legend>
      <div class="ui-choix-groupe">
        @for (r of risques; track r[0]) {
          <label class="ui-choix"><input type="checkbox" [checked]="f.risques.includes(r[0])" (change)="basculer(r[0])"> {{ r[1] }}</label>
        }
      </div>
    </fieldset>

    <label class="ui-field"><span>Antécédents et remarques <small class="facultatif">· facultatif</small></span>
      <textarea name="antecedents" [(ngModel)]="f.antecedents" maxlength="1000" rows="2"
        placeholder="Ex. césarienne en 2023 pour souffrance fœtale, allergie…"></textarea></label>
  `,
  styles: [`
    :host { display: grid; gap: 1rem; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: .6rem; }
    legend { margin-bottom: .45rem; font-weight: 600; font-size: .875rem; }
    .calcul { display: grid; align-content: center; gap: .15rem; padding: .6rem .8rem; border-radius: 12px; background: #fdf2f6;
      color: #7a2950; font-size: .9rem; }
    .calcul strong { color: #5b1638; }
    .compteurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: .6rem; }
    .facultatif { color: var(--muted); font-weight: 400; }
    textarea { width: 100%; resize: vertical; }
  `],
})
export class FormulaireGrossesseComponent {
  readonly fiche = input.required<FicheGrossesse>();
  readonly risques = Object.entries(libellesRisques) as [Risque, string][];
  readonly aujourdhui = new Date().toISOString().slice(0, 10);
  datation: 'ddr' | 'echo' = 'ddr';

  ngOnInit(): void { this.datation = this.fiche().ddr || !this.fiche().termePrevu ? 'ddr' : 'echo'; }

  get terme(): string | null {
    const f = this.fiche();
    if (f.termePrevu) return f.termePrevu;
    if (!f.ddr) return null;
    const d = new Date(`${f.ddr}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 280);
    return d.toISOString().slice(0, 10);
  }

  get ageTexte(): string {
    const terme = this.terme;
    if (!terme) return '';
    const jours = Math.round((Date.parse(`${this.aujourdhui}T12:00:00Z`) - Date.parse(`${terme}T12:00:00Z`)) / 86_400_000) + 280;
    return jours < 0 ? 'pas encore commencée' : sa(jours);
  }

  get incoherent(): boolean {
    const f = this.fiche();
    return !!f.gestite && (f.parite ?? 0) + (f.avortements ?? 0) > f.gestite - 1;
  }

  basculer(r: Risque): void {
    const f = this.fiche();
    f.risques = f.risques.includes(r) ? f.risques.filter(x => x !== r) : [...f.risques, r];
  }
}

export function ficheVide(): FicheGrossesse {
  return {ddr: null, termePrevu: null, gestite: 1, parite: 0, enfantsVivants: 0, avortements: 0, cesariennes: 0, risques: [], antecedents: null};
}

export function ficheValide(f: FicheGrossesse): boolean {
  return !!(f.ddr || f.termePrevu) && !!f.gestite && f.gestite >= 1 && (f.parite ?? 0) + (f.avortements ?? 0) <= f.gestite - 1
    && (f.cesariennes ?? 0) <= (f.parite ?? 0);
}
