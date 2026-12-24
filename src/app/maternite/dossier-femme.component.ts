import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { libellesIssues, libellesModes, libellesRisques, libellesSexes, libellesStatuts, sa } from '../service/maternite.service';
import { DossierFemme, DossierObstetricalService, L } from './dossier-obstetrical.service';

/**
 * Dossier de la femme : tout son parcours de mère au même endroit, d'une grossesse à l'autre
 * (identité, biologie, antécédents obstétricaux, chaque grossesse suivie ici, ses enfants, sa contraception).
 */
@Component({
  selector: 'app-dossier-femme',
  standalone: true,
  imports: [DatePipe, MatIconModule, RouterLink],
  template: `
<main class="ui-page">
  <a class="retour" routerLink="/maternite"><mat-icon aria-hidden="true">arrow_back</mat-icon> Maternité</a>
  @if (erreur()) {
    <div class="ui-etat-vide"><mat-icon aria-hidden="true">search_off</mat-icon><h3>Dossier indisponible</h3><p>{{ erreur() }}</p></div>
  } @else if (!d()) {
    <div class="ui-squelette" aria-hidden="true" style="height: 20rem"></div>
  } @else {
    @let f = d()!;
    <header class="ui-panel entete">
      <div class="avatar" aria-hidden="true"><mat-icon>woman</mat-icon></div>
      <div class="qui">
        <p class="sur-titre">Dossier de la femme</p>
        <h1>{{ f.nom }}</h1>
        <p>{{ f.numeroDossier ?? 'Sans n° de dossier' }}@if (f.age !== null) { · {{ f.age }} ans }@if (f.telephone) { · {{ f.telephone }} }@if (f.adresse) { · {{ f.adresse }} }</p>
        <p class="formule">G{{ gestite() }} P{{ parite() }}@if (f.antecedents.cesariennes) { · <b class="rouge">utérus cicatriciel ({{ f.antecedents.cesariennes }})</b> }</p>
      </div>
      <div class="actions">
        @if (auth.peutOuvrirDossier()) { <a class="ui-button" [routerLink]="['/dossier', f.patientId]"><mat-icon aria-hidden="true">folder_shared</mat-icon> Dossier médical</a> }
        @if (enCours(); as g) { <a class="ui-button primary" [routerLink]="['/maternite/grossesses', g]"><mat-icon aria-hidden="true">pregnant_woman</mat-icon> Grossesse en cours</a> }
      </div>
    </header>

    <p class="explication"><mat-icon aria-hidden="true">info</mat-icon> Cette page rassemble tout ce que la structure sait de cette femme comme mère. Elle se remplit seule
      à partir des grossesses suivies ici, des accouchements, des consultations de planification familiale et du tableau des grossesses antérieures.</p>

    <div class="grille">
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">bloodtype</mat-icon> Biologie</h2>
        <dl>
          <dt>Groupe sanguin</dt><dd>{{ f.biologie.groupeSanguin ?? 'Inconnu' }}{{ f.biologie.rhesus ?? '' }}</dd>
          <dt>Test d’Emmel</dt><dd>{{ f.biologie.testEmmel ? L.resultat[f.biologie.testEmmel] : '—' }}</dd>
          <dt>Électrophorèse</dt><dd>{{ f.biologie.electrophorese ?? '—' }}</dd>
          <dt>Sérologie VIH</dt><dd>{{ f.biologie.serologieVih ? L.vih[f.biologie.serologieVih] : '—' }}</dd>
        </dl>
        @if (f.biologie.source) { <small class="source">Source : {{ f.biologie.source }}</small> }
        @if (f.biologie.rhesus === '−' || f.biologie.groupeSanguin?.endsWith('-')) { <p class="ui-alerte">Rhésus négatif : anti-D après chaque accouchement d’un enfant rhésus positif, avortement ou saignement.</p> }
      </section>
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">event_repeat</mat-icon> Planification familiale</h2>
        @if (f.consultationsPf) {
          <dl><dt>Méthode actuelle</dt><dd>{{ f.methodePf ?? '—' }}</dd><dt>Consultations</dt><dd>{{ f.consultationsPf }}</dd>
            <dt>Prochain rendez-vous</dt><dd>{{ f.prochainRendezVousPf ? (f.prochainRendezVousPf | date:'d MMMM y':'':'fr') : '—' }}</dd></dl>
        } @else { <p class="vide">Aucune consultation de planification familiale enregistrée.</p> }
      </section>
    </div>

    <section class="ui-panel">
      <h2><mat-icon aria-hidden="true">pregnant_woman</mat-icon> Grossesses suivies dans la structure <em>{{ f.grossesses.length }}</em></h2>
      @if (f.grossesses.length) {
        <div class="data-table-scroll"><table class="tableau">
          <thead><tr><th>Statut</th><th>Terme / fin</th><th>CPN</th><th>Issue</th><th>Risques</th><th></th></tr></thead>
          <tbody>@for (g of f.grossesses; track g.id) {
            <tr><td><span class="statut" [attr.data-statut]="g.statut">{{ statuts[g.statut] }}</span></td>
              <td>@if (g.finLe) { {{ g.finLe | date:'d MMM y':'':'fr' }} à {{ sa(g.ageGestationnel) }} } @else { {{ sa(g.ageGestationnel) }} · terme {{ g.termePrevu | date:'d MMM y':'':'fr' }} }</td>
              <td>{{ g.consultations }}</td>
              <td>{{ g.modeAccouchement ? modes[g.modeAccouchement] : '—' }}@if (g.statut === 'ACCOUCHEE') { · {{ g.enfantsVivants }} vivant(s) }</td>
              <td>@for (r of g.risques; track r) { <span class="puce">{{ risques[r] }}</span> } @empty { — }</td>
              <td><a class="ui-button" [routerLink]="['/maternite/grossesses', g.id]">Ouvrir</a></td></tr>
          }</tbody></table></div>
      } @else { <p class="vide">Aucune grossesse suivie ici pour l’instant.</p> }
    </section>

    <section class="ui-panel">
      <h2><mat-icon aria-hidden="true">history</mat-icon> Grossesses antérieures (déclarées) <em>{{ f.antecedents.liste.length }}</em></h2>
      <p class="aide">Grossesses vécues avant le suivi dans la structure. On les saisit à l’étape « Antécédents » du dossier obstétrical.</p>
      @if (f.antecedents.liste.length) {
        <div class="data-table-scroll"><table class="tableau">
          <thead><tr><th>N° / année</th><th>Issue</th><th>Accouchement</th><th>Enfant</th><th>Complications</th></tr></thead>
          <tbody>@for (a of f.antecedents.liste; track a.id) {
            <tr><td>{{ a.rang ?? '—' }} / {{ a.annee ?? '—' }}</td><td>{{ a.issueLibelle }}@if (a.termeSemaines) { · {{ a.termeSemaines }} SA }</td>
              <td>{{ a.mode ? L.modeAnterieur[a.mode] : '—' }}@if (a.lieu) { · {{ a.lieu }} }</td>
              <td>{{ a.enfantEtat ? L.etatEnfant[a.enfantEtat] : '—' }}@if (a.enfantPoids) { · {{ a.enfantPoids }} g }</td><td>{{ a.complications ?? '—' }}</td></tr>
          }</tbody></table></div>
      }
    </section>

    <section class="ui-panel">
      <h2><mat-icon aria-hidden="true">child_care</mat-icon> Enfants nés dans la structure <em>{{ f.enfants.length }}</em></h2>
      @if (f.enfants.length) {
        <div class="enfants">@for (e of f.enfants; track e.id) {
          <a class="carte-enfant" [routerLink]="['/maternite/enfants', e.id]">
            <mat-icon aria-hidden="true">child_care</mat-icon>
            <span><strong>{{ sexes[$any(e.sexe)] || e.sexe }}@if (e.rang > 1) { (jumeau {{ e.rang }}) }</strong>
              <small>Né(e) le {{ e.neLe | date:'d MMM y à HH:mm':'UTC':'fr' }} · {{ issues[$any(e.issue)] || e.issue }}@if (e.poids) { · {{ e.poids }} g }@if (e.apgar5 !== null) { · Apgar {{ e.apgar5 }} }</small>
              <small>{{ e.numeroDossier ? 'Dossier ' + e.numeroDossier : 'Pas encore de dossier patient' }}</small></span>
            <mat-icon aria-hidden="true" class="fleche">chevron_right</mat-icon></a>
        }</div>
      } @else { <p class="vide">Aucun enfant né dans la structure.</p> }
    </section>
  }
</main>`,
  styles: [`
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: var(--muted); text-decoration: none; margin-bottom: .8rem; }
    .entete { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
    .avatar { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%; background: #fde8f1; color: #b4236b; }
    .qui { flex: 1; min-width: 16rem; }
    .qui h1 { margin: 0; }
    .qui p { margin: .2rem 0 0; color: var(--muted); }
    .sur-titre { text-transform: uppercase; font-size: .72rem; letter-spacing: .06em; font-weight: 700; color: #b4236b !important; }
    .formule { color: var(--ink) !important; font-weight: 600; }
    .rouge { color: #b42318; }
    .actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .explication { display: flex; gap: .5rem; align-items: flex-start; color: var(--muted); font-size: .9rem; margin: 1rem 0; }
    .explication mat-icon { color: var(--accent); flex: none; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; margin-bottom: 1rem; }
    section.ui-panel { margin-bottom: 1rem; }
    h2 { display: flex; align-items: center; gap: .45rem; font-size: 1.05rem; margin: 0 0 .7rem; }
    h2 em { font-style: normal; font-size: .8rem; padding: .05rem .5rem; border-radius: 99px; background: #eef3f2; color: var(--muted); }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: .35rem 1rem; margin: 0; }
    dt { color: var(--muted); }
    dd { margin: 0; font-weight: 600; }
    .source, .aide, .vide { color: var(--muted); font-size: .86rem; }
    .aide { margin: -.3rem 0 .6rem; }
    .tableau { width: 100%; border-collapse: collapse; font-size: .9rem; }
    .tableau th, .tableau td { text-align: left; padding: .5rem; border-bottom: 1px solid var(--line); vertical-align: top; }
    .tableau th { font-size: .74rem; text-transform: uppercase; color: var(--muted); }
    .statut { padding: .1rem .5rem; border-radius: 99px; background: #eef3f2; font-size: .8rem; font-weight: 600; }
    .statut[data-statut=EN_COURS] { background: var(--accent-soft); color: #14564e; }
    .puce { display: inline-block; margin: 0 .25rem .25rem 0; padding: .05rem .45rem; border-radius: 6px; background: #fff3e0; color: #7a4b00; font-size: .78rem; }
    .enfants { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: .6rem; }
    .carte-enfant { display: flex; align-items: center; gap: .7rem; padding: .7rem .8rem; border: 1px solid var(--line); border-radius: 12px; text-decoration: none; color: var(--ink); }
    .carte-enfant:hover { border-color: var(--accent); background: #f7fbfa; }
    .carte-enfant > mat-icon:first-child { color: var(--accent); }
    .carte-enfant span { flex: 1; display: grid; }
    .carte-enfant small { color: var(--muted); }
    .fleche { color: var(--muted); }
  `],
})
export class DossierFemmeComponent {
  private readonly service = inject(DossierObstetricalService);
  protected readonly auth = inject(AuthService);
  readonly d = signal<DossierFemme | null>(null);
  readonly erreur = signal('');
  readonly L = L;
  readonly sa = sa;
  readonly statuts = libellesStatuts;
  readonly modes = libellesModes;
  readonly risques = libellesRisques;
  readonly sexes = libellesSexes as Record<string, string>;
  readonly issues = libellesIssues as Record<string, string>;

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(switchMap(p => { this.d.set(null); return this.service.femme(Number(p.get('id'))); }),
      takeUntilDestroyed(inject(DestroyRef))).subscribe({
      next: d => this.d.set(d),
      error: e => this.erreur.set(e.status === 404 ? 'Cette patiente n’existe pas.' : e.status === 403 ? 'Votre compte ne permet pas de consulter ce dossier.' : 'Chargement impossible.'),
    });
  }

  /** Gestité et parité : le plus grand entre le tableau des antécédents + les grossesses suivies ici, et ce qui a été déclaré à l'ouverture de la dernière grossesse. */
  gestite(): number {
    const d = this.d();
    if (!d) return 0;
    const derniere = d.grossesses[0];
    return Math.max(d.antecedents.gestite + d.grossesses.length, derniere ? derniere.gestite : 0);
  }
  parite(): number {
    const d = this.d();
    if (!d) return 0;
    const derniere = d.grossesses[0];
    return Math.max(d.antecedents.parite + this.accouchementsIci(), derniere ? derniere.parite + (derniere.statut === 'ACCOUCHEE' ? 1 : 0) : 0);
  }

  enCours(): number | null { return this.d()?.grossesses.find(g => g.statut === 'EN_COURS')?.id ?? null; }
  accouchementsIci(): number { return this.d()?.grossesses.filter(g => g.statut === 'ACCOUCHEE').length ?? 0; }
}
