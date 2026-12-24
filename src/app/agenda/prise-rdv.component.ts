import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize, map, Subscription } from 'rxjs';
import { AgendaService, Journee, Medecin, Rdv } from '../service/agenda.service';
import { messageErreur } from '../shared/message-erreur';
import { AuthService } from '../service/auth.service';
import { TicketService } from '../service/ticket.service';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ChoixMedecinComponent } from '../shared/choix-medecin.component';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ModaleComponent } from '../shared/modale.component';

/** Ce qu'on sait déjà en ouvrant la fenêtre : heure cliquée dans l'agenda, patient en consultation, rendez-vous à déplacer. */
export interface DepartRdv { rdv?: Rdv; patient?: PatientChoisi; patientFixe?: boolean; medecinId?: number | null; jour?: string; heure?: string; motif?: string; }

/** Fenêtre « Nouveau rendez-vous » / « Déplacer », la même depuis l'agenda, la consultation et le dossier. */
@Component({
  selector: 'app-prise-rdv',
  standalone: true,
  imports: [ModaleComponent, FormsModule, MatIconModule, CalendrierComponent, ChoixMedecinComponent, ChoixPatientComponent],
  template: `
<app-modale [ouverte]="!!depart()" [titre]="depart()?.rdv ? 'Déplacer ou corriger le rendez-vous' : 'Nouveau rendez-vous'"
  [sousTitre]="depart()?.rdv ? depart()!.rdv!.patient : ''" icone="event" largeur="46rem" [occupee]="envoi()" (fermee)="fermee.emit()">
  <form id="form-rdv" class="ui-grille" (ngSubmit)="enregistrer()">
    @if (!depart()?.rdv) {
      <app-choix-patient class="large" [patient]="patient()" [source]="source" [verrouille]="!!depart()?.patientFixe" [focusAuto]="!depart()?.patient"
                         (patientChange)="patient.set($event)" />
    }
    @if (depart()) { <app-choix-medecin class="large" libelle="Avec quel médecin ?" montre="rien" [sagesFemmes]="true" [medecinId]="medecinId()" (medecinChange)="choisirMedecin($event)" /> }
    <label class="ui-field">Jour
      <app-calendrier mode="champ" [jour]="jour()" (jourChange)="choisirJour($event)" [min]="aujourdhui" libelle="Jour du rendez-vous" /></label>
    <label class="ui-field">Durée
      <select name="duree" [ngModel]="duree()" (ngModelChange)="duree.set(+$event); chargerHeures()">
        @for (d of durees; track d) { <option [ngValue]="d">{{ d < 60 ? d + ' minutes' : d === 60 ? '1 heure' : '1 heure 30' }}</option> }
      </select></label>

    <div class="large heures">
      <strong class="titre">Heure</strong>
      @if (!medecinId()) { <p class="aide">Choisissez d’abord le médecin : ses heures libres s’affichent ici.</p> }
      @else if (chargement()) { <p class="aide" role="status">Recherche des heures libres…</p> }
      @else {
        @if (journee()?.heures?.length) {
          <div class="grille" role="group" aria-label="Heures proposées">
            @for (h of journee()!.heures; track h.heure) {
              <button type="button" [class.choisi]="heure() === h.heure.slice(0, 5) && !horsPlanning()" [disabled]="h.etat !== 'LIBRE'" (click)="choisirHeure(h.heure)"
                      [attr.aria-pressed]="heure() === h.heure.slice(0, 5)" [title]="h.etat === 'PRIS' ? 'Déjà prise' : h.etat === 'PASSE' ? 'Heure passée' : 'Libre'">
                {{ h.heure.slice(0, 5) }}</button>
            }
          </div>
          @if (!reste()) { <p class="aide">Toutes les heures publiées ce jour-là sont prises ou passées.</p> }
        } @else { <p class="aide">Ce médecin n’a pas publié d’heures de consultation ce jour-là.</p> }
        <label class="hors"><input type="checkbox" name="hors" [ngModel]="horsPlanning()" (ngModelChange)="horsPlanning.set($event); heure.set('')">
          Donner une autre heure, en dehors du planning</label>
        @if (horsPlanning()) {
          <input class="ui-input libre" type="time" name="libre" [ngModel]="heure()" (ngModelChange)="heure.set($event)" aria-label="Heure du rendez-vous">
        }
      }
    </div>
    <label class="ui-field large">Raison de la visite (facultatif)
      <input name="motif" maxlength="255" [ngModel]="motif()" (ngModelChange)="motif.set($event)" placeholder="Ex. contrôle de tension, résultat d’analyse"></label>
  </form>
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermee.emit()" [disabled]="envoi()">Fermer</button>
    <button type="submit" form="form-rdv" class="ui-button primary" [disabled]="envoi()">
      <mat-icon aria-hidden="true">event_available</mat-icon>{{ envoi() ? 'Enregistrement…' : depart()?.rdv ? 'Enregistrer' : 'Donner ce rendez-vous' }}</button>
  </ng-container>
</app-modale>`,
  styles: [`
    .heures { display: grid; gap: .5rem; }
    .titre { font-size: .875rem; }
    .grille { display: flex; flex-wrap: wrap; gap: .4rem; }
    .grille button { min-width: 4.6rem; min-height: 42px; border: 1px solid var(--line); border-radius: 10px; background: #fff; font: inherit; font-weight: 700;
      font-variant-numeric: tabular-nums; color: var(--ink); cursor: pointer; }
    .grille button:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
    .grille button:disabled { background: #f1f4f3; color: #93a19e; text-decoration: line-through; cursor: default; }
    .grille button.choisi { background: var(--accent); border-color: var(--accent); color: #fff; }
    .aide { margin: 0; color: var(--muted); font-size: .9rem; }
    .hors { display: inline-flex; gap: .5rem; align-items: center; font-size: .9rem; min-height: 40px; cursor: pointer; }
    .hors input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
    .libre { max-width: 10rem; }
  `],
})
export class PriseRdvComponent {
  private readonly agenda = inject(AgendaService);
  private readonly tickets = inject(TicketService);
  private readonly auth = inject(AuthService);
  readonly depart = input<DepartRdv | null>(null);
  readonly fermee = output<void>();
  readonly enregistre = output<Rdv>();
  readonly aujourdhui = isoAujourdhui();
  readonly durees = [15, 20, 30, 45, 60, 90];
  /** L'accueil cherche dans sa propre liste de patients ; les autres dans l'annuaire. */
  readonly source = (this.auth.hasPermission('ACCUEIL.CREATE') || this.auth.hasPermission('ACCUEIL.UPDATE'))
    ? (terme: string) => this.tickets.rechercherPatients(terme).pipe(map(p => p.slice(0, 8))) : null;

  readonly patient = signal<PatientChoisi | null>(null);
  readonly medecinId = signal<number | null>(null);
  readonly jour = signal('');
  readonly duree = signal(30);
  readonly heure = signal('');
  readonly motif = signal('');
  readonly horsPlanning = signal(false);
  readonly journee = signal<Journee | null>(null);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  private demande?: Subscription;

  constructor() {
    effect(() => {
      const d = this.depart();
      untracked(() => { if (d) this.preparer(d); });
    });
  }

  private preparer(d: DepartRdv): void {
    const r = d.rdv;
    this.erreur.set('');
    this.patient.set(d.patient ?? null);
    this.medecinId.set(r?.medecinId ?? d.medecinId ?? null);
    this.jour.set(r && r.jour >= this.aujourdhui ? r.jour : d.jour && d.jour >= this.aujourdhui ? d.jour : this.aujourdhui);
    const minutes = r ? enMinutes(r.fin) - enMinutes(r.debut) : 30;
    this.duree.set(this.durees.includes(minutes) ? minutes : 30);
    this.heure.set((r?.debut ?? d.heure ?? '').slice(0, 5));
    this.motif.set(r?.motif ?? d.motif ?? '');
    this.horsPlanning.set(!!r?.horsPlanning);
    this.chargerHeures(true);
  }

  choisirMedecin(m: Medecin | null): void { this.medecinId.set(m?.id ?? null); this.heure.set(''); this.chargerHeures(); }
  choisirJour(jour: string): void { this.jour.set(jour); this.heure.set(''); this.chargerHeures(); }
  choisirHeure(h: string): void { this.heure.set(h.slice(0, 5)); this.horsPlanning.set(false); this.erreur.set(''); }
  reste(): boolean { return !!this.journee()?.heures.some(h => h.etat === 'LIBRE'); }

  chargerHeures(garder = false): void {
    this.demande?.unsubscribe();
    this.journee.set(null);
    const medecin = this.medecinId();
    if (!medecin || !this.jour()) return;
    this.chargement.set(true);
    this.demande = this.agenda.heures(medecin, this.jour(), this.duree(), this.depart()?.rdv?.id ?? 0).pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: j => {
        this.journee.set(j);
        const h = this.heure();
        // L'heure cliquée dans l'agenda reste choisie si elle est encore libre ; sinon elle devient une heure hors planning.
        if (h && !j.heures.some(x => x.heure.slice(0, 5) === h && x.etat === 'LIBRE')) { if (garder) this.horsPlanning.set(true); else this.heure.set(''); }
      },
      error: e => this.erreur.set(messageErreur(e, 'Les heures libres n’ont pas pu être chargées.')),
    });
  }

  enregistrer(): void {
    if (this.envoi()) return;
    const rdv = this.depart()?.rdv, medecinId = this.medecinId();
    if (!rdv && !this.patient()) { this.erreur.set('Choisissez le patient.'); return; }
    if (!medecinId) { this.erreur.set('Choisissez le médecin.'); return; }
    if (!this.jour() || !this.heure()) { this.erreur.set('Choisissez le jour et l’heure.'); return; }
    const d = {medecinId, patientId: this.patient()?.id, jour: this.jour(), debut: this.heure(), duree: this.duree(), motif: this.motif().trim(),
      horsPlanning: this.horsPlanning()};
    this.erreur.set('');
    this.envoi.set(true);
    (rdv ? this.agenda.deplacer(rdv.id, d) : this.agenda.prendre(d)).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => this.enregistre.emit(r),
      error: e => {
        this.erreur.set(messageErreur(e, 'Le rendez-vous n’a pas pu être enregistré.'));
        if (e?.status === 409) { this.heure.set(''); this.chargerHeures(); }
      },
    });
  }
}

function enMinutes(h: string): number { const [a, b] = h.split(':').map(Number); return a * 60 + b; }
