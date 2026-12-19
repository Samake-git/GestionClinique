import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { DossierObstetricalSaisieComponent } from './dossier-obstetrical-saisie.component';
import { DossierObstetricalService, duree, Etape, L, VueFiche } from './dossier-obstetrical.service';

/**
 * Onglet « Dossier obstétrical » de la grossesse : où en est le dossier (étapes validées), l'essentiel de chaque rubrique,
 * les points d'attention, et les boutons pour compléter une rubrique ou imprimer la fiche complète.
 */
@Component({
  selector: 'app-dossier-obstetrical',
  standalone: true,
  imports: [DatePipe, DossierObstetricalSaisieComponent, MatIconModule, RouterLink],
  template: `
@if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
@if (vue(); as v) {
  <section class="ui-panel synthese">
    <div class="tete">
      <div>
        <h2>Dossier obstétrical @if (v.fiche.numero) { <span class="numero">{{ v.fiche.numero }}</span> }</h2>
        <p>@if (v.creee) { {{ faites() }} étape(s) validée(s) sur {{ requises() }} · mis à jour {{ v.fiche.modifieLe | date:'d MMM y à HH:mm':'UTC':'fr' }}@if (v.fiche.modifiePar) { par {{ v.fiche.modifiePar }} } }
          @else { Pas encore ouvert. Il reprend la fiche papier du service (admission, antécédents, examen d’entrée, travail, délivrance, intervention). }</p>
      </div>
      <div class="boutons no-print">
        <a class="ui-button" [routerLink]="['/maternite/femmes', patientId()]"><mat-icon aria-hidden="true">woman</mat-icon> Dossier de la femme</a>
        @if (v.creee) { <a class="ui-button" [routerLink]="['/maternite/grossesses', grossesseId(), 'dossier-obstetrical']"><mat-icon aria-hidden="true">print</mat-icon> Fiche imprimable</a> }
        @if (peutSaisir) {
          <button class="ui-button primary" type="button" (click)="ouvrir(null)"><mat-icon aria-hidden="true">{{ v.creee ? 'edit_note' : 'add' }}</mat-icon>
            {{ !v.creee ? 'Ouvrir le dossier' : faites() < requises() ? 'Continuer la saisie' : 'Modifier' }}</button>
        }
      </div>
    </div>
    <div class="barre" aria-hidden="true"><span [style.width.%]="requises() ? faites() / requises() * 100 : 0"></span></div>

    @if (v.alertes.length) {
      <ul class="alertes">@for (a of v.alertes; track a.titre) { <li [attr.data-niveau]="a.niveau"><strong>{{ a.titre }}</strong> <span>{{ a.conduite }}</span></li> }</ul>
    }

    <div class="rubriques">
      @for (e of v.etapes; track e.code) {
        @if (e.requise || e.validee || e.code === 'PROCREATEUR') {
          <article [class.validee]="e.validee">
            <header><mat-icon aria-hidden="true">{{ e.validee ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon><h3>{{ e.libelle }}</h3>
              @if (peutSaisir) { <button type="button" class="lien no-print" (click)="ouvrir(e.code)">{{ e.validee ? 'Modifier' : 'Compléter' }}</button> }</header>
            <p>{{ resume(e.code) }}</p>
          </article>
        }
      }
    </div>
  </section>
} @else if (!erreur()) { <div class="ui-squelette" aria-hidden="true" style="height: 12rem"></div> }

<app-dossier-obstetrical-saisie [ouverte]="saisie()" [grossesseId]="grossesseId()" [patientId]="patientId()" [etapeInitiale]="etapeInitiale()"
  (fermee)="saisie.set(false)" (enregistree)="vue.set($event)" />`,
  styles: [`
    .synthese { display: grid; gap: .9rem; }
    .tete { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .tete h2 { margin: 0; display: flex; align-items: center; gap: .6rem; }
    .tete p { margin: .25rem 0 0; color: var(--muted); max-width: 46rem; }
    .numero { font-size: .85rem; padding: .15rem .55rem; border-radius: 99px; background: var(--accent-soft); color: #14564e; }
    .boutons { display: flex; gap: .5rem; flex-wrap: wrap; align-items: flex-start; }
    .barre { height: 6px; border-radius: 6px; background: #e5ecea; overflow: hidden; }
    .barre span { display: block; height: 100%; background: var(--accent); }
    .alertes { list-style: none; margin: 0; padding: 0; display: grid; gap: .4rem; }
    .alertes li { padding: .5rem .75rem; border-radius: 10px; border-left: 4px solid #d98a00; background: #fffaf2; font-size: .9rem; }
    .alertes li[data-niveau="DANGER"] { border-color: #d92d20; background: #fff5f4; }
    .alertes li[data-niveau="INFO"] { border-color: #2f6fd8; background: #f3f7ff; }
    .alertes span { display: block; color: var(--muted); }
    .rubriques { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: .7rem; }
    article { border: 1px solid var(--line); border-radius: 12px; padding: .7rem .8rem; background: #fff; }
    article.validee { border-color: #b6e3c8; background: #f7fcf9; }
    article header { display: flex; align-items: center; gap: .4rem; }
    article header mat-icon { color: #98a2b3; font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    article.validee header mat-icon { color: #16a34a; }
    article h3 { margin: 0; font-size: .95rem; flex: 1; }
    article p { margin: .35rem 0 0; color: var(--muted); font-size: .86rem; line-height: 1.4; }
    .lien { border: 0; background: none; color: var(--accent); font-weight: 700; cursor: pointer; font-size: .82rem; }
  `],
})
export class DossierObstetricalComponent {
  private readonly service = inject(DossierObstetricalService);
  private readonly auth = inject(AuthService);
  readonly grossesseId = input.required<number>();
  readonly patientId = input.required<number>();
  /** Incrémenté par la page quand l'accouchement change : les propositions sont recalculées. */
  readonly version = input(0);

  readonly vue = signal<VueFiche | null>(null);
  readonly erreur = signal('');
  readonly saisie = signal(false);
  readonly etapeInitiale = signal<Etape | null>(null);
  readonly faites = computed(() => this.vue()?.etapes.filter(e => e.requise && e.validee).length ?? 0);
  readonly requises = computed(() => this.vue()?.etapes.filter(e => e.requise).length ?? 0);
  get peutSaisir(): boolean { return this.auth.hasPermission('MATERNITE.CREATE'); }

  constructor() {
    effect(() => {
      const id = this.grossesseId();
      this.version();
      untracked(() => this.service.fiche(id).subscribe({
        next: v => { this.vue.set(v); this.erreur.set(''); },
        error: e => this.erreur.set(e.status === 403 ? 'Votre compte ne permet pas de consulter le dossier obstétrical.' : 'Dossier obstétrical indisponible.'),
      }));
    });
  }

  ouvrir(etape: Etape | null): void { this.etapeInitiale.set(etape); this.saisie.set(true); }

  /** L'essentiel d'une rubrique en une phrase, pour voir d'un coup d'œil ce qui est rempli. */
  resume(code: Etape): string {
    const v = this.vue();
    if (!v) return '';
    const f = v.fiche;
    const h = (iso: string | null) => iso ? new Date(iso).toLocaleString('fr-FR', {timeZone: 'UTC', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : null;
    const morceaux = (...x: (string | number | null | undefined | false)[]) => x.filter(Boolean).join(' · ') || 'Rien de saisi pour l’instant.';
    switch (code) {
      case 'ADMISSION': return morceaux(h(f.entreeLe) && `Entrée ${h(f.entreeLe)}`, f.salle && (/^salle/i.test(f.salle) ? f.salle : `Salle ${f.salle}`), f.lit && `lit ${f.lit}`,
        f.adresseePar && `Adressée par ${f.adresseePar}`, f.motifReference);
      case 'IDENTITE': return morceaux(f.etatMatrimonial && L.etatMatrimonial[f.etatMatrimonial], f.profession,
        f.groupeSanguin && `Groupe ${f.groupeSanguin}${f.rhesus ? (f.rhesus === 'POSITIF' ? '+' : '−') : ''}`, f.electrophorese && `Électrophorèse ${f.electrophorese}`,
        f.serologieVih && `VIH ${L.vih[f.serologieVih].toLowerCase()}`);
      case 'PROCREATEUR': return morceaux([f.perePrenom, f.pereNom].filter(Boolean).join(' '), f.pereAge && `${f.pereAge} ans`, f.pereProfession,
        f.pereRhesus && `Rhésus ${L.rhesus[f.pereRhesus].toLowerCase()}`);
      case 'ANTECEDENTS': return morceaux(f.atcdMedicaux && `Médicaux : ${f.atcdMedicaux}`, f.atcdChirurgicaux && `Chirurgicaux : ${f.atcdChirurgicaux}`,
        f.atcdGynecologiques && `Gynéco : ${f.atcdGynecologiques}`);
      case 'GROSSESSE': return morceaux(f.tensionSystolique && `TA ${f.tensionSystolique}/${f.tensionDiastolique}`, f.muqueuses && `Muqueuses ${L.muqueuses[f.muqueuses].toLowerCase()}`,
        f.poidsAvantGrossesse && `${f.poidsAvantGrossesse} kg avant la grossesse`, v.durees.intervalleIntergenesiqueMois !== null && `IIG ${v.durees.intervalleIntergenesiqueMois} mois`);
      case 'ENTREE': return morceaux(f.hauteurUterine && `HU ${f.hauteurUterine} cm`, f.bruitsCoeur && `BCF ${f.bruitsCoeur}`, f.presentationNature,
        f.colDilatation !== null && `col ${f.colDilatation} cm`, f.bassin && `bassin ${L.bassin[f.bassin].toLowerCase()}`, f.pronostic && `→ ${L.pronostic[f.pronostic]}`);
      case 'TRAVAIL': return morceaux(v.durees.dilatationMinutes !== null && `Dilatation ${duree(v.durees.dilatationMinutes)}`,
        v.durees.expulsionMinutes !== null && `expulsion ${duree(v.durees.expulsionMinutes)}`, f.rupture && L.rupture[f.rupture], f.liquide && `liquide ${L.liquide[f.liquide].toLowerCase()}`,
        f.episiotomie && 'épisiotomie');
      case 'DELIVRANCE': return morceaux(f.typeDelivrance && L.delivrance[f.typeDelivrance], f.pertesSang !== null && `${f.pertesSang} mL`,
        f.placentaIntegre !== null && (f.placentaIntegre ? 'placenta complet' : 'placenta incomplet'), f.placentaPoids && `${f.placentaPoids} g`,
        f.cordonLongueur && `cordon ${f.cordonLongueur} cm`);
      case 'INTERVENTION': return morceaux(f.interventionNature, f.interventionIndications, f.operateur && `Opérateur ${f.operateur}`,
        v.durees.interventionMinutes !== null && `durée ${duree(v.durees.interventionMinutes)}`);
    }
  }
}
