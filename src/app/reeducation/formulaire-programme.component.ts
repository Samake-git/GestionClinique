import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { aujourdhui, Cote, FicheProgramme, libellesCotes, libellesSpecialites, Specialite, Therapeute } from '../service/reeducation.service';
import { ChoixDiagnosticComponent } from './choix-diagnostic.component';

/** Champs d'un programme de rééducation (indication, prescription, séances, tarif), partagés par l'ouverture et la modification. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  selector: 'app-formulaire-programme',
  standalone: true,
  imports: [CalendrierComponent, FormsModule, ChoixDiagnosticComponent],
  template: `
    @let f = fiche();
    <fieldset>
      <legend>Indication</legend>
      <div class="ui-grille">
        <label class="ui-field">Domaine
          <select name="specialite" [(ngModel)]="f.specialite">
            @for (s of specialites; track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }
          </select></label>
        <label class="ui-field"><span>Zone traitée <small class="facultatif">· facultatif</small></span>
          <input name="zone" [(ngModel)]="f.zone" maxlength="80" placeholder="Ex. genou gauche, rachis lombaire"></label>
        <div class="ui-field large"><span>Diagnostic médical <small class="facultatif">· CIM-10 de l’OMS</small></span>
          <app-choix-diagnostic [code]="f.diagnosticCode ?? null" [libelle]="diagnosticLibelle()" (choisi)="f.diagnosticCode = $event?.code ?? null; libelleChoisi = $event?.libelle ?? null" /></div>
        <label class="ui-field">Côté atteint
          <select name="cote" [(ngModel)]="f.cote">
            <option [ngValue]="null">—</option>
            @for (c of cotes; track c[0]) { <option [ngValue]="c[0]">{{ c[1] }}</option> }
          </select></label>
        <label class="ui-field large">Motif de la rééducation
          <input name="indication" [(ngModel)]="f.indication" maxlength="300" required
            placeholder="Ex. entorse grave de la cheville droite, hémiplégie après AVC…"></label>
        <label class="ui-field large"><span>Objectifs <small class="facultatif">· facultatif</small></span>
          <textarea name="objectifs" [(ngModel)]="f.objectifs" maxlength="1000" rows="2"
            placeholder="Ex. marcher sans canne, reprendre le travail, retrouver 90° de flexion"></textarea></label>
        <label class="ui-field large"><span>Précautions et contre-indications <small class="facultatif">· facultatif</small></span>
          <input name="precautions" [(ngModel)]="f.precautions" maxlength="500"
            placeholder="Ex. pas d’appui avant J45, HTA instable, ostéoporose, pas d’électrothérapie (pacemaker)"></label>
      </div>
    </fieldset>

    <fieldset>
      <legend>Prescription médicale</legend>
      <div class="ui-grille">
        <label class="ui-field"><span>Médecin prescripteur <small class="facultatif">· facultatif</small></span>
          <input name="prescripteur" [(ngModel)]="f.prescripteur" maxlength="120" placeholder="Dr …"></label>
        <label class="ui-field"><span>Date de la prescription <small class="facultatif">· facultatif</small></span>
          <app-calendrier mode="champ" name="datePrescription" [(ngModel)]="f.datePrescription" [max]="jour"></app-calendrier></label>
        <label class="ui-choix large"><input type="checkbox" name="prescriptionRecue" [(ngModel)]="f.prescriptionRecue">
          J’ai l’ordonnance de rééducation (original ou copie) — exigée par les assurances</label>
      </div>
    </fieldset>

    <fieldset>
      <legend>Séances</legend>
      <div class="ui-grille trois">
        <label class="ui-field">Séances prescrites
          <input type="number" name="seancesPrevues" [(ngModel)]="f.seancesPrevues" min="1" max="200" required></label>
        <label class="ui-field">Par semaine
          <input type="number" name="seancesParSemaine" [(ngModel)]="f.seancesParSemaine" min="1" max="7"></label>
        <label class="ui-field">Durée (minutes)
          <input type="number" name="dureeSeanceMinutes" [(ngModel)]="f.dureeSeanceMinutes" min="10" max="240" step="5"></label>
        <label class="ui-field">Début
          <app-calendrier mode="champ" name="dateDebut" [(ngModel)]="f.dateDebut"></app-calendrier></label>
        <label class="ui-field deux">Kinésithérapeute référent
          <select name="therapeuteId" [(ngModel)]="f.therapeuteId">
            <option [ngValue]="null">— À attribuer —</option>
            @for (t of therapeutes(); track t.id) { <option [ngValue]="t.id">{{ t.nom }}{{ t.role === 'KINESITHERAPEUTE' ? '' : ' (' + role(t.role) + ')' }}</option> }
          </select></label>
      </div>
    </fieldset>

    <fieldset>
      <legend>Tarif</legend>
      <div class="ui-choix-groupe" role="radiogroup" aria-label="Mode de facturation">
        <label class="ui-choix"><input type="radio" name="facturation" value="A_LA_SEANCE" [(ngModel)]="f.facturation"> À la séance</label>
        <label class="ui-choix"><input type="radio" name="facturation" value="FORFAIT" [(ngModel)]="f.facturation"> Forfait pour tout le programme</label>
      </div>
      <div class="ui-grille">
        @if (f.facturation === 'FORFAIT') {
          <label class="ui-field">Montant du forfait (FCFA)
            <input type="number" name="montantForfait" [(ngModel)]="f.montantForfait" min="1" step="500" required></label>
        } @else {
          <label class="ui-field">Prix d’une séance (FCFA)
            <input type="number" name="tarifSeance" [(ngModel)]="f.tarifSeance" min="0" step="500"></label>
        }
        <p class="calcul" aria-live="polite">
          @if (f.facturation === 'FORFAIT') {
            Le forfait est dû dès l’ouverture ; le patient peut le payer en plusieurs fois.
            @if (f.montantForfait && f.seancesPrevues) { <span>Soit <strong>{{ fcfa(f.montantForfait / f.seancesPrevues) }}</strong> par séance.</span> }
          } @else {
            Seules les séances faites sont dues ; le patient peut payer d’avance.
            @if (f.tarifSeance && f.seancesPrevues) { <span>Total prévu : <strong>{{ fcfa(f.tarifSeance * f.seancesPrevues) }}</strong>.</span> }
          }
        </p>
      </div>
    </fieldset>
  `,
  styles: [`
    :host { display: grid; gap: 1.1rem; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: .6rem; }
    legend { margin-bottom: .45rem; font-weight: 700; font-size: .9rem; color: #0e5f73; }
    .ui-grille.trois { grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); }
    .large { grid-column: 1 / -1; }
    .deux { grid-column: span 2; }
    .ui-choix.large { font-weight: 500; }
    .calcul { display: grid; align-content: center; gap: .2rem; margin: 0; padding: .6rem .8rem; border-radius: 12px; background: #eaf5f8;
      color: #0e4f60; font-size: .88rem; }
    .facultatif { color: var(--muted); font-weight: 400; }
    textarea { width: 100%; resize: vertical; min-height: 3.5rem !important; }
    @media (max-width: 600px) { .deux { grid-column: 1 / -1; } }
  `],
})
export class FormulaireProgrammeComponent {
  readonly fiche = input.required<FicheProgramme>();
  readonly therapeutes = input<Therapeute[]>([]);
  readonly specialites = Object.entries(libellesSpecialites) as [Specialite, string][];
  readonly jour = aujourdhui();
  readonly cotes = Object.entries(libellesCotes) as [Cote, string][];
  /** Libellé du diagnostic déjà enregistré, affiché à la modification. */
  readonly libelleInitial = input<string | null>(null);
  libelleChoisi: string | null = null;

  diagnosticLibelle(): string | null { return this.libelleChoisi ?? this.libelleInitial(); }

  role(r: string): string { return r === 'MEDECIN' ? 'médecin' : r === 'ADMIN' ? 'administrateur' : r.toLowerCase(); }

  fcfa(n: number): string { return `${Math.round(n).toLocaleString('fr-FR')} FCFA`; }
}

export function ficheProgrammeVide(): FicheProgramme {
  return {specialite: 'ORTHOPEDIQUE', indication: '', zone: null, prescripteur: null, prescriptionRecue: false, datePrescription: null,
    therapeuteId: null, objectifs: null, seancesPrevues: 10, seancesParSemaine: 3, dureeSeanceMinutes: 45, tarifSeance: null,
    facturation: 'A_LA_SEANCE', montantForfait: null, dateDebut: aujourdhui(), diagnosticCode: null, cote: null, precautions: null};
}

export function ficheProgrammeValide(f: FicheProgramme): boolean {
  const entier = (n: number | null, min: number, max: number) => n !== null && Number.isSafeInteger(n) && n >= min && n <= max;
  return !!f.indication.trim() && entier(f.seancesPrevues, 1, 200)
    && (f.seancesParSemaine === null || entier(f.seancesParSemaine, 1, 7))
    && (f.dureeSeanceMinutes === null || entier(f.dureeSeanceMinutes, 10, 240))
    && (f.facturation === 'FORFAIT' ? entier(f.montantForfait, 1, 10_000_000_000) : f.tarifSeance === null || entier(f.tarifSeance, 0, 10_000_000_000));
}

/** Corps envoyé au serveur : textes vides ramenés à null. */
export function ficheProgrammeNettoyee(f: FicheProgramme): FicheProgramme {
  const t = (s: string | null) => s?.trim() || null;
  return {...f, indication: f.indication.trim(), zone: t(f.zone), prescripteur: t(f.prescripteur), objectifs: t(f.objectifs),
    datePrescription: f.datePrescription || null, dateDebut: f.dateDebut || null, precautions: t(f.precautions ?? null),
    diagnosticCode: f.diagnosticCode || null, cote: f.cote ?? null,
    montantForfait: f.facturation === 'FORFAIT' ? f.montantForfait : null};
}
