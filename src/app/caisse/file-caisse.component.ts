import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import {
  CaisseCentraleService, Du, FileCaisse, ICONES_SOURCE, Journal, MODES_REGLEMENT, PatientDu, RecuCaisse, Situation, TarifActe,
} from '../service/caisse-centrale.service';
import { GuideComponent } from '../shared/guide.component';

type Onglet = 'file' | 'recus' | 'tarifs';
interface Choix { du: Du; coche: boolean; montant: number | null; ouvert: boolean; }

/**
 * Caisse centrale : la file unique des patients qui doivent payer (tous services confondus), l'encaissement en une fois
 * avec un seul reçu, le journal de la journée et les tarifs des actes de service.
 */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, GuideComponent],
  template: `
<main class="ui-page caisse-centrale">
  <header class="ui-heading">
    <div>
      <h1>Caisse</h1>
      <p>Tous les paiements se font ici : consultation, analyses, médicaments, hospitalisation, kinésithérapie, maternité.</p>
    </div>
    <div class="table-actions">
      <a class="ui-button" routerLink="/caisse/visites"><mat-icon aria-hidden="true">receipt_long</mat-icon> Factures des visites</a>
    </div>
    <app-guide cle="caisse-centrale" />
  </header>

  <section class="indicateurs" aria-label="Situation de la caisse">
    <div class="carte attente"><span>À encaisser</span><strong>{{ fcfa(file()?.totalDu ?? 0) }}</strong>
      <small>{{ file()?.patients?.length ?? 0 }} patient(s) en attente</small></div>
    <div class="carte jour"><span>Encaissé aujourd’hui</span><strong>{{ fcfa(file()?.aujourdhui?.total ?? 0) }}</strong>
      <small>{{ file()?.aujourdhui?.recus ?? 0 }} reçu(s)</small></div>
    @for (m of modes; track m.cle) {
      <div class="carte mode"><span><mat-icon aria-hidden="true">{{ m.icone }}</mat-icon>{{ m.libelle }}</span>
        <strong>{{ fcfa(file()?.aujourdhui?.parMode?.[m.cle] ?? 0) }}</strong></div>
    }
  </section>

  <nav class="ui-onglets" role="tablist" aria-label="Rubriques de la caisse">
    <button type="button" role="tab" [class.actif]="onglet() === 'file'" [attr.aria-selected]="onglet() === 'file'" (click)="changer('file')">
      <mat-icon aria-hidden="true">groups</mat-icon> Patients à encaisser @if (file()?.patients?.length) { <em>{{ file()?.patients?.length }}</em> }</button>
    <button type="button" role="tab" [class.actif]="onglet() === 'recus'" [attr.aria-selected]="onglet() === 'recus'" (click)="changer('recus')">
      <mat-icon aria-hidden="true">receipt</mat-icon> Reçus et journal du jour</button>
    @if (auth.isUserAdmin()) {
      <button type="button" role="tab" [class.actif]="onglet() === 'tarifs'" [attr.aria-selected]="onglet() === 'tarifs'" (click)="changer('tarifs')">
        <mat-icon aria-hidden="true">sell</mat-icon> Tarifs des actes</button>
    }
  </nav>

  @if (erreur()) { <p class="notice erreur" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }
  @if (message()) { <p class="notice succes" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>{{ message() }}</p> }

  @switch (onglet()) {
    @case ('file') {
      <div class="poste">
        <section class="ui-panel file" aria-labelledby="titre-file">
          <div class="entete-file">
            <h2 id="titre-file">File des impayés</h2>
            <button class="ui-button" type="button" (click)="chargerFile()" [disabled]="chargement()" aria-label="Actualiser la file">
              <mat-icon aria-hidden="true">refresh</mat-icon></button>
          </div>
          <label class="recherche">
            <mat-icon aria-hidden="true">search</mat-icon>
            <input type="search" [(ngModel)]="recherche" (ngModelChange)="filtrer()" placeholder="Nom, nº de dossier, téléphone, nº de ticket"
                   aria-label="Rechercher un patient dans la file">
          </label>
          @if (chargement() && !file()) { <p class="vide">Chargement de la file…</p> }
          @if (file() && !patientsFiltres().length) {
            <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon>
              <p>{{ recherche ? 'Aucun patient ne correspond.' : 'Personne n’attend à la caisse : tout est réglé.' }}</p></div>
          }
          <ul class="patients">
            @for (p of patientsFiltres(); track p.patient.id) {
              <li>
                <button type="button" class="patient" [class.choisi]="situation()?.patient?.id === p.patient.id" (click)="choisir(p.patient.id)">
                  <span class="avatar" aria-hidden="true">{{ initiales(p.patient.nom) }}</span>
                  <span class="identite">
                    <strong>{{ p.patient.nom }}</strong>
                    <small>{{ p.patient.numeroDossier ?? 'Sans nº de dossier' }}@if (p.patient.sexe) { · {{ p.patient.sexe }} }@if (p.patient.age) { · {{ p.patient.age }} }</small>
                    <span class="services">@for (s of p.dettes; track s.source + s.id) { <mat-icon [title]="s.service" aria-hidden="true">{{ icone(s) }}</mat-icon> }
                      <small>{{ p.services.join(' · ') }}</small></span>
                  </span>
                  <span class="montant"><strong>{{ fcfa(p.total) }}</strong>@if (p.depuis) { <small>{{ depuis(p.depuis) }}</small> }</span>
                </button>
              </li>
            }
          </ul>
        </section>

        <section class="ui-panel guichet" aria-live="polite" aria-labelledby="titre-guichet">
          @if (!situation()) {
            <div class="vide grand"><mat-icon aria-hidden="true">point_of_sale</mat-icon>
              <h2 id="titre-guichet">Choisissez un patient</h2>
              <p>Tout ce qu’il doit, dans tous les services, s’affiche ici pour être encaissé en une fois.</p></div>
          } @else {
            @let s = situation()!;
            <header class="patient-entete">
              <span class="avatar grand" aria-hidden="true">{{ initiales(s.patient.nom) }}</span>
              <div>
                <h2 id="titre-guichet">{{ s.patient.nom }}</h2>
                <p>{{ s.patient.numeroDossier ?? 'Sans nº de dossier' }}@if (s.patient.sexe) { · {{ s.patient.sexe }} }@if (s.patient.age) { · {{ s.patient.age }} }@if (s.patient.telephone) { · {{ s.patient.telephone }} }</p>
              </div>
              <div class="du-total"><span>Doit en tout</span><strong>{{ fcfa(s.totalDu) }}</strong></div>
            </header>

            @if (!choix().length) {
              <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Ce patient ne doit plus rien.</p></div>
            } @else {
              <div class="dettes">
                <div class="tout"><label><input type="checkbox" [checked]="toutCoche()" (change)="toutCocher($any($event.target).checked)"> Tout payer</label>
                  <small>{{ coches() }} sur {{ choix().length }} élément(s)</small></div>
                @for (c of choix(); track c.du.source + c.du.id) {
                  <article class="dette" [class.coche]="c.coche">
                    <label class="case"><input type="checkbox" [(ngModel)]="c.coche" (ngModelChange)="recalculer()" [attr.aria-label]="'Payer : ' + c.du.libelle"></label>
                    <span class="pastille" [attr.data-source]="c.du.source" aria-hidden="true"><mat-icon>{{ icone(c.du) }}</mat-icon></span>
                    <div class="texte">
                      <span class="service">{{ c.du.service }}</span>
                      <strong>{{ c.du.libelle }}</strong>
                      <small>
                        Total {{ fcfa(c.du.total) }}
                        @if (c.du.partAssureur) { · assurance {{ fcfa(c.du.partAssureur) }} }
                        @if (c.du.encaisse) { · déjà payé {{ fcfa(c.du.encaisse) }} }
                        @if (c.du.depuis) { · {{ c.du.depuis | date:'dd/MM HH:mm' }} }
                      </small>
                      @if (c.du.details.length) {
                        <button type="button" class="detail" (click)="c.ouvert = !c.ouvert" [attr.aria-expanded]="c.ouvert">
                          {{ c.ouvert ? 'Masquer le détail' : 'Voir le détail' }}</button>
                        @if (c.ouvert) { <ul class="details">@for (d of c.du.details; track $index) { @if (d) { <li>{{ d }}</li> } }</ul> }
                      }
                    </div>
                    <label class="somme">
                      <span>Reste {{ fcfa(c.du.reste) }}</span>
                      <input type="number" min="1" [max]="c.du.maximum" step="1" [(ngModel)]="c.montant" (ngModelChange)="recalculer()"
                             [disabled]="!c.coche" [attr.aria-label]="'Montant payé pour ' + c.du.libelle">
                      @if (c.du.maximum > c.du.reste) { <small>avance possible jusqu’à {{ fcfa(c.du.maximum) }}</small> }
                    </label>
                  </article>
                }
              </div>

              @if (peutEncaisser) {
                <form class="paiement" (ngSubmit)="encaisser()">
                  <fieldset class="modes">
                    <legend>Mode de paiement</legend>
                    @for (m of modes; track m.cle) {
                      <label [class.actif]="mode === m.cle"><input type="radio" name="mode" [value]="m.cle" [(ngModel)]="mode">
                        <mat-icon aria-hidden="true">{{ m.icone }}</mat-icon>{{ m.libelle }}</label>
                    }
                  </fieldset>
                  @if (mode === 'MOBILE_MONEY' || mode === 'VIREMENT') {
                    <label class="ui-field">Référence de la transaction
                      <input name="referenceExterne" [(ngModel)]="referenceExterne" maxlength="80" required placeholder="Numéro du SMS de l’opérateur ou de l’avis"></label>
                  }
                  @if (mode === 'ESPECES') {
                    <div class="especes">
                      <label class="ui-field">Somme remise par le patient <span class="facultatif">(facultatif)</span>
                        <input type="number" name="remis" min="0" step="1" [(ngModel)]="remis"></label>
                      <div class="monnaie" [class.manque]="monnaie() !== null && monnaie()! < 0">
                        <span>{{ monnaie() !== null && monnaie()! < 0 ? 'Il manque' : 'Monnaie à rendre' }}</span>
                        <strong>{{ monnaie() === null ? '—' : fcfa(abs(monnaie()!)) }}</strong>
                      </div>
                    </div>
                  }
                  @if (invalide()) { <p class="notice erreur petit" role="alert">{{ invalide() }}</p> }
                  <button class="ui-button primary encaisser" type="submit" [disabled]="!!invalide() || envoi()">
                    <mat-icon aria-hidden="true">payments</mat-icon>
                    {{ envoi() ? 'Encaissement…' : 'Encaisser ' + fcfa(totalChoisi()) }}</button>
                </form>
              } @else {
                <p class="notice">Votre compte peut consulter la caisse mais pas encaisser.</p>
              }
            }

            @if (s.recus.length) {
              <details class="historique">
                <summary>Derniers reçus de ce patient ({{ s.recus.length }})</summary>
                <ul>@for (r of s.recus; track r.id) {
                  <li [class.annule]="r.annuleLe"><a [routerLink]="['/caisse/recus', r.id]">{{ r.numero }}</a>
                    <span>{{ r.emisLe | date:'dd/MM/yyyy HH:mm' }}</span><strong>{{ fcfa(r.total) }}</strong>
                    @if (r.annuleLe) { <span class="ui-tag danger">Annulé</span> }</li>
                }</ul>
              </details>
            }
          }
        </section>
      </div>
    }

    @case ('recus') {
      <section class="ui-panel journal" aria-labelledby="titre-journal">
        <div class="entete-file">
          <h2 id="titre-journal">Journal de caisse</h2>
          <div class="actions">
            <label class="ui-field jour">Journée <input type="date" [(ngModel)]="jour" (ngModelChange)="chargerJournal()"></label>
            <button class="ui-button" type="button" (click)="imprimerJournal()" [disabled]="!journal()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
          </div>
        </div>
        @if (journal(); as j) {
          <div class="totaux">
            <div class="carte jour"><span>Total encaissé</span><strong>{{ fcfa(j.totaux.total) }}</strong><small>{{ j.totaux.recus }} reçu(s)@if (j.totaux.annules) { · {{ j.totaux.annules }} annulé(s) }</small></div>
            <div class="bloc"><h3>Par mode</h3>@for (m of modes; track m.cle) { <p><span>{{ m.libelle }}</span><strong>{{ fcfa(j.totaux.parMode[m.cle] ?? 0) }}</strong></p> }</div>
            <div class="bloc"><h3>Par service</h3>@for (e of entrees(j.totaux.parService); track e[0]) { <p><span>{{ e[0] }}</span><strong>{{ fcfa(e[1]) }}</strong></p> } @empty { <p class="muet">Aucun encaissement.</p> }</div>
            <div class="bloc"><h3>Par caissier</h3>@for (e of entrees(j.totaux.parCaissier); track e[0]) { <p><span>{{ e[0] }}</span><strong>{{ fcfa(e[1]) }}</strong></p> } @empty { <p class="muet">—</p> }</div>
          </div>
          @if (!j.recus.length) { <div class="vide"><mat-icon aria-hidden="true">receipt</mat-icon><p>Aucun reçu ce jour-là.</p></div> }
          @else {
            <div class="data-table-scroll"><table>
              <thead><tr><th scope="col">Reçu</th><th scope="col">Heure</th><th scope="col">Patient</th><th scope="col">Services</th>
                <th scope="col">Mode</th><th scope="col" class="nombre">Montant</th><th scope="col"></th></tr></thead>
              <tbody>@for (r of j.recus; track r.id) {
                <tr [class.annule]="r.annuleLe">
                  <td><strong>{{ r.numero }}</strong>@if (r.annuleLe) { <span class="ui-tag danger">Annulé</span> }</td>
                  <td>{{ r.emisLe | date:'HH:mm' }}</td>
                  <td>{{ r.patient.nom }}<small class="muet"> · {{ r.patient.numeroDossier }}</small></td>
                  <td>{{ servicesDu(r) }}</td>
                  <td>{{ libelleMode(r.mode) }}</td>
                  <td class="nombre">{{ fcfa(r.total) }}</td>
                  <td class="actions-ligne"><a class="ui-button" [routerLink]="['/caisse/recus', r.id]">Voir</a></td>
                </tr>
              }</tbody>
            </table></div>
          }
        }
      </section>
    }

    @case ('tarifs') {
      <section class="ui-panel tarifs" aria-labelledby="titre-tarifs">
        <h2 id="titre-tarifs">Tarifs des actes de service</h2>
        <p class="muet">Quand un service enregistre un de ces actes, son prix part automatiquement dans la file de la caisse.
          Laissez 0 pour un acte gratuit (par exemple la gratuité de la césarienne ou des CPN) : rien ne sera demandé au patient.
          Les consultations se tarifent dans « Motifs de consultation », les analyses dans « Types d’analyse », les médicaments dans la pharmacie,
          les nuitées par chambre et les séances de kinésithérapie dans chaque programme.</p>
        <form (ngSubmit)="enregistrerTarifs()">
          <table class="grille-tarifs">
            <thead><tr><th scope="col">Acte</th><th scope="col">Service</th><th scope="col" class="nombre">Prix (FCFA)</th></tr></thead>
            <tbody>@for (t of tarifs(); track t.acte) {
              <tr><td>{{ t.libelle }}</td><td>{{ t.module === 'MATERNITE' ? 'Maternité' : t.module }}</td>
                <td class="nombre"><input type="number" min="0" step="1" [name]="t.acte" [(ngModel)]="t.montant" [attr.aria-label]="'Prix : ' + t.libelle"></td></tr>
            }</tbody>
          </table>
          <button class="ui-button primary" type="submit" [disabled]="envoi()"><mat-icon aria-hidden="true">save</mat-icon> Enregistrer les tarifs</button>
        </form>
      </section>
    }
  }
</main>
`,
  styles: [`
    .indicateurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr)); gap: .7rem; margin-bottom: 1rem; }
    .carte { display: grid; gap: .15rem; padding: .85rem 1rem; border-radius: 14px; background: #fff; border: 1px solid var(--line); }
    .carte span { display: inline-flex; align-items: center; gap: .35rem; color: var(--muted); font-size: .8rem; font-weight: 600; }
    .carte span mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .carte strong { font: 700 1.3rem/1.2 var(--title-font); font-variant-numeric: tabular-nums; }
    .carte small { color: var(--muted); font-size: .76rem; }
    .carte.attente { background: #fff7e8; border-color: #f1d39a; }
    .carte.attente strong { color: #7a4a00; }
    .carte.jour { background: var(--nav, #0f3d36); border-color: transparent; color: #fff; }
    .carte.jour span, .carte.jour small { color: #cfe6e1; }
    .ui-onglets { margin-bottom: 1rem; }
    .notice { display: flex; align-items: center; gap: .5rem; padding: .65rem .9rem; border-radius: 10px; background: var(--surface-muted, #f2f5f4);
      border: 1px solid var(--line); margin: 0 0 .9rem; }
    .notice.erreur { color: #842637; background: #fff1f3; border-color: #ebbec7; }
    .notice.succes { color: #14564e; background: var(--accent-soft); border-color: #b5dcd1; }
    .notice.petit { margin: 0; font-size: .85rem; }
    .poste { display: grid; grid-template-columns: minmax(17rem, .8fr) minmax(0, 1.4fr); gap: 1rem; align-items: start; }
    .entete-file { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; margin-bottom: .7rem; }
    .entete-file h2, .tarifs h2 { margin: 0; font: 700 1.1rem/1.3 var(--title-font); }
    .entete-file .actions { display: flex; align-items: end; gap: .5rem; }
    .recherche { position: relative; display: block; margin-bottom: .6rem; }
    .recherche mat-icon { position: absolute; left: .7rem; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .recherche input { width: 100%; padding-left: 2.5rem; }
    .patients { list-style: none; margin: 0; padding: 0; display: grid; gap: .4rem; max-height: 62vh; overflow: auto; }
    .patient { display: grid; grid-template-columns: auto 1fr auto; gap: .65rem; align-items: center; width: 100%; padding: .6rem .7rem;
      border: 1px solid var(--line); border-radius: 12px; background: #fff; text-align: left; font: inherit; color: var(--ink); cursor: pointer;
      transition: border-color .15s, box-shadow .15s, background .15s; }
    .patient:hover { border-color: #9ccabf; }
    .patient.choisi { border-color: var(--accent); background: #f3faf8; box-shadow: 0 0 0 3px #0f766e22; }
    .avatar { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 50%; background: var(--accent-soft); color: #14564e;
      font-weight: 700; font-size: .85rem; }
    .avatar.grand { width: 3.2rem; height: 3.2rem; font-size: 1.05rem; }
    .identite { display: grid; min-width: 0; gap: .1rem; }
    .identite strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .identite small { color: var(--muted); font-size: .76rem; }
    .services { display: flex; align-items: center; gap: .2rem; color: var(--accent); }
    .services mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .services small { margin-left: .25rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .montant { display: grid; justify-items: end; }
    .montant strong { font-variant-numeric: tabular-nums; color: #7a4a00; }
    .montant small { color: var(--muted); font-size: .72rem; }
    .vide { display: grid; justify-items: center; gap: .3rem; padding: 1.5rem .5rem; color: var(--muted); text-align: center; }
    .vide mat-icon { font-size: 2rem; width: 2rem; height: 2rem; color: #9ccabf; }
    .vide.grand { padding: 3.5rem 1rem; }
    .vide.grand mat-icon { font-size: 3rem; width: 3rem; height: 3rem; }
    .vide h2, .vide p { margin: 0; }
    .patient-entete { display: grid; grid-template-columns: auto 1fr auto; gap: .8rem; align-items: center; padding-bottom: .8rem;
      border-bottom: 1px solid var(--line); margin-bottom: .8rem; }
    .patient-entete h2 { margin: 0; font: 700 1.2rem/1.25 var(--title-font); }
    .patient-entete p { margin: .1rem 0 0; color: var(--muted); font-size: .85rem; }
    .du-total { display: grid; justify-items: end; }
    .du-total span { font-size: .75rem; color: var(--muted); }
    .du-total strong { font: 700 1.35rem/1.2 var(--title-font); color: #7a4a00; font-variant-numeric: tabular-nums; }
    .dettes { display: grid; gap: .5rem; }
    .tout { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
    .tout small { color: var(--muted); font-weight: 400; }
    .dette { display: grid; grid-template-columns: auto auto 1fr 10.5rem; gap: .65rem; align-items: start; padding: .7rem; border-radius: 12px;
      border: 1px solid var(--line); background: #fafcfb; opacity: .7; transition: opacity .15s, border-color .15s, background .15s; }
    .dette.coche { opacity: 1; background: #fff; border-color: #b5dcd1; }
    .case input, .tout input { width: 1.15rem; height: 1.15rem; accent-color: var(--accent); }
    .case { padding-top: .5rem; }
    .pastille { display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border-radius: 10px; background: #e7f3f0; color: var(--accent); }
    .pastille[data-source=PHARMACIE] { background: #eef2fd; color: #2f4fa8; }
    .pastille[data-source=SEJOUR] { background: #f4eefd; color: #6a3fb0; }
    .pastille[data-source=REEDUCATION] { background: #fdf1e8; color: #a3520f; }
    .pastille[data-source=PRESTATION] { background: #fdeef4; color: #a12d63; }
    .texte { display: grid; gap: .12rem; min-width: 0; }
    .texte .service { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 700; }
    .texte small { color: var(--muted); font-size: .78rem; }
    .detail { justify-self: start; padding: 0; border: 0; background: none; color: var(--accent); font: inherit; font-size: .78rem; font-weight: 600; cursor: pointer; }
    .details { margin: .2rem 0 0; padding-left: 1rem; font-size: .8rem; color: #3c5652; }
    .somme { display: grid; gap: .2rem; justify-items: end; font-size: .78rem; color: var(--muted); }
    .somme input { width: 100%; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
    .somme small { font-size: .7rem; text-align: right; }
    .paiement { display: grid; gap: .8rem; margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed var(--line); }
    .modes { display: flex; flex-wrap: wrap; gap: .4rem; border: 0; padding: 0; margin: 0; }
    .modes legend { font-weight: 600; margin-bottom: .4rem; }
    .modes label { display: inline-flex; align-items: center; gap: .35rem; padding: .5rem .8rem; border-radius: 10px; border: 1px solid var(--line);
      background: #fff; cursor: pointer; font-weight: 600; }
    .modes label.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .modes input { position: absolute; opacity: 0; pointer-events: none; }
    .especes { display: grid; grid-template-columns: 1fr 1fr; gap: .7rem; align-items: end; }
    .monnaie { display: grid; padding: .55rem .8rem; border-radius: 10px; background: #ecf7f4; }
    .monnaie span { font-size: .75rem; color: #14564e; }
    .monnaie strong { font-size: 1.2rem; font-variant-numeric: tabular-nums; }
    .monnaie.manque { background: #fff1f3; }
    .monnaie.manque span, .monnaie.manque strong { color: #8f1d2c; }
    .encaisser { justify-self: stretch; justify-content: center; min-height: 3.2rem; font-size: 1.05rem; }
    .historique { margin-top: 1rem; }
    .historique summary { cursor: pointer; color: var(--accent); font-weight: 600; }
    .historique ul { list-style: none; padding: 0; margin: .5rem 0 0; display: grid; gap: .3rem; }
    .historique li { display: flex; gap: .7rem; align-items: center; font-size: .85rem; }
    .historique li.annule { text-decoration: line-through; color: var(--muted); }
    .totaux { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .7rem; margin-bottom: 1rem; }
    .bloc { padding: .7rem .9rem; border-radius: 12px; border: 1px solid var(--line); }
    .bloc h3 { margin: 0 0 .4rem; font-size: .82rem; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
    .bloc p { display: flex; justify-content: space-between; margin: .15rem 0; font-size: .88rem; }
    .muet { color: var(--muted); }
    .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    tr.annule td { color: var(--muted); text-decoration: line-through; }
    tr.annule td:first-child { text-decoration: none; }
    .actions-ligne { text-align: right; }
    .jour input { min-width: 10rem; }
    .grille-tarifs { width: 100%; border-collapse: collapse; margin: .8rem 0 1rem; }
    .grille-tarifs th, .grille-tarifs td { padding: .5rem; border-bottom: 1px solid var(--line); text-align: left; }
    .grille-tarifs input { width: 9rem; text-align: right; }
    .tarifs .muet { max-width: 60rem; }
    @media (max-width: 980px) { .poste { grid-template-columns: 1fr; } .patients { max-height: none; } }
    @media (max-width: 560px) { .dette { grid-template-columns: auto auto 1fr; } .somme { grid-column: 1 / -1; } .especes { grid-template-columns: 1fr; } }
    @media print {
      .ui-heading .table-actions, .ui-onglets, .indicateurs, app-guide, .entete-file .actions button, .actions-ligne { display: none !important; }
    }
  `],
})
export class FileCaisseComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly modes = MODES_REGLEMENT;
  readonly onglet = signal<Onglet>('file');
  readonly file = signal<FileCaisse | null>(null);
  readonly situation = signal<Situation | null>(null);
  readonly choix = signal<Choix[]>([]);
  readonly journal = signal<Journal | null>(null);
  readonly tarifs = signal<TarifActe[]>([]);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly message = signal('');
  private readonly terme = signal('');
  private readonly version = signal(0);

  recherche = '';
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  jour = this.aujourdhui();
  private reference?: string;

  readonly patientsFiltres = computed(() => {
    const t = this.normaliser(this.terme());
    const liste = this.file()?.patients ?? [];
    if (!t) return liste;
    return liste.filter(p => this.normaliser(`${p.patient.nom} ${p.patient.numeroDossier ?? ''} ${p.patient.telephone ?? ''}`).includes(t)
      || p.dettes.some(d => String(d.id) === t));
  });
  readonly totalChoisi = computed(() => { this.version(); return this.choix().filter(c => c.coche).reduce((s, c) => s + (Number(c.montant) || 0), 0); });
  readonly coches = computed(() => { this.version(); return this.choix().filter(c => c.coche).length; });
  readonly toutCoche = computed(() => { this.version(); return this.choix().length > 0 && this.choix().every(c => c.coche); });

  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      const onglet = params.get('onglet');
      this.onglet.set(onglet === 'recus' || onglet === 'tarifs' ? onglet : 'file');
      if (this.onglet() === 'recus') this.chargerJournal();
      if (this.onglet() === 'tarifs') this.chargerTarifs();
      const patient = Number(params.get('patient'));
      if (Number.isSafeInteger(patient) && patient > 0) this.choisir(patient);
    });
    this.chargerFile();
  }

  changer(onglet: Onglet): void {
    void this.router.navigate([], {queryParams: {onglet: onglet === 'file' ? null : onglet}, queryParamsHandling: 'merge'});
  }

  chargerFile(): void {
    this.chargement.set(true);
    this.caisse.file().pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: f => this.file.set(f),
      error: e => this.erreur.set(e.status === 403 ? 'Votre compte n’a pas accès à la caisse.' : 'Impossible de charger la file de la caisse.'),
    });
  }

  filtrer(): void { this.terme.set(this.recherche); }

  choisir(patientId: number): void {
    this.erreur.set('');
    this.caisse.patient(patientId).subscribe({
      next: s => {
        this.situation.set(s);
        this.choix.set(s.dettes.map(du => ({du, coche: true, montant: du.reste > 0 ? du.reste : du.maximum, ouvert: false})));
        this.mode = 'ESPECES';
        this.referenceExterne = '';
        this.remis = null;
        this.reference = undefined;
        this.version.update(v => v + 1);
      },
      error: () => this.erreur.set('Impossible de charger ce que doit ce patient.'),
    });
  }

  toutCocher(valeur: boolean): void { this.choix().forEach(c => c.coche = valeur); this.recalculer(); }
  recalculer(): void { this.version.update(v => v + 1); }

  monnaie(): number | null {
    return this.remis === null || this.remis === undefined || (this.remis as unknown) === '' ? null : Number(this.remis) - this.totalChoisi();
  }

  invalide(): string {
    const choisis = this.choix().filter(c => c.coche);
    if (!choisis.length) return 'Cochez au moins un élément à payer.';
    for (const c of choisis) {
      const m = Number(c.montant);
      if (!Number.isSafeInteger(m) || m <= 0) return `Montant invalide pour « ${c.du.libelle} ».`;
      if (m > c.du.maximum) return `Le montant dépasse ce qui reste à payer pour « ${c.du.libelle} ».`;
    }
    if ((this.mode === 'MOBILE_MONEY' || this.mode === 'VIREMENT') && !this.referenceExterne.trim()) return 'Saisissez la référence de la transaction.';
    const monnaie = this.monnaie();
    if (this.mode === 'ESPECES' && monnaie !== null && monnaie < 0) return 'La somme remise ne couvre pas le total.';
    return '';
  }

  encaisser(): void {
    const s = this.situation();
    if (!s || this.invalide() || this.envoi()) return;
    // Même référence si l'envoi est répété après une coupure : le serveur ne compte le passage qu'une fois.
    this.reference ??= crypto.randomUUID();
    this.envoi.set(true);
    this.erreur.set('');
    this.caisse.encaisser(s.patient.id, {
      mode: this.mode, reference: this.reference,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim(),
      remis: this.mode === 'ESPECES' && this.monnaie() !== null ? Number(this.remis) : null,
      lignes: this.choix().filter(c => c.coche).map(c => ({source: c.du.source, id: c.du.id, montant: Number(c.montant)})),
    }).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: recu => {
        this.reference = undefined;
        void this.router.navigate(['/caisse/recus', recu.id], {queryParams: {nouveau: 1}});
      },
      error: e => {
        this.erreur.set(e.error?.detail ?? (e.status === 403 ? 'Votre compte ne permet pas d’encaisser.'
          : e.status === 0 ? 'Connexion interrompue. Réessayez : le paiement ne sera pas compté deux fois.' : 'L’encaissement a échoué.'));
        if (e.status === 409) { this.reference = undefined; this.choisir(s.patient.id); this.chargerFile(); }
      },
    });
  }

  chargerJournal(): void {
    this.caisse.journal(this.jour).subscribe({
      next: j => this.journal.set(j),
      error: () => this.erreur.set('Impossible de charger le journal de caisse.'),
    });
  }

  imprimerJournal(): void { window.print(); }

  chargerTarifs(): void {
    this.caisse.tarifs().subscribe({next: t => this.tarifs.set(t), error: () => this.erreur.set('Impossible de charger les tarifs.')});
  }

  enregistrerTarifs(): void {
    const tarifs = this.tarifs().map(t => ({...t, montant: Number(t.montant) || 0}));
    if (tarifs.some(t => !Number.isSafeInteger(t.montant) || t.montant < 0)) { this.erreur.set('Les tarifs doivent être des montants entiers.'); return; }
    this.envoi.set(true);
    this.caisse.fixerTarifs(tarifs).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: t => { this.tarifs.set(t); this.message.set('Tarifs enregistrés. Ils s’appliquent aux prochains actes.'); this.erreur.set(''); },
      error: () => this.erreur.set('Les tarifs n’ont pas été enregistrés.'),
    });
  }

  icone(du: Du): string { return ICONES_SOURCE[du.source]; }
  libelleMode(mode: string): string { return this.modes.find(m => m.cle === mode)?.libelle ?? mode; }
  servicesDu(r: RecuCaisse): string { return [...new Set(r.lignes.map(l => l.service))].join(', '); }
  entrees(objet: Record<string, number>): [string, number][] { return Object.entries(objet ?? {}).filter(([, v]) => v > 0); }
  initiales(nom: string): string { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]?.toUpperCase()).join(''); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  abs(n: number): number { return Math.abs(n); }

  depuis(date: string): string {
    const d = new Date(date);
    const minutes = Math.round((Date.now() - d.getTime()) / 60000);
    if (minutes < 60) return `il y a ${Math.max(1, minutes)} min`;
    if (minutes < 24 * 60) return `depuis ${d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}`;
    return `depuis le ${d.toLocaleDateString('fr-FR')}`;
  }

  private normaliser(t: string): string { return t.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); }
  private aujourdhui(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
