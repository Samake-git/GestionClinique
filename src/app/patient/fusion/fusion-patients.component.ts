import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ApercuFusion, FicheFusion, PatientService } from '../../service/patient.service';
import { ChoixPatientComponent, PatientChoisi } from '../../shared/choix-patient.component';
import { ModaleComponent } from '../../shared/modale.component';

/**
 * Fusion de deux fiches d'un même patient enregistré deux fois.
 * On part de la fiche en double, on choisit la fiche à garder, on compare, puis on confirme avec un motif.
 */
@Component({
  selector: 'app-fusion-patients',
  standalone: true,
  imports: [ModaleComponent, ChoixPatientComponent, FormsModule, MatIconModule],
  template: `
    <app-modale [ouverte]="!!depart()" titre="Fusionner deux fiches" icone="call_merge" largeur="52rem" [occupee]="envoi()"
                sousTitre="Le même patient a été enregistré deux fois : tout son historique est réuni sur une seule fiche." (fermee)="fermer()">
      @if (!cible()) {
        <p class="aide">Fiche en double : <strong>{{ depart()?.prenom }} {{ depart()?.nom }}</strong> · {{ depart()?.numeroDossier }}.
          Cherchez maintenant la fiche à <strong>garder</strong>.</p>
        <app-choix-patient libelle="Fiche à garder" [patient]="null" (patientChange)="choisir($event)" />
      } @else {
        @if (chargement()) { <p class="aide">Comparaison des deux fiches…</p> }
        @if (erreur()) { <p class="alerte" role="alert">{{ erreur() }}</p> }
        @if (apercu(); as a) {
          <div class="comparaison">
            <section class="fiche garder">
              <h3><mat-icon aria-hidden="true">check_circle</mat-icon> Fiche gardée</h3>
              @for (l of lignes(a.garder); track l[0]) { <p><span>{{ l[0] }}</span><strong>{{ l[1] || '—' }}</strong></p> }
            </section>
            <button type="button" class="ui-button ui-icone inverser" (click)="inverser()" title="Garder plutôt l’autre fiche" aria-label="Inverser les deux fiches">
              <mat-icon aria-hidden="true">swap_horiz</mat-icon></button>
            <section class="fiche doublon">
              <h3><mat-icon aria-hidden="true">delete_sweep</mat-icon> Fiche en double (supprimée)</h3>
              @for (l of lignes(a.doublon); track l[0]) { <p><span>{{ l[0] }}</span><strong>{{ l[1] || '—' }}</strong></p> }
            </section>
          </div>
          <section class="bilan">
            <h3>Ce qui sera rattaché à la fiche {{ a.garder.numeroDossier }}</h3>
            @if (a.aDeplacer.length) {
              <ul>@for (e of a.aDeplacer; track e.libelle) { <li><strong>{{ e.nombre }}</strong> {{ e.libelle }}</li> }</ul>
            } @else { <p class="aide">La fiche en double n’a encore aucun historique.</p> }
            @if (a.completes.length) { <p class="aide">Champs vides complétés depuis la fiche en double : {{ a.completes.join(', ') }}.</p> }
          </section>
          @if (a.blocages.length) {
            @for (b of a.blocages; track b) { <p class="alerte" role="alert">{{ b }}</p> }
          } @else {
            <label class="ui-field"><span>Pourquoi fusionner ? <span aria-hidden="true">*</span></span>
              <input type="text" [(ngModel)]="motif" maxlength="300" placeholder="Ex. Inscrite deux fois à l’accueil, même téléphone">
            </label>
            <p class="aide"><mat-icon aria-hidden="true">info</mat-icon> La fiche en double est supprimée ; l’opération est notée dans le journal d’activité et ne peut pas être annulée.</p>
          }
        }
      }
      <ng-container actions>
        @if (cible()) { <button type="button" class="ui-button" (click)="cible.set(null); apercu.set(null)" [disabled]="envoi()">Changer de fiche</button> }
        <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi()">Annuler</button>
        @if (apercu(); as a) {
          <button type="button" class="ui-button primary" (click)="confirmer()" [disabled]="envoi() || !!a.blocages.length || !motif.trim()">
            <mat-icon aria-hidden="true">call_merge</mat-icon> {{ envoi() ? 'Fusion…' : 'Fusionner les fiches' }}</button>
        }
      </ng-container>
    </app-modale>
  `,
  styles: [`
    .aide { margin: 0; color: var(--muted); display: flex; gap: .35rem; align-items: center; }
    .aide mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; flex: none; }
    .alerte { margin: 0; padding: .6rem .8rem; border-radius: 10px; background: #fff0ef; color: #923137; }
    .comparaison { display: grid; grid-template-columns: 1fr auto 1fr; gap: .8rem; align-items: start; }
    .inverser { align-self: center; }
    .fiche { border: 1px solid var(--line); border-radius: 14px; padding: .8rem 1rem; display: grid; gap: .3rem; }
    .fiche.garder { border-color: #9ccfc6; background: #f3fbf9; }
    .fiche.doublon { background: #fbf8f7; }
    .fiche h3, .bilan h3 { margin: 0 0 .3rem; font-size: .95rem; display: flex; align-items: center; gap: .35rem; }
    .fiche.garder h3 mat-icon { color: var(--accent); }
    .fiche.doublon h3 mat-icon { color: #b42335; }
    .fiche p { margin: 0; display: flex; justify-content: space-between; gap: .6rem; font-size: .88rem; }
    .fiche p span { color: var(--muted); }
    .fiche p strong { text-align: right; font-weight: 600; }
    .bilan ul { margin: 0; padding-left: 1.1rem; columns: 2; }
    @media (max-width: 640px) { .comparaison { grid-template-columns: 1fr; } .inverser { justify-self: center; transform: rotate(90deg); } .bilan ul { columns: 1; } }
  `],
})
export class FusionPatientsComponent {
  private readonly service = inject(PatientService);
  /** Fiche en double d'où l'on part (bouton « Fusionner » de la liste). */
  readonly depart = input<PatientChoisi | null>(null);
  readonly fermee = output<void>();
  readonly fusionnee = output<string>();

  readonly cible = signal<PatientChoisi | null>(null);
  readonly apercu = signal<ApercuFusion | null>(null);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  motif = '';
  /** Sens de la fusion : par défaut la fiche choisie est gardée et celle de départ supprimée. */
  private readonly sens = signal<'normal' | 'inverse'>('normal');
  private readonly ids = computed(() => {
    const d = this.depart(), c = this.cible();
    if (!d || !c) return null;
    return this.sens() === 'normal' ? {doublon: d.id, garder: c.id} : {doublon: c.id, garder: d.id};
  });

  choisir(p: PatientChoisi | null): void {
    if (!p) return;
    if (p.id === this.depart()?.id) { this.erreur.set('Choisissez une autre fiche que celle en double.'); return; }
    this.cible.set(p);
    this.sens.set('normal');
    this.charger();
  }

  inverser(): void {
    this.sens.update(s => s === 'normal' ? 'inverse' : 'normal');
    this.charger();
  }

  private charger(): void {
    const ids = this.ids();
    if (!ids) return;
    this.erreur.set('');
    this.chargement.set(true);
    this.service.apercuFusion(ids.doublon, ids.garder).pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: a => this.apercu.set(a),
      error: e => { this.apercu.set(null); this.erreur.set(texte(e, 'Comparaison impossible.')); },
    });
  }

  lignes(f: FicheFusion): [string, string | null][] {
    const naissance = f.dateNaissance ? f.dateNaissance.slice(0, 10).split('-').reverse().join('/') : null;
    return [['Nom', `${f.prenom} ${f.nom}`], ['Dossier', f.numeroDossier], ['Sexe', f.sexe], ['Naissance', naissance],
      ['Téléphone', f.telephone], ['Adresse', f.adresse], ['Groupe sanguin', f.groupeSanguin], ['Profession', f.profession],
      ['Personne à prévenir', f.contactUrgence]];
  }

  confirmer(): void {
    const ids = this.ids();
    if (!ids || !this.motif.trim() || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    this.service.fusionner(ids.doublon, ids.garder, this.motif.trim()).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => { this.fusionnee.emit(r.message); this.reinitialiser(); },
      error: e => this.erreur.set(texte(e, 'Fusion impossible. Rien n’a été modifié.')),
    });
  }

  fermer(): void {
    if (this.envoi()) return;
    this.reinitialiser();
    this.fermee.emit();
  }

  private reinitialiser(): void {
    this.cible.set(null);
    this.apercu.set(null);
    this.erreur.set('');
    this.motif = '';
  }
}

function texte(e: any, defaut: string): string {
  return e?.error?.detail || (typeof e?.error === 'string' && e.status < 500 ? e.error : '') || defaut;
}
