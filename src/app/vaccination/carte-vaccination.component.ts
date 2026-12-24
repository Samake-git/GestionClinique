import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, OnDestroy } from '@angular/core';
import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { isoAujourdhui } from '../shared/calendrier.component';
import { PapierService } from '../shared/papier.service';
import { Carnet, DoseVue, EntreeCarnet, sexeEnfant } from './vaccination.service';

/** Carte de vaccination remise à la famille (A4) : les cases des doses à venir restent vides pour être remplies à la main dans un autre centre. */
@Component({
  selector: 'app-carte-vaccination',
  standalone: true,
  imports: [DatePipe, EnteteDocumentComponent, PiedDocumentComponent],
  host: {class: 'papier-seul'},
  template: `
@let e = carnet().enfant;
<app-entete-document service="Service de vaccination" titre="Carte de vaccination" [numero]="'Nº ' + (e.dossier || e.id)" precision="Selon le calendrier vaccinal du PEV" />
<section class="enfant">
  <div class="large"><span>Nom et prénom</span><strong>{{ e.nom }}</strong></div>
  <div><span>Sexe</span><strong>{{ sexeEnfant(e.sexe) || '………………' }}</strong></div>
  <div><span>Date de naissance</span><strong>{{ e.naissance ? (e.naissance | date:'dd/MM/yyyy') : '…… / …… / …………' }}{{ e.naissanceEstimee ? ' (estimée)' : '' }}</strong></div>
  <div class="large"><span>Mère, père ou tuteur</span><strong>{{ e.contact || '………………………………………' }}</strong></div>
  <div><span>Téléphone</span><strong>{{ e.telephone || e.contactTelephone || '………………………' }}</strong></div>
  <div><span>Adresse</span><strong>{{ e.adresse || '………………………' }}</strong></div>
</section>

<table>
  <colgroup><col style="width: 10%"><col style="width: 32%"><col style="width: 10%"><col style="width: 10%"><col style="width: 8%"><col style="width: 15%"><col style="width: 15%"></colgroup>
  <thead><tr><th>Âge</th><th>Vaccin et maladies évitées</th><th>Prévu le</th><th>Fait le</th><th>Nº de lot</th><th>Voie et site</th><th>Lieu et visa</th></tr></thead>
  @for (g of groupes(); track g.age) {
    <tbody>
      @for (d of g.doses; track d.code; let premier = $first) {
        <tr [class.faite]="d.faite">
          @if (premier) { <th scope="rowgroup" [attr.rowspan]="g.doses.length">{{ g.libelle }}</th> }
          <td><b>{{ d.libelle }}</b><small>{{ d.maladies }}</small></td>
          <td class="serre">{{ d.statut === 'HORS_DELAI' ? 'âge dépassé' : (d.prevueLe | date:'dd/MM/yyyy') }}</td>
          <td class="serre"><b>{{ d.faite ? (d.faite.le | date:'dd/MM/yyyy') : '' }}</b></td><td>{{ d.faite?.lot }}</td>
          <td class="petit">{{ voie(d) }}</td>
          <td class="petit">{{ d.faite ? lieu(d.faite) : '' }}@if (d.faite?.auteur) { <br>{{ d.faite?.auteur }} }</td></tr>
      }
    </tbody>
  }
</table>

<section class="bas">
  <div><h2>Prochaines visites</h2>
    @if (visites().length) { <ul>@for (v of visites(); track v.le) { <li><b>{{ v.le === '0000-00-00' ? 'Dès que possible' : (v.le | date:'dd/MM/yyyy') }}</b> : {{ v.vaccins }}</li> }</ul>
      @if (suite()) { <p class="petit">Les doses suivantes seront fixées à la visite, avec au moins 4 semaines entre deux doses du même vaccin.</p> } }
    @else if (carnet().completementVaccine) { <p><b>Toutes les doses prévues sont faites.</b></p> }
    @if (reactions().length) { <h2>Réactions signalées</h2><ul>@for (r of reactions(); track r.code) { <li>{{ r.libelle }} : {{ r.faite!.mapi }}</li> }</ul> }</div>
  <div><h2>Conseils aux parents</h2>
    <ul><li>Apportez cette carte à chaque visite et gardez-la : elle est demandée à l’école et en voyage.</li>
      <li>Un enfant en retard peut toujours être vacciné : revenez dès que possible.</li>
      <li>Après un vaccin, une petite fièvre ou une douleur est fréquente. Revenez vite si la fièvre est forte, si l’enfant ne tète plus, convulse ou respire mal.</li></ul></div>
</section>
<app-pied-document [signataires]="[{role: 'Signature du parent ou tuteur'}, {role: 'Cachet et signature du centre', cachet: true}]" />`,
  styles: [`
    :host { color: #1d2b29; font-size: 9pt; line-height: 1.3; }
    .enfant { display: grid; grid-template-columns: repeat(4, 1fr); gap: .3rem .9rem; margin-bottom: .6rem; padding: .5rem .7rem; border: 1.5px solid #0f766e; border-radius: 6px; }
    .enfant .large { grid-column: span 2; }
    .enfant span { display: block; font-size: 7.5pt; color: #4d625e; }
    .enfant strong { font-size: 10.5pt; }
    table { width: 100%; border-collapse: collapse; font-size: 8pt; table-layout: fixed; }
    td small { display: block; font-size: 6.3pt; line-height: 1.1; color: #4d625e; }
    .serre { white-space: nowrap !important; font-variant-numeric: tabular-nums; }
    th, td { padding: .1rem .3rem; border: 1px solid #9fb3ae; text-align: left; vertical-align: middle; }
    tbody { break-inside: avoid; }
    tbody tr { height: 6.5mm; line-height: 1.12; }
    thead th { background: #0f766e; color: #fff; font-size: 7.5pt; }
    tbody th { background: #e3efec; }
    tr.faite td { background: #eef8f3; }
    thead th, tbody th, tr.faite td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .petit { font-size: 7pt; }
    .bas { display: grid; grid-template-columns: 1fr 1.25fr; gap: 1rem; margin-top: .35rem; font-size: 8pt; break-inside: avoid; }
    app-entete-document { zoom: .88; }
    app-pied-document { --hauteur-signature: 4.2rem; zoom: .88; }
    h2 { margin: .2rem 0 .1rem; font-size: 9pt; color: #0f3d36; }
    ul { margin: 0; padding-left: 1rem; } p { margin: 0; }
  `],
})
export class CarteVaccinationComponent implements OnDestroy {
  /** Marges réduites : la carte tient sur une seule feuille A4. */
  private readonly page = inject(DOCUMENT).createElement('style');
  constructor() {
    this.page.textContent = '@page { size: A4 portrait; margin: 8mm 10mm 11mm; }';
    inject(DOCUMENT).head.appendChild(this.page);
  }
  ngOnDestroy(): void { this.page.remove(); }
  readonly sexeEnfant = sexeEnfant;
  private readonly papier = inject(PapierService);
  readonly carnet = input.required<Carnet>();
  readonly groupes = computed(() => {
    const ages = new Map<number, EntreeCarnet[]>();
    for (const d of this.carnet().calendrier) ages.set(d.ageJours, [...(ages.get(d.ageJours) ?? []), d]);
    return [...ages].sort((a, b) => a[0] - b[0]).map(([age, doses]) => ({age, doses, libelle: age ? doses[0].ageLibelle : 'Naissance'}));
  });
  readonly aujourdhui = isoAujourdhui();
  /** Une ligne par visite. Deux doses du même vaccin ne sont jamais annoncées à moins de 4 semaines l'une de l'autre : celles d'après se fixent à la visite. */
  private readonly plan = computed(() => {
    const c = this.carnet(), dates = new Map<string, string[]>(), derniere = new Map<string, string>();
    let suite = false;
    for (const d of c.calendrier.filter(x => !x.faite && x.statut !== 'HORS_DELAI')) {
      const le = d.statut === 'A_VENIR' || !c.prochainRendezVous ? d.prevueLe : c.prochainRendezVous, avant = derniere.get(d.antigene);
      if (avant !== undefined && (Date.parse(le) - Date.parse(avant < this.aujourdhui ? this.aujourdhui : avant)) / 86_400_000 < 28) { suite = true; continue; }
      derniere.set(d.antigene, le);
      const cle = le < this.aujourdhui ? '0000-00-00' : le;
      dates.set(cle, [...(dates.get(cle) ?? []), d.libelle.replace(/ \(.*\)/, '')]);
    }
    return {suite, visites: [...dates].sort(([a], [b]) => a.localeCompare(b)).slice(0, 6).map(([le, v]) => ({le, vaccins: v.join(', ')}))};
  });
  readonly visites = computed(() => this.plan().visites);
  readonly suite = computed(() => this.plan().suite);
  readonly reactions = computed(() => this.carnet().calendrier.filter(d => d.faite?.mapi));

  voie(d: EntreeCarnet): string { return [d.voie, d.faite?.site || d.site].filter(Boolean).join(', '); }
  lieu(d: DoseVue): string { return d.externe ? d.lieuExterne || 'Autre centre' : d.salleNaissance ? 'Salle de naissance' : this.papier.structure()?.nom ?? ''; }
}
