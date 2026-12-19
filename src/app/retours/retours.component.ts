import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiAbonnement } from '../abonnement/api-abonnement.service';
import { AuthService } from '../service/auth.service';
import {
  erreurRetour, iconeType, libelleType, libelleUrgence, Retour, STATUTS, TypeRetour, TYPES, Urgence, URGENCES,
} from './retours.models';

/** Le personnel signale un problème ou propose une idée à l’équipe Keneyaso, puis suit la réponse. */
@Component({
  selector: 'app-retours',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule],
  template: `
    <section class="ui-page retours">
      <header class="ui-heading">
        <div>
          <h1>Signaler un problème ou une idée</h1>
          <p>Un souci, une difficulté, une fonction qui vous manque ? Écrivez directement à l’équipe Keneyaso. Vous suivez ici sa réponse.</p>
        </div>
      </header>

      <div class="grille">
        <form class="ui-panel formulaire" (ngSubmit)="envoyer()" aria-labelledby="titre-nouveau">
          <h2 id="titre-nouveau">Nouveau message</h2>
          <fieldset class="types">
            <legend>De quoi s’agit-il ?</legend>
            @for (t of types; track t.valeur) {
              <label class="type" [class.choisi]="type === t.valeur">
                <input type="radio" name="type" [value]="t.valeur" [(ngModel)]="type">
                <mat-icon aria-hidden="true">{{ t.icone }}</mat-icon>
                <span><strong>{{ t.libelle }}</strong><small>{{ t.aide }}</small></span>
              </label>
            }
          </fieldset>
          <div class="ligne">
            <label class="ui-field">Partie de l’application
              <select name="module" [(ngModel)]="module">
                @for (m of modules(); track m) { <option [value]="m">{{ m }}</option> }
              </select>
            </label>
            @if (type === 'PROBLEME') {
              <label class="ui-field">Gravité
                <select name="urgence" [(ngModel)]="urgence">
                  @for (u of urgences; track u.valeur) { <option [value]="u.valeur">{{ u.libelle }}</option> }
                </select>
              </label>
            }
          </div>
          <label class="ui-field">Titre
            <input name="titre" [(ngModel)]="titre" maxlength="140" required
              [placeholder]="type === 'AMELIORATION' ? 'Ex. : Imprimer le rapport du mois en PDF' : 'Ex. : Le reçu ne s’imprime pas après l’encaissement'">
          </label>
          <label class="ui-field">Expliquez
            <textarea name="description" [(ngModel)]="description" rows="6" maxlength="3000" required aria-describedby="confidentialite-retour"
              placeholder="Sur quel écran, ce que vous faisiez, ce qui s’est passé, le message affiché… Plus c’est précis, plus vite nous pouvons agir."></textarea>
            <small class="muted">{{ description.length }} / 3000</small>
          </label>
          <p id="confidentialite-retour" class="muted">Retirez les noms de patients, les données médicales et les mots de passe avant l’envoi au support.</p>
          @if (erreur()) { <p class="notice ko" role="alert">{{ erreur() }}</p> }
          @if (envoye()) { <p class="notice ok" role="status">{{ envoye() }}</p> }
          <div class="actions">
            <button class="ui-button primary" type="submit" [disabled]="envoi() || titre.trim().length < 5 || description.trim().length < 10">
              <mat-icon aria-hidden="true">send</mat-icon>{{ envoi() ? 'Envoi…' : 'Envoyer à Keneyaso' }}</button>
          </div>
          <p class="astuce muted"><mat-icon aria-hidden="true">smart_toy</mat-icon>
            Vous pouvez aussi le dire à l’assistant : « signale que l’imprimante n’imprime plus les reçus ».</p>
        </form>

        <section class="ui-panel suivi" aria-labelledby="titre-suivi">
          <h2 id="titre-suivi">{{ auth.isUserAdmin() ? 'Messages de la structure' : 'Mes messages' }}
            @if (nonLus()) { <span class="pastille">{{ nonLus() }} nouvelle(s) réponse(s)</span> }</h2>
          @if (chargement()) { <p class="muted" role="status">Chargement…</p> }
          @else if (!retours().length) {
            <div class="vide"><mat-icon aria-hidden="true">forum</mat-icon><p>Aucun message pour l’instant.</p></div>
          }
          <ul class="liste">
            @for (r of retours(); track r.id) {
              <li class="retour" [class.non-lu]="r.reponse && !r.reponseLue">
                <div class="haut">
                  <span class="icone"><mat-icon aria-hidden="true">{{ iconeType(r.type) }}</mat-icon></span>
                  <div class="titre"><strong>{{ r.titre }}</strong>
                    <small>nº {{ r.id }} · {{ libelleType(r.type) }} · {{ r.module }} · {{ r.creeLe | date:'dd/MM/yyyy à HH:mm' }}
                      @if (auth.isUserAdmin()) { · {{ r.auteurNom }} }</small></div>
                  <span class="statut" [class]="'statut ' + statuts[r.statut].classe">{{ statuts[r.statut].libelle }}</span>
                </div>
                <p class="description">{{ r.description }}</p>
                @if (r.type === 'PROBLEME' && r.urgence !== 'NORMALE') { <p class="urgence">{{ libelleUrgence(r.urgence) }}</p> }
                @if (r.reponse) {
                  <div class="reponse">
                    <strong><mat-icon aria-hidden="true">support_agent</mat-icon>Réponse de Keneyaso
                      <small>{{ r.reponduLe | date:'dd/MM/yyyy à HH:mm' }}</small></strong>
                    <p>{{ r.reponse }}</p>
                    @if (!r.reponseLue) { <button type="button" class="ui-button" (click)="marquerLu(r)">J’ai lu</button> }
                  </div>
                } @else { <p class="attente muted">En attente de réponse de l’équipe Keneyaso.</p> }
              </li>
            }
          </ul>
        </section>
      </div>
    </section>
  `,
  styles: [`
    h2 { font-size: 1.2rem; margin: 0 0 .2rem; display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
    .grille { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 1.2rem; align-items: start; }
    @media (max-width: 1000px) { .grille { grid-template-columns: 1fr; } }
    .formulaire { display: grid; gap: 1rem; }
    .types { border: 0; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; }
    .types legend { font-weight: 600; font-size: .875rem; margin-bottom: .5rem; }
    .type { display: flex; gap: .6rem; align-items: flex-start; padding: .7rem .8rem; border: 1px solid var(--line); border-radius: 12px; cursor: pointer; }
    .type input { position: absolute; opacity: 0; pointer-events: none; }
    .type:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
    .type.choisi { border-color: var(--accent); background: var(--accent-soft); }
    .type mat-icon { color: var(--accent); flex: none; }
    .type span { display: grid; gap: .15rem; }
    .type small { color: var(--muted); font-size: .8rem; }
    .ligne { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .8rem; }
    textarea { resize: vertical; }
    .actions { display: flex; justify-content: flex-end; }
    .astuce { display: flex; gap: .4rem; align-items: center; margin: 0; font-size: .85rem; }
    .notice { margin: 0; padding: .6rem .8rem; border-radius: 10px; }
    .notice.ok { background: #e2f4ef; color: #0b5a4f; }
    .notice.ko { background: #fdecee; color: #9b2836; }
    .pastille { margin-left: 0; font-size: .75rem; padding: .15rem .55rem; border-radius: 999px; background: #fff1d6; color: #7a4b00; vertical-align: middle; }
    .liste { list-style: none; margin: 0; padding: 0; display: grid; gap: .8rem; }
    .retour { border: 1px solid var(--line); border-radius: 12px; padding: .85rem; display: grid; gap: .5rem; }
    .retour.non-lu { border-color: #e0a100; box-shadow: 0 0 0 3px #fff1d6; }
    .haut { display: flex; gap: .6rem; align-items: flex-start; }
    .icone { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); flex: none; }
    .titre { flex: 1; display: grid; gap: .15rem; min-width: 0; }
    .titre small { color: var(--muted); }
    .statut { font-size: .78rem; font-weight: 600; padding: .2rem .6rem; border-radius: 999px; white-space: nowrap; }
    .statut.nouveau { background: #eef2f7; color: #36506b; }
    .statut.en-cours { background: #fff1d6; color: #7a4b00; }
    .statut.resolu { background: #e2f4ef; color: #0b5a4f; }
    .statut.non-retenu { background: #f1eeee; color: #5f4b4b; }
    .description { margin: 0; white-space: pre-line; }
    .urgence { margin: 0; color: #9b2836; font-weight: 600; font-size: .85rem; }
    .reponse { background: var(--surface-muted); border-left: 3px solid var(--accent); border-radius: 8px; padding: .6rem .8rem; }
    .reponse strong { display: flex; align-items: center; gap: .35rem; }
    .reponse small { color: var(--muted); font-weight: 400; margin-left: auto; }
    .reponse p { margin: .4rem 0; white-space: pre-line; }
    .attente { margin: 0; font-size: .85rem; }
    .vide { display: grid; justify-items: center; color: var(--muted); padding: 1.5rem; }
    @media (max-width: 560px) { .types { grid-template-columns: 1fr; } .haut { flex-wrap: wrap; } }
  `],
})
export class RetoursComponent implements OnInit {
  private readonly api = inject(ApiAbonnement);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);
  readonly types = TYPES;
  readonly urgences = URGENCES;
  readonly statuts = STATUTS;
  readonly libelleType = libelleType;
  readonly libelleUrgence = libelleUrgence;
  readonly iconeType = iconeType;

  readonly modules = signal<string[]>(['Général']);
  readonly retours = signal<Retour[]>([]);
  readonly chargement = signal(true);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly envoye = signal('');
  readonly nonLus = () => this.retours().filter(r => r.reponse && !r.reponseLue).length;

  type: TypeRetour = 'PROBLEME';
  module = 'Général';
  urgence: Urgence = 'NORMALE';
  titre = '';
  description = '';

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('type');
    if (t && TYPES.some(x => x.valeur === t)) this.type = t as TypeRetour;
    this.api.get<{modules: string[]}>('/api/retours/modules').subscribe({next: r => this.modules.set(r.modules)});
    this.charger();
  }

  charger(): void {
    this.api.get<Retour[]>('/api/retours').pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: r => this.retours.set(r),
      error: e => this.erreur.set(erreurRetour(e, 'Impossible de charger vos messages.')),
    });
  }

  envoyer(): void {
    this.erreur.set('');
    this.envoye.set('');
    this.envoi.set(true);
    this.api.post<Retour>('/api/retours', {
      type: this.type, module: this.module, titre: this.titre, description: this.description,
      urgence: this.type === 'PROBLEME' ? this.urgence : 'NORMALE', page: this.route.snapshot.queryParamMap.get('depuis'),
    }).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: r => {
        this.retours.update(liste => [r, ...liste]);
        this.envoye.set(`Merci ! Votre message nº ${r.id} est transmis à l’équipe Keneyaso. La réponse s’affichera ici.`);
        this.titre = '';
        this.description = '';
        this.urgence = 'NORMALE';
      },
      error: e => this.erreur.set(erreurRetour(e, 'L’envoi a échoué. Réessayez.')),
    });
  }

  marquerLu(r: Retour): void {
    this.api.post<Retour>(`/api/retours/${r.id}/lu`, {}).subscribe({
      next: maj => this.retours.update(liste => liste.map(x => x.id === maj.id ? maj : x)),
    });
  }
}
