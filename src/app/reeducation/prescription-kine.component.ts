import { Component, EventEmitter, inject, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import {
  Cote, FichePrescription, libellesCotes, libellesSpecialites, libellesTechniques, messageErreur, Prescription, Priorite, ReeducationService,
  Specialite, Technique,
} from '../service/reeducation.service';
import { ModaleComponent } from '../shared/modale.component';
import { ChoixDiagnosticComponent } from './choix-diagnostic.component';

/**
 * Prescription de rééducation par le médecin, depuis sa consultation : diagnostic CIM-10, zone et côté, nombre et rythme des séances,
 * techniques souhaitées, objectifs et précautions. Elle arrive dans la file d'attente du centre de kinésithérapie.
 */
@Component({
  selector: 'app-prescription-kine',
  standalone: true,
  imports: [FormsModule, MatIconModule, ModaleComponent, ChoixDiagnosticComponent],
  template: `
    <app-modale [ouverte]="ouverte" titre="Prescrire la rééducation" icone="accessible_forward" largeur="48rem"
      [sousTitre]="patientNom + (consultationId ? ' · consultation nº ' + consultationId : '')" [occupee]="occupe" (fermee)="fermer()">
      <form id="form-prescription-kine" class="formulaire" (ngSubmit)="envoyer()">
        @if (dejaEnAttente) {
          <p class="ui-info"><mat-icon aria-hidden="true">info</mat-icon> Une prescription de rééducation de ce patient attend déjà d’être accueillie au centre.</p>
        }
        <div class="ui-field"><span>Diagnostic <small class="facultatif">· CIM-10</small></span>
          <app-choix-diagnostic [code]="fiche.diagnosticCode" [libelle]="diagnosticLibelle" (choisi)="choisirDiagnostic($event)" /></div>
        <div class="ui-grille">
          <label class="ui-field">Domaine
            <select name="specialite" [(ngModel)]="fiche.specialite">
              @for (s of specialites; track s[0]) { <option [ngValue]="s[0]">{{ s[1] }}</option> }
            </select></label>
          <label class="ui-field"><span>Zone <small class="facultatif">· facultatif</small></span>
            <input name="zone" [(ngModel)]="fiche.zone" maxlength="80" placeholder="Ex. genou, épaule, rachis lombaire"></label>
        </div>
        <div class="ui-field"><span>Côté</span>
          <div class="segment" role="radiogroup" aria-label="Côté">
            @for (c of cotes; track c[0]) {
              <button type="button" role="radio" [attr.aria-checked]="fiche.cote === c[0]" [class.choisi]="fiche.cote === c[0]" (click)="fiche.cote = c[0]">{{ c[1] }}</button>
            }
          </div></div>
        <label class="ui-field">Indication (ce que le kiné doit savoir)
          <input name="indication" [(ngModel)]="fiche.indication" maxlength="300" required
            placeholder="Ex. rééducation après ostéosynthèse du poignet droit, appui libre"></label>
        <div class="ui-grille trois">
          <label class="ui-field">Nombre de séances <input type="number" name="seances" [(ngModel)]="fiche.seances" min="1" max="200"></label>
          <label class="ui-field">Par semaine <input type="number" name="parSemaine" [(ngModel)]="fiche.seancesParSemaine" min="1" max="7"></label>
          <div class="ui-field"><span>Urgence</span>
            <div class="segment" role="radiogroup" aria-label="Priorité">
              <button type="button" role="radio" [attr.aria-checked]="fiche.priorite === 'ROUTINE'" [class.choisi]="fiche.priorite === 'ROUTINE'" (click)="fiche.priorite = 'ROUTINE'">Normale</button>
              <button type="button" role="radio" [attr.aria-checked]="fiche.priorite === 'PRIORITAIRE'" [class.choisi]="fiche.priorite === 'PRIORITAIRE'"
                class="prioritaire" (click)="fiche.priorite = 'PRIORITAIRE'">Prioritaire</button>
            </div></div>
        </div>
        <fieldset>
          <legend>Techniques souhaitées <small class="facultatif">· le kiné adapte selon son bilan</small></legend>
          <div class="puces">
            @for (t of techniques; track t[0]) {
              <button type="button" [class.choisi]="fiche.techniques.includes(t[0])" [attr.aria-pressed]="fiche.techniques.includes(t[0])" (click)="basculer(t[0])">{{ t[1] }}</button>
            }
          </div>
        </fieldset>
        <div class="ui-grille">
          <label class="ui-field"><span>Objectifs attendus <small class="facultatif">· facultatif</small></span>
            <textarea name="objectifs" [(ngModel)]="fiche.objectifs" maxlength="1000" rows="2" placeholder="Ex. récupérer la flexion, reprise de la marche sans aide"></textarea></label>
          <label class="ui-field"><span>Précautions <small class="facultatif">· facultatif</small></span>
            <textarea name="precautions" [(ngModel)]="fiche.precautions" maxlength="500" rows="2" placeholder="Ex. pas d’appui 6 semaines, diabète, HTA"></textarea></label>
        </div>
        @if (erreur) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
      </form>
      <ng-container actions>
        <button class="ui-button" type="button" (click)="fermer()" [disabled]="occupe">Annuler</button>
        <button class="ui-button primary" type="submit" form="form-prescription-kine" [disabled]="occupe || !valide">
          {{ occupe ? 'Envoi…' : 'Envoyer au centre de rééducation' }}</button>
      </ng-container>
    </app-modale>
  `,
  styles: `
    .formulaire { display: grid; gap: 1rem; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { margin-bottom: .45rem; font-weight: 700; font-size: .9rem; }
    .facultatif { color: var(--muted); font-weight: 400; }
    .ui-grille.trois { grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); }
    .segment { display: inline-flex; flex-wrap: wrap; gap: .25rem; padding: .2rem; border-radius: 11px; background: #f1f5f5; }
    .segment button { padding: .45rem .8rem; border: 0; border-radius: 8px; background: none; font: inherit; font-weight: 600; font-size: .85rem; cursor: pointer; }
    .segment button.choisi { background: #fff; color: #0e5f73; box-shadow: 0 1px 3px #0f2b2a24; }
    .segment button.prioritaire.choisi { background: #c2410c; color: #fff; }
    .puces { display: flex; flex-wrap: wrap; gap: .3rem; }
    .puces button { padding: .35rem .7rem; border: 1px solid var(--control-line); border-radius: 99px; background: #fff; font: inherit; font-size: .8rem; cursor: pointer; }
    .puces button.choisi { border-color: #0e7490; background: #0e7490; color: #fff; }
    textarea { resize: vertical; }
    .ui-info { display: flex; align-items: center; gap: .4rem; margin: 0; }
  `,
})
export class PrescriptionKineComponent implements OnChanges {
  private readonly service = inject(ReeducationService);
  @Input() ouverte = false;
  @Input() patientId: number | null = null;
  @Input() patientNom = '';
  @Input() consultationId: number | null = null;
  @Output() readonly fermee = new EventEmitter<void>();
  @Output() readonly envoyee = new EventEmitter<Prescription>();

  readonly specialites = Object.entries(libellesSpecialites) as [Specialite, string][];
  readonly techniques = Object.entries(libellesTechniques) as [Technique, string][];
  readonly cotes = Object.entries(libellesCotes) as [Cote, string][];
  fiche: FichePrescription = this.vide();
  diagnosticLibelle: string | null = null;
  occupe = false;
  erreur = '';
  dejaEnAttente = false;

  get valide(): boolean {
    const f = this.fiche;
    const entier = (n: number | null, min: number, max: number) => n === null || (Number.isSafeInteger(n) && n >= min && n <= max);
    return !!this.patientId && f.indication.trim().length >= 3 && entier(f.seances, 1, 200) && entier(f.seancesParSemaine, 1, 7);
  }

  ngOnChanges(): void {
    if (!this.ouverte || !this.patientId) return;
    this.fiche = this.vide();
    this.diagnosticLibelle = null;
    this.erreur = '';
    this.dejaEnAttente = false;
    this.service.prescriptionsDuPatient(this.patientId).subscribe({
      next: l => this.dejaEnAttente = l.some(p => p.statut === 'EN_ATTENTE'), error: () => undefined,
    });
  }

  choisirDiagnostic(c: {code: string; libelle: string; chapitre?: string} | null): void {
    this.fiche.diagnosticCode = c?.code ?? null;
    this.diagnosticLibelle = c?.libelle ?? null;
    if (!c) return;
    if (!this.fiche.indication.trim()) this.fiche.indication = c.libelle;
    // Domaine proposé d'après le chapitre CIM-10 : le médecin peut le changer.
    const lettre = c.code[0];
    const domaine: Partial<Record<string, Specialite>> = {G: 'NEUROLOGIQUE', I: 'NEUROLOGIQUE', M: 'RHUMATOLOGIQUE', S: 'ORTHOPEDIQUE',
      T: 'ORTHOPEDIQUE', J: 'RESPIRATOIRE', N: 'PERINEALE', Q: 'PEDIATRIQUE', P: 'PEDIATRIQUE', F: 'PEDIATRIQUE'};
    if (c.code.startsWith('Z96') || c.code.startsWith('Z89')) this.fiche.specialite = 'POST_OPERATOIRE';
    else if (domaine[lettre]) this.fiche.specialite = domaine[lettre]!;
  }

  basculer(t: Technique): void {
    const l = this.fiche.techniques;
    this.fiche.techniques = l.includes(t) ? l.filter(x => x !== t) : [...l, t];
  }

  envoyer(): void {
    if (!this.valide || this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    const t = (s: string | null) => s?.trim() || null;
    const f = this.fiche;
    this.service.prescrire({...f, patientId: this.patientId!, consultationId: this.consultationId, indication: f.indication.trim(),
      zone: t(f.zone), objectifs: t(f.objectifs), precautions: t(f.precautions)}).subscribe({
      next: p => { this.occupe = false; this.envoyee.emit(p); },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'La prescription n’a pas pu être envoyée.'); },
    });
  }

  fermer(): void { if (!this.occupe) this.fermee.emit(); }

  private vide(): FichePrescription {
    return {patientId: this.patientId ?? 0, consultationId: this.consultationId, specialite: 'ORTHOPEDIQUE', diagnosticCode: null, indication: '',
      zone: null, cote: 'SANS_OBJET', seances: 10, seancesParSemaine: 3, techniques: [], objectifs: null, precautions: null,
      priorite: 'ROUTINE' as Priorite};
  }
}
