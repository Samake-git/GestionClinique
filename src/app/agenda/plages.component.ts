import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { AgendaService, Plage } from '../service/agenda.service';
import { messageErreur } from '../shared/message-erreur';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ChoixMedecinComponent } from '../shared/choix-medecin.component';
import { ModaleComponent } from '../shared/modale.component';

export interface DepartPlage { plage?: Plage; medecinId: number | null; jour: string; choixMedecin: boolean; }
const SEMAINE = [['MONDAY', 'Lun'], ['TUESDAY', 'Mar'], ['WEDNESDAY', 'Mer'], ['THURSDAY', 'Jeu'], ['FRIDAY', 'Ven'], ['SATURDAY', 'Sam'], ['SUNDAY', 'Dim']] as const;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Jour et heures proposés : jamais des heures déjà passées. En fin de journée, on propose le lendemain matin. */
export function proposer(jour: string, maintenant: Date): [string, string, string] {
  const aujourdhui = iso(maintenant), h = maintenant.getHours();
  if (jour > aujourdhui || h < 8) return [jour < aujourdhui ? aujourdhui : jour, '08:00', '12:00'];
  if (h < 11) return [aujourdhui, `${String(h + 1).padStart(2, '0')}:00`, '12:00'];
  if (h < 17) return [aujourdhui, `${h + 1}:00`, '18:00'];
  return [iso(new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1, 12)), '08:00', '12:00'];
}

/** Heures de consultation d'un médecin : un seul jour, ou les mêmes jours chaque semaine. */
@Component({
  selector: 'app-plages',
  standalone: true,
  imports: [ModaleComponent, FormsModule, MatIconModule, CalendrierComponent, ChoixMedecinComponent],
  template: `
<app-modale [ouverte]="!!depart()" [titre]="depart()?.plage ? 'Modifier ces heures de consultation' : 'Publier des heures de consultation'"
  [sousTitre]="depart()?.plage ? depart()!.plage!.medecin : 'Les rendez-vous se donnent sur ces heures.'" icone="edit_calendar" largeur="42rem" [occupee]="envoi()" (fermee)="fermee.emit()">
  <form id="form-plages" class="ui-grille" (ngSubmit)="enregistrer()">
    @if (!depart()?.plage) {
      @if (depart()?.choixMedecin) {
        <app-choix-medecin class="large" libelle="Heures de quel médecin ?" montre="rien" [sagesFemmes]="true" [medecinId]="medecinId()" (medecinChange)="medecinId.set($event?.id ?? null)" />
      }
      <label class="ui-field large">{{ repeter() ? 'À partir du' : 'Jour' }}
        <app-calendrier mode="champ" [jour]="jour()" (jourChange)="jour.set($event)" [min]="aujourdhui" libelle="Jour" /></label>
    }
    <label class="ui-field">De <input type="time" name="debut" required [ngModel]="debut()" (ngModelChange)="debut.set($event)"></label>
    <label class="ui-field">À <input type="time" name="fin" required [ngModel]="fin()" (ngModelChange)="fin.set($event)"></label>
    @if (!depart()?.plage) {
      <label class="repeter large"><input type="checkbox" name="repeter" [ngModel]="repeter()" (ngModelChange)="repeter.set($event)"> Répéter chaque semaine</label>
      @if (repeter()) {
        <fieldset class="ui-choix-groupe large"><legend>Quels jours ?</legend>
          @for (j of semaine; track j[0]) {
            <label class="ui-choix"><input type="checkbox" [checked]="jours().includes(j[0])" (change)="basculer(j[0])"> {{ j[1] }}</label>
          }
        </fieldset>
        <label class="ui-field large">Jusqu’au
          <app-calendrier mode="champ" [jour]="jusquau()" (jourChange)="jusquau.set($event)" [min]="jour()" libelle="Dernier jour" /></label>
      }
    }
  </form>
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermee.emit()" [disabled]="envoi()">Annuler</button>
    <button type="submit" form="form-plages" class="ui-button primary" [disabled]="envoi()">{{ envoi() ? 'Enregistrement…' : depart()?.plage ? 'Enregistrer' : 'Publier' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .repeter { display: inline-flex; gap: .5rem; align-items: center; min-height: 40px; cursor: pointer; font-weight: 600; }
    .repeter input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  `],
})
export class PlagesComponent {
  private readonly agenda = inject(AgendaService);
  readonly depart = input<DepartPlage | null>(null);
  readonly fermee = output<void>();
  /** Le jour concerné : l'agenda s'y place, pour voir tout de suite les heures publiées. */
  readonly enregistre = output<{message: string; jour: string}>();
  readonly aujourdhui = isoAujourdhui();
  readonly semaine = SEMAINE;
  readonly medecinId = signal<number | null>(null);
  readonly jour = signal('');
  readonly debut = signal('');
  readonly fin = signal('');
  readonly repeter = signal(false);
  readonly jours = signal<string[]>([]);
  readonly jusquau = signal('');
  readonly envoi = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      const d = this.depart();
      untracked(() => {
        if (!d) return;
        const [jour, debut, fin] = d.plage ? [d.jour, d.plage.debut.slice(0, 5), d.plage.fin.slice(0, 5)] : proposer(d.jour, new Date());
        this.erreur.set('');
        this.medecinId.set(d.medecinId);
        this.jour.set(jour);
        this.debut.set(debut);
        this.fin.set(fin);
        this.repeter.set(false);
        this.jours.set(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']);
        const [a, m, j] = jour.split('-').map(Number), dernier = new Date(a, m, j, 12);
        this.jusquau.set(iso(dernier));
      });
    });
  }

  basculer(jour: string): void { this.jours.update(l => l.includes(jour) ? l.filter(x => x !== jour) : [...l, jour]); }

  enregistrer(): void {
    const d = this.depart();
    if (!d || this.envoi()) return;
    if (!d.plage && d.choixMedecin && !this.medecinId()) { this.erreur.set('Choisissez le médecin.'); return; }
    if (!this.debut() || !this.fin() || this.fin() <= this.debut()) { this.erreur.set('L’heure de fin doit être après l’heure de début.'); return; }
    if (!d.plage && this.repeter() && !this.jours().length) { this.erreur.set('Cochez au moins un jour de la semaine.'); return; }
    const demande = {medecinId: this.medecinId(), jour: d.plage?.jour ?? this.jour(), debut: this.debut(), fin: this.fin(),
      jusquau: this.repeter() ? this.jusquau() : null, jours: this.repeter() ? this.jours() : null};
    this.erreur.set('');
    this.envoi.set(true);
    const echec = (e: unknown) => this.erreur.set(messageErreur(e, 'Ces heures n’ont pas pu être enregistrées.'));
    if (d.plage) this.agenda.modifierPlage(d.plage.id, demande).pipe(finalize(() => this.envoi.set(false)))
      .subscribe({next: () => this.enregistre.emit({message: 'Heures modifiées.', jour: demande.jour}), error: echec});
    else this.agenda.publier(demande).pipe(finalize(() => this.envoi.set(false))).subscribe({next: r => this.enregistre.emit({message: r.message, jour: demande.jour}), error: echec});
  }
}
