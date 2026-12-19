import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { libellesIssues, libellesModes, libellesSexes, sa } from '../service/maternite.service';
import { ModaleComponent } from '../shared/modale.component';
import { DossierEnfant, DossierObstetricalService } from './dossier-obstetrical.service';

/**
 * Dossier de l'enfant né dans la structure : naissance, mesures et score d'Apgar, soins reçus, examen de naissance,
 * visites postnatales et vaccins, avec le lien vers la mère. Accessible depuis /maternite/enfants/:id (nouveau-né)
 * ou /maternite/naissance/:patientId (depuis le carnet de vaccination ou le dossier patient de l'enfant).
 */
@Component({
  selector: 'app-dossier-enfant',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, ModaleComponent, RouterLink],
  template: `
<main class="ui-page">
  <a class="retour" routerLink="/maternite"><mat-icon aria-hidden="true">arrow_back</mat-icon> Maternité</a>
  @if (erreur()) {
    <div class="ui-etat-vide"><mat-icon aria-hidden="true">search_off</mat-icon><h3>Dossier indisponible</h3><p>{{ erreur() }}</p></div>
  } @else if (!d()) {
    <div class="ui-squelette" aria-hidden="true" style="height: 20rem"></div>
  } @else {
    @let e = d()!;
    <header class="ui-panel entete">
      <div class="avatar" aria-hidden="true"><mat-icon>child_care</mat-icon></div>
      <div class="qui">
        <p class="sur-titre">Dossier de l’enfant</p>
        <h1>{{ e.nom }}</h1>
        <p>{{ sexes[e.sexe] || e.sexe }} · né(e) le {{ e.neLe | date:'d MMMM y à HH:mm':'UTC':'fr' }} à {{ sa(e.ageGestationnelJours) }}
          · {{ e.numeroDossier ? 'Dossier ' + e.numeroDossier : 'pas encore de dossier patient' }}</p>
        <p class="issue" [attr.data-issue]="e.issue">{{ issues[e.issue] || e.issue }} · {{ modes[e.modeAccouchement] || e.modeAccouchement }}@if (e.presentation) { · {{ e.presentation }} }@if (e.rang > 1) { · jumeau n° {{ e.rang }} }</p>
      </div>
      <div class="actions">
        <a class="ui-button" [routerLink]="['/maternite/femmes', e.mereId]"><mat-icon aria-hidden="true">woman</mat-icon> Mère : {{ e.mere }}</a>
        <a class="ui-button" [routerLink]="['/maternite/grossesses', e.grossesseId]"><mat-icon aria-hidden="true">child_friendly</mat-icon> Accouchement</a>
        @if (e.patientId && auth.hasPermission('VACCINATION.READ')) {
          <a class="ui-button primary" [routerLink]="['/vaccination/carnet', e.patientId]"><mat-icon aria-hidden="true">vaccines</mat-icon> Carnet de vaccination</a>
        }
      </div>
    </header>

    <p class="explication"><mat-icon aria-hidden="true">info</mat-icon> Tout ce qui concerne l’enfant depuis sa naissance : il suffit de l’ouvrir
      depuis la fiche de la mère, l’accouchement ou le carnet de vaccination. Les points d’attention ci-dessous sont calculés à partir des mesures.</p>

    @if (e.pointsAttention.length) {
      <ul class="points">@for (p of e.pointsAttention; track p) { <li><mat-icon aria-hidden="true">error_outline</mat-icon>{{ p }}</li> }</ul>
    }

    <div class="grille">
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">straighten</mat-icon> Mesures à la naissance</h2>
        <div class="mesures">
          <div><span>Poids</span><strong>{{ e.mesures.poids ? e.mesures.poids + ' g' : '—' }}</strong></div>
          <div><span>Taille</span><strong>{{ e.mesures.taille ? e.mesures.taille + ' cm' : '—' }}</strong></div>
          <div><span>Périmètre crânien</span><strong>{{ e.mesures.perimetreCranien ? e.mesures.perimetreCranien + ' cm' : '—' }}</strong></div>
          <div><span>Périmètre thoracique</span><strong>{{ e.mesures.perimetreThoracique ? e.mesures.perimetreThoracique + ' cm' : '—' }}</strong></div>
          <div><span>Température</span><strong>{{ e.mesures.temperature ? e.mesures.temperature + ' °C' : '—' }}</strong></div>
          <div><span>Apgar 1 / 5 / 10 min</span><strong>{{ e.mesures.apgar1 ?? '—' }} / {{ e.mesures.apgar5 ?? '—' }} / {{ e.mesures.apgar10 ?? '—' }}</strong></div>
        </div>
      </section>
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">search</mat-icon> Examen de naissance
          @if (peutModifier) { <button type="button" class="lien" (click)="ouvrirExamen()">Compléter</button> }</h2>
        <dl>
          <dt>Bosse séro-sanguine</dt><dd>{{ e.bosseSeroSanguine === null ? '—' : e.bosseSeroSanguine ? 'Oui' : 'Non' }}</dd>
          <dt>Lésions traumatiques</dt><dd>{{ e.lesionsTraumatiques ?? '—' }}</dd>
          <dt>Malformations</dt><dd>{{ e.malformation ?? 'Aucune signalée' }}</dd>
          <dt>Cordon</dt><dd>{{ e.cordon ?? '—' }}</dd>
          <dt>Accoucheur</dt><dd>{{ e.accoucheur ?? '—' }}</dd>
          @if (e.numeroDossierObstetrical) { <dt>Dossier obstétrical</dt><dd>{{ e.numeroDossierObstetrical }}</dd> }
        </dl>
        @if (e.observations) { <p class="obs">{{ e.observations }}</p> }
      </section>
    </div>

    <section class="ui-panel">
      <h2><mat-icon aria-hidden="true">health_and_safety</mat-icon> Soins essentiels reçus</h2>
      <div class="soins">
        @for (s of soins(); track s[0]) {
          <span [attr.data-etat]="s[1] === true ? 'oui' : s[1] === false ? 'non' : 'inconnu'">
            <mat-icon aria-hidden="true">{{ s[1] === true ? 'check_circle' : s[1] === false ? 'cancel' : 'help_outline' }}</mat-icon>{{ s[0] }}</span>
        }
      </div>
    </section>

    <div class="grille">
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">family_restroom</mat-icon> Visites postnatales <em>{{ e.visites.length }}</em></h2>
        @if (e.visites.length) {
          <table class="tableau"><thead><tr><th>Date</th><th>Âge</th><th>Poids</th><th>T°</th><th>Cordon</th><th>État</th></tr></thead>
            <tbody>@for (v of e.visites; track $index) {
              <tr><td>{{ v.faiteLe | date:'d MMM y':'':'fr' }}</td><td>J{{ v.joursApres }}</td><td>{{ v.poids ? v.poids + ' g' : '—' }}</td>
                <td>{{ v.temperature ?? '—' }}</td><td>{{ v.cordon ?? '—' }}@if (v.ictere) { · ictère }</td><td>{{ v.etat ?? '—' }}</td></tr>
            }</tbody></table>
        } @else { <p class="vide">Aucune visite postnatale enregistrée (CPoN à J3, J7 et 6 semaines).</p> }
      </section>
      <section class="ui-panel">
        <h2><mat-icon aria-hidden="true">vaccines</mat-icon> Vaccination (PEV)</h2>
        @if (e.vaccins; as v) {
          <dl><dt>Doses faites</dt><dd>{{ v.faites }}</dd><dt>En retard</dt><dd [class.rouge]="v.enRetard > 0">{{ v.enRetard }}</dd>
            <dt>Statut</dt><dd>{{ v.complet ? 'Complètement vacciné' : 'En cours' }}</dd>
            <dt>Prochain rendez-vous</dt><dd>{{ v.prochainRendezVous ? (v.prochainRendezVous | date:'d MMMM y':'':'fr') : '—' }}</dd></dl>
        } @else { <p class="vide">Le carnet de vaccination s’ouvre quand l’enfant a un dossier patient.</p> }
      </section>
    </div>
  }

  <app-modale [ouverte]="examen" titre="Examen de naissance" icone="child_care" sousTitre="Rubrique « Nouveau-né » de la fiche obstétricale"
    [occupee]="occupe()" (fermee)="examen = false">
    <form id="form-examen-nn" class="formulaire" (ngSubmit)="enregistrerExamen()">
      <p class="aide">Complète l’examen saisi à l’accouchement. Le poids, la taille, le PC et l’Apgar se modifient dans l’onglet Accouchement.</p>
      <label class="ui-field">Périmètre thoracique (cm) <input type="number" name="pt" [(ngModel)]="pt" min="15" max="50" step="0.5"></label>
      <div class="ui-choix-groupe"><span>Bosse séro-sanguine</span>
        <label class="ui-choix"><input type="radio" name="bosse" [value]="true" [(ngModel)]="bosse"> Oui</label>
        <label class="ui-choix"><input type="radio" name="bosse" [value]="false" [(ngModel)]="bosse"> Non</label></div>
      <label class="ui-field">Lésions traumatiques <input name="lesions" [(ngModel)]="lesions" maxlength="300" placeholder="Céphalhématome, fracture de clavicule, paralysie du plexus… ou « Aucune »"></label>
      @if (erreurExamen()) { <p class="ui-alerte">{{ erreurExamen() }}</p> }
    </form>
    <div actions>
      <button class="ui-button" type="button" (click)="examen = false">Annuler</button>
      <button class="ui-button primary" type="submit" form="form-examen-nn" [disabled]="occupe()">Enregistrer</button>
    </div>
  </app-modale>
</main>`,
  styles: [`
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: var(--muted); text-decoration: none; margin-bottom: .8rem; }
    .entete { display: flex; gap: 1rem; align-items: center; flex-wrap: wrap; }
    .avatar { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%; background: #e6f3ff; color: #1d5fa8; }
    .qui { flex: 1; min-width: 16rem; }
    .qui h1 { margin: 0; }
    .qui p { margin: .2rem 0 0; color: var(--muted); }
    .sur-titre { text-transform: uppercase; font-size: .72rem; letter-spacing: .06em; font-weight: 700; color: #1d5fa8 !important; }
    .issue { font-weight: 600; color: var(--ink) !important; }
    .issue:not([data-issue=VIVANT]) { color: #b42318 !important; }
    .actions { display: flex; gap: .5rem; flex-wrap: wrap; }
    .explication { display: flex; gap: .5rem; align-items: flex-start; color: var(--muted); font-size: .9rem; margin: 1rem 0; }
    .explication mat-icon { color: var(--accent); flex: none; }
    .points { list-style: none; margin: 0 0 1rem; padding: 0; display: grid; gap: .4rem; }
    .points li { display: flex; gap: .45rem; align-items: center; padding: .55rem .8rem; border-radius: 10px; background: #fffaf2; border-left: 4px solid #d98a00; }
    .points mat-icon { color: #b26b00; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; }
    section.ui-panel { margin-bottom: 1rem; }
    h2 { display: flex; align-items: center; gap: .45rem; font-size: 1.05rem; margin: 0 0 .7rem; }
    h2 em { font-style: normal; font-size: .8rem; padding: .05rem .5rem; border-radius: 99px; background: #eef3f2; color: var(--muted); }
    .lien { margin-left: auto; border: 0; background: none; color: var(--accent); font-weight: 700; cursor: pointer; }
    .mesures { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: .6rem; }
    .mesures div { display: grid; padding: .6rem .7rem; border-radius: 10px; background: #f6f9f8; }
    .mesures span { color: var(--muted); font-size: .8rem; }
    .mesures strong { font-size: 1.05rem; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: .35rem 1rem; margin: 0; }
    dt { color: var(--muted); }
    dd { margin: 0; font-weight: 600; }
    .rouge { color: #b42318; }
    .obs { color: var(--muted); font-size: .9rem; }
    .soins { display: flex; flex-wrap: wrap; gap: .45rem; }
    .soins span { display: inline-flex; align-items: center; gap: .3rem; padding: .35rem .65rem; border-radius: 99px; border: 1px solid var(--line); font-size: .86rem; }
    .soins mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .soins [data-etat=oui] { background: #ecfaf2; border-color: #b6e3c8; color: #135c37; }
    .soins [data-etat=non] { background: #fff5f4; border-color: #f4c7c3; color: #8f2131; }
    .soins [data-etat=inconnu] { color: var(--muted); }
    .tableau { width: 100%; border-collapse: collapse; font-size: .88rem; }
    .tableau th, .tableau td { text-align: left; padding: .45rem; border-bottom: 1px solid var(--line); }
    .tableau th { font-size: .74rem; text-transform: uppercase; color: var(--muted); }
    .vide, .aide { color: var(--muted); font-size: .88rem; }
    .formulaire { display: grid; gap: .9rem; }
  `],
})
export class DossierEnfantComponent {
  private readonly service = inject(DossierObstetricalService);
  protected readonly auth = inject(AuthService);
  readonly d = signal<DossierEnfant | null>(null);
  readonly erreur = signal('');
  readonly occupe = signal(false);
  readonly erreurExamen = signal('');
  readonly sa = sa;
  readonly sexes = libellesSexes as Record<string, string>;
  readonly issues = libellesIssues as Record<string, string>;
  readonly modes = libellesModes as Record<string, string>;
  examen = false;
  pt: number | null = null;
  bosse: boolean | null = null;
  lesions: string | null = null;

  get peutModifier(): boolean { return this.auth.hasPermission('MATERNITE.CREATE'); }

  constructor() {
    const route = inject(ActivatedRoute);
    route.paramMap.pipe(switchMap(p => {
      this.d.set(null);
      const id = Number(p.get('id'));
      return route.snapshot.data['parPatient'] ? this.service.naissance(id) : this.service.enfant(id);
    }), takeUntilDestroyed(inject(DestroyRef))).subscribe({
      next: d => this.d.set(d),
      error: e => this.erreur.set(e.status === 404 ? 'Aucune naissance enregistrée dans la structure pour cet enfant.'
        : e.status === 403 ? 'Votre compte ne permet pas de consulter ce dossier.' : 'Chargement impossible.'),
    });
  }

  soins(): [string, boolean | null][] {
    const s = this.d()?.soins;
    if (!s) return [];
    return [['Séchage', s.sechage], ['Peau à peau', s.peauAPeau], ['Allaitement dans l’heure', s.allaitementPrecoce], ['Soins du cordon', s.soinsCordon],
      ['Soins des yeux', s.soinsYeux], ['Vitamine K1', s.vitamineK], ['BCG', s.bcg], ['Polio 0', s.polio0], ['Hépatite B0', s.hepatiteB0],
      ['Prophylaxie ARV', s.prophylaxieArv],
      // Réanimation et référence : « non » est la bonne nouvelle, on l'écrit en clair.
      [s.reanimation ? 'A été réanimé' : 'Pas de réanimation', s.reanimation === null ? null : !s.reanimation],
      [s.refere ? 'Référé' : 'Non référé', s.refere === null ? null : !s.refere]];
  }

  ouvrirExamen(): void {
    const e = this.d();
    if (!e) return;
    this.pt = e.mesures.perimetreThoracique;
    this.bosse = e.bosseSeroSanguine;
    this.lesions = e.lesionsTraumatiques;
    this.erreurExamen.set('');
    this.examen = true;
  }

  enregistrerExamen(): void {
    const e = this.d();
    if (!e || this.occupe()) return;
    this.occupe.set(true);
    this.service.examenNaissance(e.id, {perimetreThoracique: this.pt, bosseSeroSanguine: this.bosse, lesionsTraumatiques: this.lesions || null}).pipe(
      switchMap(() => this.service.enfant(e.id))).subscribe({
      next: d => { this.occupe.set(false); this.d.set(d); this.examen = false; },
      error: x => { this.occupe.set(false); this.erreurExamen.set(typeof x.error?.detail === 'string' ? x.error.detail : 'Enregistrement impossible.'); },
    });
  }
}
