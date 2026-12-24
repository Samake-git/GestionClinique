import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of, catchError } from 'rxjs';
import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { DossierGrossesse, libellesIssues, libellesModes, libellesSexes, MaterniteService, sa, Referentiels } from '../service/maternite.service';
import { Antecedents, DossierObstetricalService, duree, L, VueFiche } from './dossier-obstetrical.service';

/** Dossier obstétrical complet au format de la fiche papier du service, prêt à imprimer (A4) ou à archiver en PDF. */
@Component({
  selector: 'app-fiche-obstetricale-impression',
  standalone: true,
  imports: [DatePipe, MatIconModule, RouterLink, EnteteDocumentComponent, PiedDocumentComponent],
  template: `
<main class="page-impression">
  <div class="barre no-print">
    <a class="ui-button" [routerLink]="['/maternite/grossesses', id]"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour à la grossesse</a>
    <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!v()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer ou enregistrer en PDF</button>
  </div>
  @if (erreur()) { <p class="ui-alerte">{{ erreur() }}</p> }
  @if (v(); as v) {
    @let f = v.fiche;
    @let g = dg();
    <article class="feuille">
      <app-entete-document service="Service de maternité" />
      <header class="titre">
        <div><h1>Dossier obstétrical</h1><p>N° {{ f.numero ?? '—' }} · dossier patient {{ v.numeroDossierPatient ?? '—' }}</p></div>
        <div class="hospit"><span>Salle : <b>{{ f.salle ?? '……' }}</b></span><span>Lit : <b>{{ f.lit ?? '……' }}</b></span>
          <span>Entrée : <b>{{ h(f.entreeLe) }}</b></span><span>Accouchement : <b>{{ h(v.naissance) }}</b></span><span>Sortie : <b>{{ h(f.sortieLe) }}</b></span></div>
      </header>
      <p class="ligne">Adressée par : <b>{{ f.adresseePar ?? '—' }}</b> · pour : <b>{{ f.motifReference ?? '—' }}</b></p>
      @if (f.resume) { <p class="ligne">Résumé : {{ f.resume }}</p> }

      <h2>Identité</h2>
      <div class="deux">
        <div class="cadre"><h3>La femme</h3>
          <p><b>{{ v.patiente }}</b>@if (v.age) { · {{ v.age }} ans }</p>
          <p>Adresse : {{ v.adresse ?? '—' }} · Tél. : {{ v.telephone ?? '—' }}</p>
          <p>Ethnie : {{ f.ethnie ?? '—' }} · Profession : {{ f.profession ?? '—' }} · Nationalité : {{ f.nationalite ?? '—' }}</p>
          <p>État matrimonial : {{ lib(L.etatMatrimonial, f.etatMatrimonial) }}@if (f.nombreCoepouses) { · {{ f.nombreCoepouses }} coépouse(s) }</p>
          <p>Groupe : <b>{{ f.groupeSanguin ?? '—' }}</b> · Rhésus : <b>{{ lib(L.rhesus, f.rhesus) }}</b> · Emmel : {{ lib(L.resultat, f.testEmmel) }}
            · Électrophorèse : {{ f.electrophorese ?? '—' }} · VIH : {{ lib(L.vih, f.serologieVih) }}</p></div>
        <div class="cadre"><h3>Le procréateur</h3>
          <p><b>{{ [f.perePrenom, f.pereNom].join(' ').trim() || '—' }}</b>@if (f.pereAge) { · {{ f.pereAge }} ans }</p>
          <p>Adresse : {{ f.pereAdresse ?? '—' }} · Tél. : {{ f.pereTelephone ?? '—' }}</p>
          <p>Ethnie : {{ f.pereEthnie ?? '—' }} · Profession : {{ f.pereProfession ?? '—' }} · Nationalité : {{ f.pereNationalite ?? '—' }}</p>
          <p>Groupe : <b>{{ f.pereGroupeSanguin ?? '—' }}</b> · Rhésus : <b>{{ lib(L.rhesus, f.pereRhesus) }}</b> · Emmel : {{ lib(L.resultat, f.pereTestEmmel) }}
            · Électrophorèse : {{ f.pereElectrophorese ?? '—' }} · VIH : {{ lib(L.vih, f.pereSerologieVih) }}</p></div>
      </div>

      <h2>Antécédents</h2>
      <div class="deux">
        <p>Médicaux : {{ f.atcdMedicaux ?? '—' }}</p><p>Chirurgicaux : {{ f.atcdChirurgicaux ?? '—' }}</p>
        <p>Familiaux : {{ f.atcdFamiliaux ?? '—' }}</p><p>Gynécologiques : {{ f.atcdGynecologiques ?? '—' }}</p>
      </div>
      @if (a(); as a) {
        <p class="ligne">Obstétricaux : gestité {{ a.gestite + 1 }} · parité {{ a.parite }} · avortements {{ a.avortements }} · enfants vivants {{ a.enfantsVivants }}@if (a.cesariennes) { · césariennes {{ a.cesariennes }} }</p>
        <table><thead><tr><th>Grossesse N° / année</th><th>Avortement</th><th>Accouchement</th><th>Enfant</th></tr></thead>
          <tbody>@for (x of a.liste; track x.id) {
            <tr><td>{{ x.rang ?? '—' }} / {{ x.annee ?? '—' }}</td><td>{{ x.issue !== 'ACCOUCHEMENT' ? x.issueLibelle + (x.termeSemaines ? ' · ' + x.termeSemaines + ' SA' : '') : '' }}</td>
              <td>{{ x.issue === 'ACCOUCHEMENT' ? lib(L.modeAnterieur, x.mode) + (x.lieu ? ' · ' + x.lieu : '') + (x.complications ? ' · ' + x.complications : '') : '' }}</td>
              <td>{{ x.enfantEtat ? lib(L.etatEnfant, x.enfantEtat) : '' }}{{ x.enfantSexe ? ' · ' + x.enfantSexe : '' }}{{ x.enfantPoids ? ' · ' + x.enfantPoids + ' g' : '' }}</td></tr>
          } @empty { <tr><td colspan="4">Aucune (primigeste)</td></tr> }</tbody></table>
      }

      <h2>Grossesse actuelle</h2>
      @if (g) {
        <p class="ligne">DDR : <b>{{ g.ddr ? (g.ddr | date:'dd/MM/y') : '—' }}</b> · DPA : <b>{{ g.termePrevu | date:'dd/MM/y' }}</b>
          · Intervalle intergénésique : <b>{{ v.durees.intervalleIntergenesiqueMois ?? '—' }} mois</b> · Intervention intergénésique : {{ f.interventionIntergenesique ?? '—' }}</p>
      }
      <p class="ligne">Taille : {{ f.tailleEntree ?? '—' }} cm · Poids avant la grossesse : {{ f.poidsAvantGrossesse ?? '—' }} kg · TA : {{ ta(f.tensionSystolique, f.tensionDiastolique) }}
        · Muqueuses : {{ lib(L.muqueuses, f.muqueuses) }}</p>
      <p class="ligne">Cardio-vasculaire : {{ f.appareilCardio ?? '—' }} · Respiratoire : {{ f.appareilRespiratoire ?? '—' }} · Digestif : {{ f.appareilDigestif ?? '—' }}
        · Urinaire : {{ f.appareilUrinaire ?? '—' }} · Locomoteur : {{ f.appareilLocomoteur ?? '—' }}</p>
      @if (g) {
        <h3>Surveillance de la grossesse</h3>
        <table><thead><tr><th>CPN</th><th>Date</th><th>Terme</th><th>Poids</th><th>TA</th><th>HU</th><th>BCF</th><th>Présentation</th><th>Œdèmes</th><th>Observations</th></tr></thead>
          <tbody>@for (c of cpn(); track c.id) {
            <tr><td>{{ c.numero }}</td><td>{{ c.faiteLe | date:'dd/MM/y' }}</td><td>{{ sa(c.ageGestationnel) }}</td><td>{{ c.poids ?? '' }}</td>
              <td>{{ ta(c.tensionSystolique, c.tensionDiastolique) }}</td><td>{{ c.hauteurUterine ?? '' }}</td><td>{{ c.bruitsCoeur ?? '' }}</td>
              <td>{{ presentation(c.presentation) }}</td><td>{{ c.oedemes ? 'Oui' : c.oedemes === false ? 'Non' : '' }}</td><td>{{ c.observations ?? '' }}</td></tr>
          } @empty { <tr><td colspan="10">Aucune consultation prénatale enregistrée</td></tr> }</tbody></table>
      }

      <h2>Accouchement</h2>
      <p class="ligne">Entrée en salle de travail : <b>{{ h(f.entreeSalleTravail) }}</b> · Surveillance par : {{ f.surveillancePar ?? '—' }} · Accouchement effectué par : {{ f.accouchementPar ?? '—' }}</p>
      <div class="deux">
        <div class="cadre"><h3>1 · Examen obstétrical</h3>
          <p>Inspection : {{ f.inspection ?? '—' }}</p><p>Palpation : {{ f.palpation ?? '—' }}</p>
          <p>HU : {{ f.hauteurUterine ?? '—' }} cm · BCF : {{ f.bruitsCoeur ?? '—' }}/min</p>
          <p>Présentation : {{ f.presentationNature ?? '—' }} · {{ f.presentationOrientation ?? '' }} · {{ lib(L.hauteur, f.presentationHauteur) }}</p>
          <p>Col : {{ f.colLongueur ?? '—' }} · {{ lib(L.direction, f.colDirection) }} · dilatation {{ f.colDilatation ?? '—' }} cm</p>
          <p>Membranes : {{ lib(L.membranes, f.membranes) }}@if (f.membranesRompuesLe) { le {{ h(f.membranesRompuesLe) }} }</p>
          <p>Bassin : bi-crête {{ f.bassinBiCrete ?? '—' }} · bitrochantérien {{ f.bassinBitrochanterien ?? '—' }} · conjuguée externe {{ f.bassinConjugueeExterne ?? '—' }} cm
            → <b>{{ lib(L.bassin, f.bassin) }}</b></p></div>
        <div class="cadre"><h3>2 · Examen général</h3>
          <p>Taille : {{ f.tailleEntree ?? '—' }} cm · Poids : {{ f.poidsEntree ?? '—' }} kg</p>
          <p>TA : {{ ta(f.entreeSystolique, f.entreeDiastolique) }} · T° : {{ f.temperatureEntree ?? '—' }} °C</p>
          <p>Œdèmes : {{ oui(f.oedemes) }} · Anémie : {{ oui(f.anemie) }}</p>
          <p>Cœur : {{ f.coeur ?? '—' }} · Poumons : {{ f.poumons ?? '—' }}</p>
          <h3>3 · Pronostic</h3><p><b>{{ lib(L.pronostic, f.pronostic) }}</b></p></div>
      </div>
      <h3>Marche du travail</h3>
      <table><tbody>
        <tr><th>Dilatation</th><td>début {{ h(f.dilatationDebut) }}</td><td>fin {{ h(f.dilatationFin) }}</td><td>durée {{ duree(v.durees.dilatationMinutes) }}</td></tr>
        <tr><th>Rupture</th><td>{{ lib(L.rupture, f.rupture) }}</td><td>le {{ h(f.ruptureLe) }}</td><td>liquide {{ lib(L.liquide, f.liquide) }}</td></tr>
        <tr><th>Expulsion</th><td>début {{ h(f.expulsionDebut) }}</td><td>fin {{ h(f.expulsionFin) }}</td><td>durée {{ duree(v.durees.expulsionMinutes) }}</td></tr>
        <tr><th>Total</th><td>{{ duree(v.durees.totalMinutes) }}</td><td>Hauteur de la présentation : {{ lib(L.hauteur, f.hauteurPresentationTravail) }}</td><td>Épisiotomie : {{ oui(f.episiotomie) }}</td></tr>
      </tbody></table>
      <p class="ligne">Thérapeutiques : {{ f.therapeutiques ?? '—' }}</p>

      <h2>Délivrance</h2>
      <p class="ligne">Le {{ h(f.delivranceLe) }} · {{ lib(L.delivrance, f.typeDelivrance) }} · Pertes de sang : <b>{{ f.pertesSang ?? '—' }} mL</b></p>
      <div class="trois">
        <div class="cadre"><h3>Placenta</h3><p>{{ f.placentaIntegre === null ? '—' : f.placentaIntegre ? 'Complet' : 'Incomplet' }} · {{ f.placentaPoids ?? '—' }} g</p><p>Anomalies : {{ f.placentaAnomalies ?? '—' }}</p></div>
        <div class="cadre"><h3>Membranes</h3><p>{{ f.membranesIntegres === null ? '—' : f.membranesIntegres ? 'Complètes' : 'Incomplètes' }}</p><p>Point de rupture : {{ f.pointRupture ?? '—' }} cm</p></div>
        <div class="cadre"><h3>Cordon</h3><p>{{ f.cordonLongueur ?? '—' }} cm · insertion {{ lib(L.insertion, f.cordonInsertion) }}</p><p>Anomalies : {{ f.cordonAnomalies ?? '—' }}</p></div>
      </div>

      <h2>Nouveau-né</h2>
      @if (g?.accouchement; as acc) {
        <table><thead><tr><th>N°</th><th>Sexe</th><th>Issue</th><th>Poids</th><th>Taille</th><th>PC</th><th>Apgar 1′ / 5′</th><th>Malformations / observations</th></tr></thead>
          <tbody>@for (e of acc.enfants; track e.id) {
            <tr><td>{{ e.rang }}</td><td>{{ sexes[e.sexe] }}</td><td>{{ issues[e.issue] }}</td><td>{{ e.poids ?? '' }} g</td><td>{{ e.taille ?? '' }} cm</td>
              <td>{{ e.perimetreCranien ?? '' }} cm</td><td>{{ e.apgar1 ?? '—' }} / {{ e.apgar5 ?? '—' }}</td><td>{{ e.malformation ?? '' }} {{ e.observations ?? '' }}</td></tr>
          }</tbody></table>
        <p class="ligne">Mode : {{ modes[acc.mode] }}@if (acc.accoucheur) { · par {{ acc.accoucheur }} }</p>
      } @else { <p class="ligne">Accouchement non encore enregistré.</p> }

      @if (f.interventionNature) {
        <h2>Intervention</h2>
        <p class="ligne">Date : <b>{{ f.interventionLe ? (f.interventionLe | date:'dd/MM/y') : '—' }}</b> · Nature : <b>{{ f.interventionNature }}</b></p>
        <p class="ligne">Indications : {{ f.interventionIndications ?? '—' }}</p>
        <table><tbody><tr><th>Entrée au bloc</th><td>{{ h(f.entreeBloc) }}</td><th>Début</th><td>{{ h(f.debutIntervention) }}</td></tr>
          <tr><th>Extraction du fœtus</th><td>{{ h(f.extractionFoetus) }}</td><th>Fin</th><td>{{ h(f.finIntervention) }}</td></tr></tbody></table>
        <p class="ligne">Opérateur : {{ f.operateur ?? '—' }} · Aide : {{ f.aide ?? '—' }} · Anesthésiste : {{ f.anesthesiste ?? '—' }}</p>
        <p class="compte-rendu">{{ f.compteRenduOperatoire ?? '' }}</p>
      }
      @if (f.modifiePar) { <p class="ligne">Dernière mise à jour par {{ f.modifiePar }}.</p> }
      <app-pied-document [signataires]="[{role: 'La sage-femme'}, {role: 'Le médecin'}, {role: 'La structure', cachet: true}]" />
    </article>
  }
</main>`,
  styles: [`
    .page-impression { padding: 1rem; }
    .barre { display: flex; justify-content: space-between; gap: .6rem; margin-bottom: 1rem; flex-wrap: wrap; }
    .feuille { max-width: 210mm; margin: 0 auto; background: #fff; padding: 12mm; border: 1px solid var(--line); border-radius: 6px; font-size: 10.5pt; color: #111; line-height: 1.35; }
    .titre { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 2px solid #111; padding-bottom: .4rem; }
    h1 { margin: 0; font-size: 17pt; text-transform: uppercase; letter-spacing: .03em; }
    .titre p { margin: .1rem 0 0; }
    .hospit { display: grid; grid-template-columns: 1fr 1fr; gap: .1rem .8rem; font-size: 9.5pt; }
    h2 { margin: .9rem 0 .35rem; font-size: 11.5pt; text-transform: uppercase; background: #eef1f0; padding: .15rem .4rem; }
    h3 { margin: .3rem 0 .2rem; font-size: 10.5pt; }
    p { margin: .12rem 0; }
    .ligne { margin: .2rem 0; }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: .2rem .9rem; }
    .trois { display: grid; grid-template-columns: repeat(3, 1fr); gap: .5rem; }
    .cadre { border: 1px solid #bbb; padding: .35rem .5rem; break-inside: avoid; }
    table { width: 100%; border-collapse: collapse; margin: .25rem 0; font-size: 9.5pt; break-inside: avoid; }
    th, td { border: 1px solid #999; padding: .18rem .3rem; text-align: left; vertical-align: top; }
    th { background: #f4f6f5; }
    .compte-rendu { white-space: pre-wrap; border: 1px solid #bbb; padding: .4rem; min-height: 3rem; }
    footer { margin-top: 1rem; font-size: 8.5pt; color: #555; border-top: 1px solid #ccc; padding-top: .3rem; }
    @media print {
      .page-impression { padding: 0; }
      .feuille { border: 0; padding: 0; max-width: none; }
      @page { size: A4; margin: 12mm; }
    }
  `],
})
export class FicheObstetricaleImpressionComponent {
  private readonly route = inject(ActivatedRoute);
  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly v = signal<VueFiche | null>(null);
  readonly dg = signal<DossierGrossesse | null>(null);
  readonly a = signal<Antecedents | null>(null);
  readonly erreur = signal('');
  readonly L = L;
  private readonly ref = signal<Referentiels | null>(null);
  presentation(code: string | null): string { return this.ref()?.presentations.find(p => p.code === code)?.libelle ?? ''; }
  readonly duree = duree;
  readonly sa = sa;
  readonly sexes = libellesSexes as Record<string, string>;
  readonly issues = libellesIssues as Record<string, string>;
  readonly modes = libellesModes as Record<string, string>;

  constructor() {
    const fiches = inject(DossierObstetricalService);
    const maternite = inject(MaterniteService);
    maternite.referentiels().subscribe({next: r => this.ref.set(r)});
    forkJoin({v: fiches.fiche(this.id), g: maternite.dossier(this.id)}).subscribe({
      next: ({v, g}) => {
        this.v.set(v);
        this.dg.set(g);
        fiches.antecedents(g.patientId).pipe(catchError(() => of(null))).subscribe(a => this.a.set(a));
        if (this.route.snapshot.queryParamMap.get('imprimer') === '1') setTimeout(() => window.print(), 400);
      },
      error: e => this.erreur.set(e.status === 403 ? 'Votre compte ne permet pas de consulter ce dossier.' : 'Dossier introuvable.'),
    });
  }

  cpn() { return (this.dg()?.consultations ?? []).filter(c => !c.annuleLe); }
  imprimer(): void { window.print(); }
  lib(r: Record<string, string>, code: string | null | undefined): string { return code ? r[code] ?? code : '—'; }
  oui(b: boolean | null | undefined): string { return b === true ? 'Oui' : b === false ? 'Non' : '—'; }
  ta(s: number | null, d: number | null): string { return s && d ? `${s}/${d}` : '—'; }
  h(iso: string | null | undefined): string {
    if (!iso) return '……';
    const t = iso.length <= 10 ? `${iso}T00:00:00Z` : iso;
    return new Date(t).toLocaleString('fr-FR', {timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  }
}
