import { DatePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { FicheGrossesse, libellesRisques, MaterniteService, Risque, sa } from '../service/maternite.service';
import { ChoixGroupesComponent } from './choix-groupes.component';

/** Champs d'une grossesse (dates, antécédents, IIG, VAT, risques), partagés par l'ouverture et la modification. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  selector: 'app-formulaire-grossesse',
  standalone: true,
  imports: [CalendrierComponent, FormsModule, DatePipe, ChoixGroupesComponent],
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
            <app-calendrier mode="champ" name="ddr" [(ngModel)]="f.ddr" [max]="aujourdhui" required></app-calendrier></label>
        } @else {
          <label class="ui-field">Terme prévu (échographie)
            <app-calendrier mode="champ" name="termePrevu" [(ngModel)]="f.termePrevu" required></app-calendrier></label>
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
      <div class="compteurs">
        <label class="ui-field">Dernier accouchement
          <app-calendrier mode="champ" name="dernierAccouchement" [(ngModel)]="f.dernierAccouchement" [max]="aujourdhui"
            [disabled]="!f.parite" [title]="f.parite ? '' : 'Seulement si la parité est d’au moins 1'"></app-calendrier></label>
        <div class="calcul" [class.alerte]="iig !== null && iig < 24" aria-live="polite">
          @if (iig !== null) {
            <span>Intervalle intergénésique</span>
            <strong>{{ iig }} mois{{ iig < 24 ? ' · court (< 2 ans)' : '' }}</strong>
          } @else { <span>L’IIG se calcule à partir du dernier accouchement.</span> }
        </div>
        <label class="ui-field">VAT reçues avant <input type="number" name="vatAnterieures" [(ngModel)]="f.vatAnterieures" min="0" max="5"
          title="Doses de vaccin antitétanique reçues avant cette grossesse (carnet de vaccination)"></label>
        <label class="ui-field">Taille (cm) <input type="number" name="tailleMere" [(ngModel)]="f.tailleMere" min="100" max="220"></label>
      </div>
    </fieldset>

    <fieldset>
      <legend>Antécédents personnels et familiaux</legend>
      @if (referentiels(); as r) {
        <app-choix-groupes [choix]="r.antecedents" [(valeur)]="f.antecedentsCoches" titre="Antécédents"
          invite="— Ajouter un antécédent (médical, chirurgical, obstétrical…) —" vide="Aucun antécédent coché." />
      } @else { <p class="vide">Chargement des antécédents…</p> }
      <p class="aide">Les antécédents à risque (HTA, diabète, asthme, cardiopathie, césarienne…) cochent le facteur de risque correspondant.</p>
    </fieldset>

    <fieldset>
      <legend>Facteurs de risque</legend>
      <div class="ui-choix-groupe">
        @for (r of risques; track r[0]) {
          <label class="ui-choix"><input type="checkbox" [checked]="f.risques.includes(r[0])" (change)="basculer(r[0])"> {{ r[1] }}</label>
        }
      </div>
    </fieldset>

    <label class="ui-field"><span>Précisions et remarques <small class="facultatif">· facultatif</small></span>
      <textarea name="antecedents" [(ngModel)]="f.antecedents" maxlength="1000" rows="2"
        placeholder="Ex. césarienne en 2023 pour souffrance fœtale, allergie à la pénicilline…"></textarea></label>
  `,
  styles: [`
    :host { display: grid; gap: 1rem; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: .6rem; }
    legend { margin-bottom: .45rem; font-weight: 600; font-size: .875rem; }
    .calcul { display: grid; align-content: center; gap: .15rem; padding: .6rem .8rem; border-radius: 12px; background: #fdf2f6;
      color: #7a2950; font-size: .9rem; }
    .calcul strong { color: #5b1638; }
    .calcul.alerte { background: #fff4e5; color: #8a4b00; }
    .calcul.alerte strong { color: #8a4b00; }
    .compteurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: .6rem; }
    .facultatif, .vide, .aide { color: var(--muted); font-weight: 400; }
    .aide, .vide { margin: 0; font-size: .8rem; }
    textarea { width: 100%; resize: vertical; }
  `],
})
export class FormulaireGrossesseComponent {
  readonly fiche = input.required<FicheGrossesse>();
  readonly referentiels = toSignal(inject(MaterniteService).referentiels());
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

  /** Début de grossesse (DDR, ou terme − 280 jours). */
  get debut(): string | null {
    const f = this.fiche();
    if (f.ddr) return f.ddr;
    if (!f.termePrevu) return null;
    const d = new Date(`${f.termePrevu}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 280);
    return d.toISOString().slice(0, 10);
  }

  /** Intervalle intergénésique en mois, entre le dernier accouchement et le début de cette grossesse. */
  get iig(): number | null {
    const f = this.fiche();
    const debut = this.debut;
    if (!f.dernierAccouchement || !debut || !f.parite) return null;
    const a = new Date(`${f.dernierAccouchement}T12:00:00Z`);
    const b = new Date(`${debut}T12:00:00Z`);
    let mois = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
    if (b.getUTCDate() < a.getUTCDate()) mois--;
    return mois < 0 ? null : mois;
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
  return {ddr: null, termePrevu: null, gestite: 1, parite: 0, enfantsVivants: 0, avortements: 0, cesariennes: 0, risques: [], antecedents: null,
    antecedentsCoches: [], dernierAccouchement: null, vatAnterieures: null, tailleMere: null};
}

export function ficheValide(f: FicheGrossesse): boolean {
  return !!(f.ddr || f.termePrevu) && !!f.gestite && f.gestite >= 1 && (f.parite ?? 0) + (f.avortements ?? 0) <= f.gestite - 1
    && (f.cesariennes ?? 0) <= (f.parite ?? 0) && (f.vatAnterieures == null || (f.vatAnterieures >= 0 && f.vatAnterieures <= 5));
}

/** Fiche de modification pré-remplie avec tout le dossier. */
export function ficheDe(d: {ddr: string | null; termePrevu: string; gestite: number; parite: number; enfantsVivants: number;
  avortements: number; cesariennes: number; risques: Risque[]; antecedents: string | null; antecedentsCoches: string[];
  dernierAccouchement: string | null; vatAnterieures: number | null; tailleMere: number | null}): FicheGrossesse {
  return {ddr: d.ddr, termePrevu: d.ddr ? null : d.termePrevu, gestite: d.gestite, parite: d.parite, enfantsVivants: d.enfantsVivants,
    avortements: d.avortements, cesariennes: d.cesariennes, risques: [...d.risques], antecedents: d.antecedents,
    antecedentsCoches: [...d.antecedentsCoches], dernierAccouchement: d.dernierAccouchement, vatAnterieures: d.vatAnterieures,
    tailleMere: d.tailleMere};
}
