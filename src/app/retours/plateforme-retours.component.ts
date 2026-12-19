import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ApiAbonnement } from '../abonnement/api-abonnement.service';
import {
  erreurRetour, iconeType, libelleType, libelleUrgence, Retour, StatutRetour, STATUTS, SyntheseRetours,
} from './retours.models';

/** Côté Keneyaso : les problèmes et idées envoyés par toutes les structures, à traiter et à qui répondre. */
@Component({
  selector: 'app-plateforme-retours',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule],
  template: `
    <section class="ui-page">
      <header class="ui-heading">
        <div>
          <h1>Retours des structures</h1>
          <p>Problèmes, difficultés et idées remontés par les cliniques. Répondez : la structure voit votre réponse dans son espace.</p>
        </div>
      </header>

      <div class="compteurs" role="tablist" aria-label="Filtrer par statut">
        @for (f of filtres(); track f.valeur) {
          <button type="button" role="tab" class="compteur" [class.actif]="filtre() === f.valeur" [attr.aria-selected]="filtre() === f.valeur"
            (click)="filtrer(f.valeur)"><strong>{{ f.nombre }}</strong><span>{{ f.libelle }}</span></button>
        }
      </div>

      <div class="ui-panel">
        <div class="outils">
          <label class="ui-field">Rechercher
            <input [(ngModel)]="recherche" placeholder="Structure, titre, partie de l’application…"></label>
          <label class="ui-field">Type
            <select [(ngModel)]="typeFiltre">
              <option value="">Tous</option><option value="PROBLEME">Problèmes</option><option value="AMELIORATION">Idées</option>
              <option value="QUESTION">Questions</option><option value="AUTRE">Autres</option>
            </select></label>
        </div>
        @if (erreur()) { <p class="notice ko" role="alert">{{ erreur() }}</p> }
        @if (chargement()) { <p class="muted" role="status">Chargement…</p> }
        @else if (!visibles().length) { <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Aucun retour ici.</p></div> }
        <ul class="liste">
          @for (r of visibles(); track r.id) {
            <li class="retour" [class.bloquant]="r.urgence === 'BLOQUANT' || r.urgence === 'HAUTE'">
              <div class="haut">
                <span class="icone"><mat-icon aria-hidden="true">{{ iconeType(r.type) }}</mat-icon></span>
                <div class="titre">
                  <strong>{{ r.titre }}</strong>
                  <small><b>{{ r.structureNom }}</b> · {{ r.auteurNom }}@if (r.auteurRole) { ({{ r.auteurRole }}) } ·
                    {{ libelleType(r.type) }} · {{ r.module }} · nº {{ r.id }} · {{ r.creeLe | date:'dd/MM/yyyy HH:mm' }}</small>
                </div>
                @if (r.type === 'PROBLEME') { <span class="urgence" [class]="'urgence u-' + r.urgence">{{ libelleUrgence(r.urgence) }}</span> }
                <span [class]="'statut ' + statuts[r.statut].classe">{{ r.statut === 'NOUVEAU' ? 'Nouveau' : statuts[r.statut].libelle }}</span>
              </div>
              <p class="description">{{ r.description }}</p>
              @if (r.page) { <small class="muted">Écran : {{ r.page }}</small> }
              @if (ouvert() === r.id) {
                <form class="reponse-form" (ngSubmit)="repondre(r)">
                  <label class="ui-field">Réponse à la structure
                    <textarea name="reponse" rows="4" maxlength="3000" [(ngModel)]="reponse"
                      placeholder="Ce que vous avez fait, ce que la structure doit faire, ou pourquoi l’idée n’est pas retenue."></textarea></label>
                  <div class="ligne">
                    <label class="ui-field">Nouveau statut
                      <select name="statut" [(ngModel)]="statut">
                        <option value="EN_COURS">En cours de traitement</option><option value="RESOLU">Résolu</option>
                        <option value="NON_RETENU">Non retenu</option><option value="NOUVEAU">Nouveau</option>
                      </select></label>
                    <button type="button" class="ui-button" (click)="ouvert.set(null)">Annuler</button>
                    <button type="submit" class="ui-button primary" [disabled]="envoi()">
                      <mat-icon aria-hidden="true">send</mat-icon>{{ envoi() ? 'Envoi…' : 'Envoyer' }}</button>
                  </div>
                </form>
              } @else {
                @if (r.reponse) {
                  <div class="reponse"><strong>Votre réponse</strong> <small class="muted">{{ r.reponduLe | date:'dd/MM/yyyy HH:mm' }}
                    · {{ r.reponseLue ? 'lue par la structure' : 'pas encore lue' }}</small><p>{{ r.reponse }}</p></div>
                }
                <div class="actions">
                  @if (r.statut === 'NOUVEAU') { <button type="button" class="ui-button" (click)="prendre(r)">Prendre en charge</button> }
                  <button type="button" class="ui-button primary" (click)="ouvrir(r)">
                    <mat-icon aria-hidden="true">reply</mat-icon>{{ r.reponse ? 'Compléter la réponse' : 'Répondre' }}</button>
                </div>
              }
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: [`
    .compteurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: .7rem; margin-bottom: 1rem; }
    .compteur { display: grid; gap: .1rem; text-align: left; padding: .8rem 1rem; border: 1px solid var(--line); border-radius: 14px;
      background: var(--surface); font: inherit; cursor: pointer; color: var(--ink); }
    .compteur strong { font-size: 1.6rem; }
    .compteur span { color: var(--muted); font-size: .85rem; }
    .compteur.actif { border-color: var(--accent); background: var(--accent-soft); }
    .outils { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); gap: .8rem; margin-bottom: 1rem; }
    @media (max-width: 640px) { .outils { grid-template-columns: 1fr; } }
    .notice.ko { background: #fdecee; color: #9b2836; padding: .6rem .8rem; border-radius: 10px; }
    .liste { list-style: none; margin: 0; padding: 0; display: grid; gap: .8rem; }
    .retour { border: 1px solid var(--line); border-radius: 12px; padding: .85rem; display: grid; gap: .5rem; }
    .retour.bloquant { border-left: 4px solid #c0392b; }
    .haut { display: flex; gap: .6rem; align-items: flex-start; flex-wrap: wrap; }
    .icone { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); flex: none; }
    .titre { flex: 1 1 18rem; display: grid; gap: .15rem; min-width: 0; }
    .titre small { color: var(--muted); }
    .statut, .urgence { font-size: .78rem; font-weight: 600; padding: .2rem .6rem; border-radius: 999px; white-space: nowrap; }
    .statut.nouveau { background: #eef2f7; color: #36506b; }
    .statut.en-cours { background: #fff1d6; color: #7a4b00; }
    .statut.resolu { background: #e2f4ef; color: #0b5a4f; }
    .statut.non-retenu { background: #f1eeee; color: #5f4b4b; }
    .urgence { background: #f3f6f5; color: var(--muted); }
    .urgence.u-HAUTE { background: #fff1d6; color: #7a4b00; }
    .urgence.u-BLOQUANT { background: #fdecee; color: #9b2836; }
    .description { margin: 0; white-space: pre-line; }
    .reponse { background: var(--surface-muted); border-left: 3px solid var(--accent); border-radius: 8px; padding: .6rem .8rem; }
    .reponse p { margin: .35rem 0 0; white-space: pre-line; }
    .actions { display: flex; gap: .5rem; justify-content: flex-end; flex-wrap: wrap; }
    .reponse-form { display: grid; gap: .7rem; }
    .reponse-form .ligne { display: flex; gap: .6rem; align-items: end; flex-wrap: wrap; justify-content: flex-end; }
    .reponse-form .ligne .ui-field { flex: 1 1 12rem; max-width: 16rem; margin-right: auto; }
    .vide { display: grid; justify-items: center; color: var(--muted); padding: 1.5rem; }
  `],
})
export class PlateformeRetoursComponent implements OnInit {
  private readonly api = inject(ApiAbonnement);
  readonly statuts = STATUTS;
  readonly libelleType = libelleType;
  readonly libelleUrgence = libelleUrgence;
  readonly iconeType = iconeType;

  readonly synthese = signal<SyntheseRetours | null>(null);
  readonly filtre = signal<StatutRetour | ''>('NOUVEAU');
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly envoi = signal(false);
  readonly ouvert = signal<number | null>(null);
  recherche = '';
  typeFiltre = '';
  reponse = '';
  statut: StatutRetour = 'RESOLU';

  readonly filtres = computed(() => {
    const s = this.synthese();
    return [
      {valeur: 'NOUVEAU' as const, libelle: 'Nouveaux', nombre: s?.nouveaux ?? 0},
      {valeur: 'EN_COURS' as const, libelle: 'En cours', nombre: s?.enCours ?? 0},
      {valeur: 'RESOLU' as const, libelle: 'Résolus', nombre: s?.resolus ?? 0},
      {valeur: 'NON_RETENU' as const, libelle: 'Non retenus', nombre: s?.nonRetenus ?? 0},
      {valeur: '' as const, libelle: 'Tous', nombre: (s?.nouveaux ?? 0) + (s?.enCours ?? 0) + (s?.resolus ?? 0) + (s?.nonRetenus ?? 0)},
    ];
  });

  visibles(): Retour[] {
    const q = this.recherche.trim().toLowerCase();
    return (this.synthese()?.retours ?? []).filter(r => (!this.typeFiltre || r.type === this.typeFiltre)
      && (!q || [r.structureNom, r.titre, r.module, r.description, r.auteurNom].some(v => v?.toLowerCase().includes(q))));
  }

  ngOnInit(): void { this.charger(); }

  filtrer(f: StatutRetour | ''): void { this.filtre.set(f); this.charger(); }

  charger(): void {
    this.chargement.set(true);
    const params: Record<string, string> = this.filtre() ? {statut: this.filtre()} : {};
    this.api.get<SyntheseRetours>('/api/plateforme/retours', params).pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: s => this.synthese.set(s),
      error: e => this.erreur.set(erreurRetour(e, 'Impossible de charger les retours.')),
    });
  }

  ouvrir(r: Retour): void {
    this.reponse = '';
    this.statut = r.statut === 'NOUVEAU' || r.statut === 'EN_COURS' ? 'RESOLU' : r.statut;
    this.ouvert.set(r.id);
  }

  prendre(r: Retour): void { this.envoyer(r, {statut: 'EN_COURS', reponse: null}); }

  repondre(r: Retour): void { this.envoyer(r, {statut: this.statut, reponse: this.reponse.trim() || null}); }

  private envoyer(r: Retour, corps: {statut: StatutRetour; reponse: string | null}): void {
    this.erreur.set('');
    this.envoi.set(true);
    this.api.put<Retour>(`/api/plateforme/retours/${r.id}`, corps).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: () => { this.ouvert.set(null); this.charger(); },
      error: e => this.erreur.set(erreurRetour(e, 'La réponse n’a pas pu être enregistrée.')),
    });
  }
}
