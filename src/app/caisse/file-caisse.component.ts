import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { messageErreur } from '../shared/message-erreur';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, Subject, switchMap, tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../service/auth.service';
import {
  CaisseCentraleService, Du, FileCaisse, ICONES_SOURCE, Journal, MODES_REGLEMENT, OrdreFile, PatientDu, RecuCaisse, TarifActe,
} from '../service/caisse-centrale.service';
import { AutrePosteComponent } from '../hors-ligne/autre-poste.component';
import { GuideComponent } from '../shared/guide.component';
import { EncaissementComponent } from './encaissement.component';
import { ClotureCaisseComponent } from './cloture-caisse.component';
import { ModaleComponent } from '../shared/modale.component';
import { SessionCourante } from '../service/caisse-centrale.service';
import { ChoixPayeurComponent } from './choix-payeur.component';

type Onglet = 'file' | 'recus' | 'patients' | 'tarifs';

/**
 * Caisse centrale : la file unique des patients qui doivent payer (tous services confondus), l'encaissement en une fois
 * avec un seul reçu, le journal de la journée et les tarifs des actes de service.
 */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [AutrePosteComponent, EnteteDocumentComponent, PiedDocumentComponent, CalendrierComponent, CommonModule, FormsModule, MatIconModule, RouterLink, GuideComponent, EncaissementComponent, ClotureCaisseComponent, ModaleComponent, ChoixPayeurComponent],
  template: `
<main class="ui-page caisse-centrale">
  <header class="ui-heading">
    <div>
      <h1>Caisse</h1>
      <p>Tous les paiements se font ici : consultation, analyses, médicaments, hospitalisation, kinésithérapie, maternité.</p>
    </div>
    <div class="table-actions">
      <a class="ui-button" routerLink="/caisse/visites"><mat-icon aria-hidden="true">receipt_long</mat-icon> Factures des visites</a>
      <a class="ui-button" routerLink="/caisse/clotures"><mat-icon aria-hidden="true">fact_check</mat-icon> Clôtures</a>
    </div>
    <app-guide cle="caisse-centrale" />
  </header>

  <app-autre-poste />
  <section class="indicateurs" aria-label="Situation de la caisse" [attr.aria-busy]="!file()">
    <div class="carte attente"><span>À encaisser</span><strong>{{ situation(file()?.totalDu) }}</strong>
      <small>{{ file() ? file()!.nombre + ' patient(s) en attente' : attente() }}</small></div>
    <div class="carte jour"><span>Encaissé aujourd’hui</span><strong>{{ situation(file()?.aujourdhui?.total) }}</strong>
      <small>{{ file() ? file()!.aujourdhui.recus + ' reçu(s)' : attente() }}</small></div>
    @for (m of modes; track m.cle) {
      <div class="carte mode"><span><mat-icon aria-hidden="true">{{ m.icone }}</mat-icon>{{ m.libelle }}</span>
        <strong>{{ situation(file()?.aujourdhui?.parMode?.[m.cle]) }}</strong></div>
    }
  </section>

  @if (auth.hasPermission('CAISSE.CREATE') && courante(); as c) {
    <section class="session-caisse" [class.fermee]="!c.session" aria-label="Ma caisse">
      @if (c.session; as s) {
        <span class="voyant" aria-hidden="true"></span>
        <div class="infos-session">
          <strong>Ma caisse est ouverte</strong>
          <span>depuis {{ s.ouverteLe | date:'HH:mm' }}@if (!estDuJour(s.ouverteLe)) { le {{ s.ouverteLe | date:'dd/MM' }} } · fond {{ fcfa(s.fondInitial) }} · {{ s.encaisse.recus }} reçu(s)</span>
        </div>
        @if (!estDuJour(s.ouverteLe)) { <span class="ui-tag warning">Ouverte depuis un autre jour : clôturez-la</span> }
        <span class="espace-session"></span>
        <button class="ui-button primary" type="button" (click)="ouvrirCloture()"><mat-icon aria-hidden="true">lock_clock</mat-icon> Clôturer ma caisse</button>
      } @else {
        <span class="voyant eteint" aria-hidden="true"></span>
        <div class="infos-session"><strong>Ma caisse est fermée</strong>
          <span>Elle s’ouvre au premier encaissement avec le fond laissé à la dernière clôture ({{ fcfa(c.fondPropose) }}).</span></div>
        <span class="espace-session"></span>
        <button class="ui-button" type="button" (click)="fondOuverture = c.fondPropose; ouvertureVisible.set(true)"><mat-icon aria-hidden="true">lock_open</mat-icon> Ouvrir avec un fond</button>
      }
    </section>
  }

  <app-cloture-caisse [session]="clotureOuverte() ? courante()?.session ?? null : null" [coupures]="courante()?.coupures ?? {}"
                      (fermee)="clotureOuverte.set(false); chargerSession()" />
  <app-modale [ouverte]="ouvertureVisible()" titre="Ouvrir ma caisse" sousTitre="Comptez la monnaie présente dans le tiroir avant le premier patient."
              icone="lock_open" largeur="28rem" (fermee)="ouvertureVisible.set(false)">
    <label class="ui-field">Fond de caisse (FCFA)
      <input type="number" min="0" step="1" inputmode="numeric" [(ngModel)]="fondOuverture"></label>
    <ng-container actions>
      <button class="ui-button" type="button" (click)="ouvertureVisible.set(false)">Annuler</button>
      <button class="ui-button primary" type="button" (click)="ouvrirSession()"><mat-icon aria-hidden="true">lock_open</mat-icon> Ouvrir la caisse</button>
    </ng-container>
  </app-modale>

  <nav class="ui-onglets" role="tablist" aria-label="Rubriques de la caisse">
    <button type="button" role="tab" [class.actif]="onglet() === 'file'" [attr.aria-selected]="onglet() === 'file'" (click)="changer('file')">
      <mat-icon aria-hidden="true">groups</mat-icon> Patients à encaisser @if (file()?.nombre) { <em>{{ file()?.nombre }}</em> }</button>
    <button type="button" role="tab" [class.actif]="onglet() === 'recus'" [attr.aria-selected]="onglet() === 'recus'" (click)="changer('recus')">
      <mat-icon aria-hidden="true">receipt</mat-icon> Reçus et journal du jour</button>
    <button type="button" role="tab" [class.actif]="onglet() === 'patients'" [attr.aria-selected]="onglet() === 'patients'" (click)="changer('patients')">
      <mat-icon aria-hidden="true">receipt_long</mat-icon> Reçus d’un patient</button>
    @if (auth.isUserAdmin()) {
      <button type="button" role="tab" [class.actif]="onglet() === 'tarifs'" [attr.aria-selected]="onglet() === 'tarifs'" (click)="changer('tarifs')">
        <mat-icon aria-hidden="true">sell</mat-icon> Tarifs des actes</button>
    }
  </nav>

  @if (erreur()) { <p class="notice erreur" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }
  @if (message()) { <p class="notice succes" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>{{ message() }}</p> }

  @switch (onglet()) {
    @case ('file') {
      <section class="ui-panel file" aria-labelledby="titre-file">
        <div class="entete-file">
          <h2 id="titre-file">Patients à encaisser</h2>
          <div class="outils">
            <label class="tri">Trier
              <select [(ngModel)]="ordre" (ngModelChange)="chargerFile()" aria-label="Ordre de la file">
                <option value="recent">Plus récents d’abord</option>
                <option value="ancien">Plus anciens d’abord</option>
                <option value="montant">Montant le plus élevé</option>
              </select></label>
            <button class="ui-button" type="button" (click)="chargerFile()" [disabled]="chargement()" aria-label="Actualiser la file">
              <mat-icon aria-hidden="true">refresh</mat-icon></button>
          </div>
        </div>
        <label class="recherche">
          <mat-icon aria-hidden="true">search</mat-icon>
          <input #champRecherche type="search" [(ngModel)]="recherche" (ngModelChange)="filtrer()" (keydown.enter)="ouvrirPremier()"
                 placeholder="Nom, nº de dossier, téléphone ou nº de ticket · Entrée ouvre le premier" aria-label="Rechercher un patient dans la file">
          <kbd title="Raccourci clavier">/</kbd>
        </label>
        <div class="puces" role="group" aria-label="Filtrer par service">
          <button type="button" class="puce" [class.actif]="!service()" (click)="choisirService('')">Tous <em>{{ file()?.nombre ?? 0 }}</em></button>
          @for (sv of servicesFile(); track sv.nom) {
            <button type="button" class="puce" [class.actif]="service() === sv.nom" (click)="choisirService(sv.nom)">{{ sv.nom }} <em>{{ sv.n }}</em></button>
          }
        </div>
        @if (chargement() && !file()) { <p class="vide">Chargement de la file…</p> }
        @if (file() && !file()!.patients.length) {
          <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon>
            <p>{{ recherche || service() ? 'Aucun patient ne correspond.' : 'Personne n’attend à la caisse : tout est réglé.' }}</p></div>
        }
        <ul class="patients">
          @for (p of file()?.patients ?? []; track p.patient.id) {
            <li>
              <button type="button" class="patient" (click)="ouvrir(p.patient.id)" [attr.aria-label]="'Encaisser ' + p.patient.nom + ', ' + fcfa(p.total)">
                <span class="avatar" aria-hidden="true">{{ initiales(p.patient.nom) }}</span>
                <span class="identite">
                  <strong>{{ p.patient.nom }} @if (recent(p.depuis)) { <span class="nouveau">Nouveau</span> }</strong>
                  <small>{{ p.patient.numeroDossier ?? 'Sans nº de dossier' }}@if (p.patient.telephone) { · {{ p.patient.telephone }} }@if (p.patient.age) { · {{ p.patient.age }} }@if (ticket(p); as n) { · Ticket nº {{ n }} }</small>
                  <span class="services">@for (d of p.dettes; track d.source + d.id) { <mat-icon [title]="d.service" aria-hidden="true">{{ icone(d) }}</mat-icon> }
                    <small>{{ p.services.join(' · ') }}</small></span>
                </span>
                <span class="montant"><strong>{{ fcfa(p.total) }}</strong>@if (p.depuis) { <small>{{ depuis(p.depuis) }}</small> }</span>
                <span class="aller" aria-hidden="true">Encaisser <mat-icon>chevron_right</mat-icon></span>
              </button>
            </li>
          }
        </ul>
        @if (file(); as f) { @if (f.trouves > f.patients.length) {
          <p class="suite" role="status">{{ f.patients.length }} patients affichés sur {{ f.trouves }}. Pour en trouver un autre, tapez son nom, son téléphone ou son numéro.</p>
        } }
      </section>
      <app-encaissement [patientId]="patientOuvert()" (fermee)="fermerEncaissement()" (encaisse)="apresEncaissement()" />
    }

    @case ('recus') {
      <section class="ui-panel journal" aria-labelledby="titre-journal">
        <app-entete-document impression service="Caisse" titre="Journal de caisse" [numero]="'Journée du ' + (jour | date:'dd/MM/yyyy')" />
        <div class="entete-file sans-papier">
          <h2 id="titre-journal">Journal de caisse</h2>
          <div class="actions">
            <app-calendrier [jour]="jour" (jourChange)="jour = $event; chargerJournal()" libelle="Journée du journal" [max]="aujourdhui()" />
            <button class="ui-button" type="button" (click)="imprimerJournal()" [disabled]="!journal()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
          </div>
        </div>
        @if (journal(); as j) {
          <div class="totaux">
            <div class="carte jour"><span>Total encaissé</span><strong>{{ fcfa(j.totaux.total) }}</strong><small>{{ j.totaux.recus }} reçu(s)@if (j.totaux.annules) { · {{ j.totaux.annules }} annulé(s) }</small></div>
            <div class="bloc"><h3>Par mode</h3>@for (m of modes; track m.cle) { <p><span>{{ m.libelle }}</span><strong>{{ fcfa(j.totaux.parMode[m.cle] ?? 0) }}</strong></p> }</div>
            @if (j.totaux.parMoyen && entrees(j.totaux.parMoyen).length) {
              <div class="bloc"><h3>Par moyen de paiement</h3>@for (e of entrees(j.totaux.parMoyen); track e[0]) { <p><span>{{ e[0] }}</span><strong>{{ fcfa(e[1]) }}</strong></p> }</div>
            }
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
                  <td>{{ r.modeLibelle || libelleMode(r.mode) }}</td>
                  <td class="nombre">{{ fcfa(r.total) }}</td>
                  <td class="actions-ligne"><a class="ui-button" [routerLink]="['/caisse/recus', r.id]">Voir</a>
                    <a class="ui-button ui-icone" [routerLink]="['/caisse/patients', r.patient.id, 'recus']" title="Tous ses reçus" [attr.aria-label]="'Tous les reçus de ' + r.patient.nom">
                      <mat-icon aria-hidden="true">receipt_long</mat-icon></a></td>
                </tr>
              }</tbody>
            </table></div>
          }
          <app-pied-document impression [signataires]="[{role: 'Le caissier'}, {role: 'La direction', cachet: true}]" />
        }
      </section>
    }

    @case ('patients') { <app-choix-payeur /> }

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
    .outils { display: flex; gap: .5rem; align-items: center; }
    .tri { display: inline-flex; gap: .4rem; align-items: center; font-size: .85rem; color: var(--muted); }
    .tri select { min-height: 38px; border-radius: 8px; border: 1px solid var(--line); padding: 0 .5rem; font: inherit; color: var(--ink); }
    .recherche kbd { position: absolute; right: .7rem; top: 50%; transform: translateY(-50%); padding: .05rem .4rem; border: 1px solid var(--line);
      border-radius: 6px; font-size: .75rem; color: var(--muted); background: #fff; }
    .recherche input { min-height: 46px; font-size: 1rem; }
    .puces { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: .8rem; }
    .puce { display: inline-flex; gap: .35rem; align-items: center; padding: .35rem .75rem; border-radius: 999px; border: 1px solid var(--line);
      background: #fff; font: inherit; font-weight: 600; font-size: .85rem; cursor: pointer; }
    .puce em { font-style: normal; padding: 0 .4rem; border-radius: 999px; background: #eef3f1; font-size: .75rem; }
    .puce.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .nouveau { margin-left: .3rem; padding: 0 .4rem; border-radius: 999px; background: #dff3ec; color: #0f5e4f; font-size: .7rem; font-weight: 700;
      text-transform: uppercase; letter-spacing: .04em; vertical-align: middle; }
    .aller { display: inline-flex; align-items: center; gap: .1rem; padding: .45rem .5rem .45rem .8rem; border-radius: 10px; background: var(--accent);
      color: #fff; font-weight: 700; font-size: .88rem; }
    .aller mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .entete-file { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; margin-bottom: .7rem; }
    .entete-file h2, .tarifs h2 { margin: 0; font: 700 1.1rem/1.3 var(--title-font); }
    .entete-file .actions { display: flex; align-items: end; gap: .5rem; }
    .recherche { position: relative; display: block; margin-bottom: .6rem; }
    .recherche mat-icon { position: absolute; left: .7rem; top: 50%; transform: translateY(-50%); color: var(--muted); }
    .recherche input { width: 100%; padding-left: 2.5rem; }
    .patients { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 34rem), 1fr)); }
    .patient { display: grid; grid-template-columns: auto 1fr auto auto; gap: .75rem; align-items: center; width: 100%; padding: .6rem .7rem;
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
    .suite { margin: .8rem 0 0; color: var(--muted); text-align: center; }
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
    @media (max-width: 620px) { .patient { grid-template-columns: auto 1fr auto; } .aller { display: none; } }
    @media (max-width: 560px) { .dette { grid-template-columns: auto auto 1fr; } .somme { grid-column: 1 / -1; } .especes { grid-template-columns: 1fr; } }
    .session-caisse { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem; padding: .75rem 1rem; margin-bottom: 1rem; border-radius: 14px;
      border: 1px solid #b6e3c8; background: linear-gradient(90deg, #ecfaf2, #fff); }
    .session-caisse.fermee { border-color: var(--line); background: var(--surface-muted); }
    .voyant { width: .75rem; height: .75rem; border-radius: 50%; background: #16a34a; box-shadow: 0 0 0 4px #16a34a2e; }
    .voyant.eteint { background: #94a3a1; box-shadow: none; }
    .infos-session { display: grid; }
    .infos-session span { color: var(--muted); font-size: .88rem; }
    .espace-session { flex: 1; }
    @media print {
      main > :not(.journal, .tarifs), .sans-papier, .journal th:last-child, .actions-ligne { display: none !important; }
      .journal { border: 0; padding: 0; }
      .carte.jour { background: none; border: 1.5px solid #0f3d36; color: #0f3d36; }
      .carte.jour span, .carte.jour small { color: #4d625e; }
      .journal th, .journal td { padding: .3rem .4rem; font-size: 8.8pt; }
      .journal td:first-child, .nombre { white-space: nowrap !important; }
    }
  `],
})
export class FileCaisseComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);

  readonly modes = MODES_REGLEMENT;
  readonly onglet = signal<Onglet>('file');
  readonly file = signal<FileCaisse | null>(null);
  readonly journal = signal<Journal | null>(null);
  readonly tarifs = signal<TarifActe[]>([]);
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly message = signal('');

  recherche = '';
  jour = this.aujourdhui();

  /** Patient dont l'encaissement est ouvert dans la fenêtre. */
  readonly patientOuvert = signal<number | null>(null);
  readonly service = signal('');
  ordre: OrdreFile = 'recent';
  private readonly champRecherche = viewChild<ElementRef<HTMLInputElement>>('champRecherche');

  readonly servicesFile = computed(() => Object.entries(this.file()?.services ?? {}).map(([nom, n]) => ({nom, n})).sort((a, b) => b.n - a.n));

  /** Chaque frappe attend un peu, puis seule la dernière demande compte : le serveur cherche dans toute la file, même longue. */
  private readonly frappes = new Subject<void>();
  private readonly demandes = new Subject<boolean>();
  /** Demande à laquelle répond la liste affichée : « Entrée » ne doit jamais ouvrir le patient d'une recherche précédente. */
  private affichee = '';
  private ouvrirAuResultat = false;

  /** « / » place le curseur dans la recherche, où qu'on soit sur la page. */
  @HostListener('document:keydown', ['$event'])
  raccourci(e: KeyboardEvent): void {
    const cible = e.target as HTMLElement | null;
    if (e.key !== '/' || this.patientOuvert() != null || cible?.closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    this.champRecherche()?.nativeElement.focus();
  }

  choisirService(nom: string): void { this.service.set(nom); this.chargerFile(); }

  ouvrir(patientId: number): void { this.patientOuvert.set(patientId); }

  ouvrirPremier(): void {
    if (this.affichee !== this.demandee()) { this.ouvrirAuResultat = true; this.chargerFile(); return; }
    const premier = this.file()?.patients[0];
    if (premier) this.ouvrir(premier.patient.id);
  }

  private demandee(): string { return [this.recherche.trim(), this.ordre, this.service()].join('|'); }

  fermerEncaissement(): void {
    this.patientOuvert.set(null);
    if (this.route.snapshot.queryParamMap.get('patient'))
      void this.router.navigate([], {queryParams: {patient: null}, queryParamsHandling: 'merge', replaceUrl: true});
  }

  /** Après un encaissement : la file se met à jour et la recherche se vide pour le patient suivant. */
  apresEncaissement(): void { this.recherche = ''; this.chargerFile(); this.chargerSession(); }

  // ------------------------------------------------------------ Session de caisse (ouverture, clôture)
  readonly courante = signal<SessionCourante | null>(null);
  readonly clotureOuverte = signal(false);
  readonly ouvertureVisible = signal(false);
  fondOuverture: number | null = 0;

  chargerSession(rafraichirJournal = true): void {
    if (!this.auth.hasPermission('CAISSE.CREATE')) return;
    this.caisse.sessionCourante().subscribe({next: c => this.courante.set(c), error: () => this.courante.set(null)});
    if (rafraichirJournal && this.onglet() === 'recus') this.chargerJournal();
  }

  ouvrirSession(): void {
    this.caisse.ouvrirSession(Math.max(0, Math.floor(Number(this.fondOuverture) || 0))).subscribe({
      next: () => { this.ouvertureVisible.set(false); this.message.set('Caisse ouverte.'); this.chargerSession(); },
      error: e => { this.ouvertureVisible.set(false); this.erreur.set(e.error?.detail ?? 'Ouverture impossible.'); },
    });
  }

  ouvrirCloture(): void {
    // Chiffres à jour au moment de compter le tiroir.
    this.caisse.sessionCourante().subscribe({next: c => { this.courante.set(c); if (c.session) this.clotureOuverte.set(true); }});
  }

  estDuJour(iso: string): boolean { return new Date(iso).toDateString() === new Date().toDateString(); }

  /** Arrivé il y a moins de 10 minutes. */
  recent(date: string | null): boolean { return !!date && Date.now() - new Date(date).getTime() < 10 * 60_000; }

  ngOnInit(): void {
    this.chargerSession(false);
    this.demandes.pipe(switchMap(silencieux => {
      if (!silencieux) this.chargement.set(true);
      const demandee = this.demandee();
      return this.caisse.file(this.recherche.trim(), this.ordre, this.service()).pipe(
        tap(f => { this.file.set(f); this.affichee = demandee; if (this.ouvrirAuResultat) { this.ouvrirAuResultat = false; this.ouvrirPremier(); } }),
        catchError(e => {
          this.ouvrirAuResultat = false;
          this.erreur.set(e.status === 403 ? 'Votre compte n’a pas accès à la caisse.' : 'Impossible de charger la file de la caisse.');
          return EMPTY;
        }),
        finalize(() => this.chargement.set(false)));
    }), takeUntilDestroyed(this.destroy)).subscribe();
    this.frappes.pipe(debounceTime(300), takeUntilDestroyed(this.destroy)).subscribe(() => this.chargerFile());
    // La file se met à jour seule toutes les 30 secondes (nouveaux patients venus de l'accueil ou des services).
    const minuterie = setInterval(() => { if (this.onglet() === 'file' && this.patientOuvert() == null && !this.chargement()) this.chargerFile(true); }, 30_000);
    this.destroy.onDestroy(() => clearInterval(minuterie));
    this.route.queryParamMap.subscribe(params => {
      const onglet = params.get('onglet');
      this.onglet.set(onglet === 'recus' || onglet === 'patients' || onglet === 'tarifs' ? onglet : 'file');
      if (this.onglet() === 'recus') this.chargerJournal();
      if (this.onglet() === 'tarifs') this.chargerTarifs();
      const patient = Number(params.get('patient'));
      if (Number.isSafeInteger(patient) && patient > 0) this.ouvrir(patient);
    });
    this.chargerFile();
  }

  changer(onglet: Onglet): void {
    void this.router.navigate([], {queryParams: {onglet: onglet === 'file' ? null : onglet}, queryParamsHandling: 'merge'});
  }

  chargerFile(silencieux = false): void { this.demandes.next(silencieux); }

  /** Tant que la caisse n'est pas chargée, aucun chiffre : « 0 FCFA » ferait croire qu'il n'y a rien à encaisser. */
  situation(montant: number | undefined): string { return this.file() ? this.fcfa(montant ?? 0) : '—'; }
  attente(): string { return this.chargement() ? 'Chargement…' : 'Non disponible'; }

  filtrer(): void { this.ouvrirAuResultat = false; this.frappes.next(); }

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
      error: e => this.erreur.set(messageErreur(e, 'Les tarifs n’ont pas été enregistrés.')),
    });
  }

  icone(du: Du): string { return ICONES_SOURCE[du.source]; }
  /** Numéro écrit sur le ticket que le patient tend au caissier. */
  ticket(p: PatientDu): string { return p.dettes.filter(d => d.source === 'VISITE' && d.numero).map(d => d.numero).join(', '); }
  libelleMode(mode: string): string { return this.modes.find(m => m.cle === mode)?.libelle ?? mode; }
  servicesDu(r: RecuCaisse): string { return [...new Set(r.lignes.map(l => l.service))].join(', '); }
  entrees(objet: Record<string, number>): [string, number][] { return Object.entries(objet ?? {}).filter(([, v]) => v > 0); }
  initiales(nom: string): string { return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]?.toUpperCase()).join(''); }
  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }

  depuis(date: string): string {
    const d = new Date(date);
    const minutes = Math.round((Date.now() - d.getTime()) / 60000);
    if (minutes < 60) return `il y a ${Math.max(1, minutes)} min`;
    if (minutes < 24 * 60) return `depuis ${d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}`;
    return `depuis le ${d.toLocaleDateString('fr-FR')}`;
  }

  protected aujourdhui(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
