import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { DemandeAnalyse, duree, LaboratoireService, TableauDelais } from '../service/laboratoire.service';
import { Appareil, etatsControle, QualiteLaboService, statutsAppareil } from '../service/qualite-labo.service';

/**
 * Tableau de bord du laborantin : sa paillasse dans l'ordre du travail (prélever → réceptionner → saisir → valider →
 * imprimer), ses urgences et retards, les valeurs critiques à signaler et l'état des appareils et contrôles du jour.
 */
@Component({
  selector: 'app-tableau-labo',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule, RouterLink],
  template: `
<section class="paillasse" aria-labelledby="titre-paillasse">
  <div class="tete">
    <div>
      <h2 id="titre-paillasse"><mat-icon aria-hidden="true">biotech</mat-icon> Ma paillasse</h2>
      <p>{{ resume() }}</p>
    </div>
    <form class="scan" (ngSubmit)="scanner()">
      <mat-icon aria-hidden="true">qr_code_scanner</mat-icon>
      <input name="tube" [(ngModel)]="tube" placeholder="Scanner un tube" aria-label="Code-barres du tube" autocomplete="off" spellcheck="false">
      <button class="ui-button primary" type="submit" [disabled]="!tube.trim()">Ouvrir</button>
    </form>
  </div>
  @if (messageScan()) { <p class="alerte" role="alert">{{ messageScan() }}</p> }

  <ol class="chaine" aria-label="Travail du laboratoire, dans l’ordre">
    @for (e of chaine(); track e.cle; let i = $index) {
      <li>
        <a [routerLink]="e.lien" [queryParams]="e.params" [class.vide]="!e.n" [class.charge]="e.n > 0">
          <span class="num">{{ i + 1 }}</span>
          <span class="libelle">{{ e.libelle }}</span>
          <strong>{{ e.n }}</strong>
          <small>{{ e.aide }}</small>
        </a>
      </li>
    }
  </ol>

  <div class="kpis">
    <a class="kpi" [class.rouge]="(t()?.urgentes ?? 0) > 0" routerLink="/laboratoire" [queryParams]="{urgentes: 1}">
      <mat-icon aria-hidden="true">bolt</mat-icon><strong>{{ t()?.urgentes ?? '—' }}</strong><span>urgence(s) en cours</span></a>
    <div class="kpi" [class.rouge]="(t()?.enRetard ?? 0) > 0">
      <mat-icon aria-hidden="true">alarm</mat-icon><strong>{{ t()?.enRetard ?? '—' }}</strong><span>en retard</span></div>
    <a class="kpi" [class.orange]="critiques() > 0" routerLink="/laboratoire/suivis-critiques">
      <mat-icon aria-hidden="true">priority_high</mat-icon><strong>{{ critiques() }}</strong><span>valeur(s) critique(s) à signaler</span></a>
    <div class="kpi">
      <mat-icon aria-hidden="true">verified</mat-icon>
      <strong>{{ t()?.pourcentageDansDelais == null ? '—' : t()!.pourcentageDansDelais + ' %' }}</strong><span>rendus dans les délais (30 j)</span></div>
    <div class="kpi">
      <mat-icon aria-hidden="true">timer</mat-icon><strong>{{ duree(t()?.medianeMinutes ?? null) }}</strong><span>délai médian de rendu</span></div>
  </div>

  <div class="colonnes">
    <section class="bloc" aria-labelledby="titre-urgences">
      <h3 id="titre-urgences"><mat-icon aria-hidden="true">bolt</mat-icon> Urgences à traiter d’abord</h3>
      @if (urgences() === null) { <p class="muet">Chargement…</p> }
      @else if (!urgences()!.length) { <p class="muet ok"><mat-icon aria-hidden="true">task_alt</mat-icon> Aucune urgence en cours.</p> }
      @else {
        <ul class="liste">
          @for (d of urgences(); track d.id) {
            <li><a [routerLink]="'/laboratoire'" [queryParams]="{demande: d.id}">
              <span class="qui" [title]="d.patient + ' · ' + d.examen"><strong>{{ d.patient }}</strong><small>{{ d.examen }}@if (d.prescripteur) { · {{ d.prescripteur }} }</small></span>
              <span class="etat" [attr.data-etape]="etapeCourte(d)">{{ etapeCourte(d) }}</span>
              @if (d.enRetard) { <span class="tag rouge">En retard</span> }
              @else if (d.echeance) { <small class="heure">avant {{ d.echeance | date:'HH:mm' }}</small> }
            </a></li>
          }
        </ul>
      }
    </section>

    <section class="bloc" aria-labelledby="titre-retards">
      <h3 id="titre-retards"><mat-icon aria-hidden="true">alarm</mat-icon> En retard sur le délai de rendu</h3>
      @if (!t()) { <p class="muet">Chargement…</p> }
      @else if (!t()!.retards.length) { <p class="muet ok"><mat-icon aria-hidden="true">task_alt</mat-icon> Tout est dans les délais.</p> }
      @else {
        <ul class="liste">
          @for (d of t()!.retards; track d.id) {
            <li><a [routerLink]="'/laboratoire'" [queryParams]="{demande: d.id}">
              <span class="qui" [title]="d.patient + ' · ' + d.examen"><strong>{{ d.patient }}</strong><small>{{ d.examen }}</small></span>
              <span class="etat" [attr.data-etape]="etapeCourte(d)">{{ etapeCourte(d) }}</span>
              <small class="heure rouge-texte">attendu {{ d.echeance | date:'dd/MM HH:mm' }}</small>
            </a></li>
          }
        </ul>
      }
    </section>

    <section class="bloc" aria-labelledby="titre-appareils">
      <h3 id="titre-appareils"><mat-icon aria-hidden="true">precision_manufacturing</mat-icon> Appareils et contrôles du jour</h3>
      @if (appareils() === null) { <p class="muet">Chargement…</p> }
      @else if (!appareils()!.length) { <p class="muet">Aucun appareil enregistré. <a routerLink="/laboratoire/qualite">Les ajouter</a></p> }
      @else {
        <ul class="liste">
          @for (a of appareils(); track a.id) {
            <li><a routerLink="/laboratoire/qualite">
              <span class="qui"><strong>{{ a.nom }}</strong><small>{{ statutsAppareil[a.statut] }}@if (a.maintenanceEnRetard) { · maintenance en retard }@if (a.etalonnageEnRetard) { · étalonnage en retard }</small></span>
              <span class="tag" [class.rouge]="a.etatControle === 'REJETE' || a.statut !== 'EN_SERVICE'"
                    [class.orange]="a.etatControle === 'A_FAIRE' || a.etatControle === 'A_REFAIRE' || a.etatControle === 'ALERTE'"
                    [class.vert]="a.etatControle === 'CONFORME' && a.statut === 'EN_SERVICE'">{{ etatsControle[a.etatControle] }}</span>
            </a></li>
          }
        </ul>
      }
    </section>
  </div>
</section>`,
  styles: [`
    .paillasse { display: grid; gap: 1rem; margin-bottom: 1.2rem; }
    .tete { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; padding: 1rem 1.2rem; border-radius: 16px;
      background: linear-gradient(120deg, #123f5a, #1d6f8c); color: #fff; }
    .tete h2 { display: flex; align-items: center; gap: .45rem; margin: 0; font: 700 1.35rem/1.2 var(--title-font); color: #fff; }
    .tete p { margin: .25rem 0 0; color: #d6ecf4; }
    .scan { display: flex; align-items: center; gap: .4rem; padding: .3rem .3rem .3rem .7rem; border-radius: 12px; background: #ffffff1f; }
    .scan input { min-width: 14rem; min-height: 40px; border: 0; border-radius: 8px; padding: 0 .6rem; font: inherit; }
    .alerte { margin: 0; padding: .6rem .8rem; border-radius: 10px; color: #842637; background: #fff1f3; border: 1px solid #ebbec7; }
    .chaine { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: .5rem; counter-reset: e; }
    .chaine li { position: relative; }
    .chaine li:not(:last-child)::after { content: '›'; position: absolute; right: -.45rem; top: 50%; transform: translateY(-50%); color: var(--muted);
      font-size: 1.3rem; z-index: 1; }
    .chaine a { display: grid; gap: .1rem; height: 100%; padding: .8rem .9rem; border-radius: 14px; background: #fff; border: 1px solid var(--line);
      color: var(--ink); text-decoration: none; transition: border-color .15s, box-shadow .15s; }
    .chaine a:hover { border-color: #7fb3c6; box-shadow: 0 4px 14px #0f3d5a14; }
    .chaine a.charge { border-color: #9cc7d8; background: #f2f9fc; }
    .chaine .num { display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: #1d6f8c; color: #fff; font-weight: 700; font-size: .8rem; }
    .chaine a.vide .num { background: #c9d7dc; }
    .chaine .libelle { font-weight: 700; }
    .chaine strong { font: 700 1.7rem/1.1 var(--title-font); color: #123f5a; }
    .chaine a.vide strong { color: #9aaab0; }
    .chaine small { color: var(--muted); font-size: .75rem; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: .5rem; }
    .kpi { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: .55rem; align-items: center; padding: .7rem .85rem;
      border-radius: 12px; border: 1px solid var(--line); background: #fff; color: var(--ink); text-decoration: none; }
    .kpi mat-icon { grid-row: span 2; color: #1d6f8c; }
    .kpi strong { font: 700 1.25rem/1.1 var(--title-font); }
    .kpi span { font-size: .78rem; color: var(--muted); }
    .kpi.rouge { background: #fff1f3; border-color: #ebbec7; } .kpi.rouge mat-icon, .kpi.rouge strong { color: #9b1c31; }
    .kpi.orange { background: #fff7e8; border-color: #f1d39a; } .kpi.orange mat-icon, .kpi.orange strong { color: #8a5300; }
    .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr)); gap: .8rem; }
    .bloc { padding: .9rem 1rem; border-radius: 14px; border: 1px solid var(--line); background: #fff; }
    .bloc h3 { display: flex; align-items: center; gap: .4rem; margin: 0 0 .6rem; font-size: .95rem; }
    .bloc h3 mat-icon { color: #1d6f8c; font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .liste { list-style: none; margin: 0; padding: 0; display: grid; gap: .3rem; }
    .liste a { display: flex; align-items: center; gap: .5rem; padding: .5rem .6rem; border-radius: 10px; color: var(--ink); text-decoration: none; }
    .liste a:hover { background: #f2f7f9; }
    .qui { display: grid; flex: 1; min-width: 0; }
    .qui strong, .qui small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .qui small { color: var(--muted); font-size: .76rem; }
    .etat { padding: .1rem .5rem; border-radius: 999px; background: #e8f1f5; color: #123f5a; font-size: .72rem; font-weight: 700; white-space: nowrap; }
    .heure { color: var(--muted); font-size: .75rem; white-space: nowrap; }
    .tag { padding: .1rem .5rem; border-radius: 999px; background: #eef2f3; font-size: .72rem; font-weight: 700; white-space: nowrap; }
    .tag.rouge { background: #fde3e7; color: #9b1c31; } .tag.orange { background: #fff0d6; color: #8a5300; } .tag.vert { background: #dff3ec; color: #0f5e4f; }
    .rouge-texte { color: #9b1c31; }
    .muet { margin: 0; color: var(--muted); }
    .ok { display: flex; align-items: center; gap: .35rem; } .ok mat-icon { color: #15866a; }
    @media (max-width: 900px) { .chaine { grid-template-columns: repeat(2, minmax(0, 1fr)); } .chaine li::after { display: none; } }
  `],
})
export class TableauLaboComponent implements OnInit {
  private readonly labo = inject(LaboratoireService);
  private readonly qualite = inject(QualiteLaboService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly statutsAppareil = statutsAppareil;
  readonly etatsControle = etatsControle;
  readonly duree = duree;
  readonly t = signal<TableauDelais | null>(null);
  readonly urgences = signal<DemandeAnalyse[] | null>(null);
  readonly appareils = signal<Appareil[] | null>(null);
  readonly critiques = signal(0);
  readonly messageScan = signal('');
  tube = '';

  ngOnInit(): void {
    this.labo.delais().pipe(catchError(() => of(null))).subscribe(t => this.t.set(t));
    this.labo.lister(0, undefined, undefined, true).pipe(catchError(() => of({items: [] as DemandeAnalyse[], suite: false})))
      .subscribe(r => this.urgences.set(r.items.slice(0, 8)));
    this.labo.totalSuivisCritiques().pipe(catchError(() => of(0))).subscribe(n => this.critiques.set(n));
    this.qualite.appareils().pipe(catchError(() => of([] as Appareil[]))).subscribe(a => this.appareils.set(a));
  }

  chaine() {
    const t = this.t();
    return [
      {cle: 'prelever', libelle: 'À prélever', n: t?.aPrelever ?? 0, aide: 'prescrites par les médecins', lien: '/laboratoire', params: {etape: 'DEMANDEE'}},
      {cle: 'reception', libelle: 'À réceptionner', n: t?.aReceptionner ?? 0, aide: 'scanner, accepter ou refuser', lien: '/laboratoire', params: {file: 'reception'}},
      {cle: 'saisie', libelle: 'À saisir', n: t?.aSaisir ?? 0, aide: 'résultats des appareils', lien: '/laboratoire', params: {file: 'saisie'}},
      {cle: 'valider', libelle: 'À valider', n: t?.aValider ?? 0, aide: 'relecture biologique', lien: '/laboratoire', params: {etape: 'A_VALIDER'}},
      {cle: 'imprimer', libelle: 'À imprimer', n: t?.aImprimer ?? 0, aide: 'comptes rendus du jour', lien: '/laboratoire/comptes-rendus', params: {}},
    ];
  }

  resume(): string {
    const t = this.t();
    if (!t) return 'Chargement de votre travail…';
    const reste = t.aPrelever + t.aReceptionner + t.aSaisir + t.aValider;
    if (!reste) return 'Rien en attente à la paillasse. Bon travail !';
    return `${reste} analyse(s) à faire avancer` + (t.urgentes ? `, dont ${t.urgentes} urgente(s) à traiter en premier.` : '.');
  }

  etapeCourte(d: DemandeAnalyse): string {
    if (d.etape === 'DEMANDEE') return d.regle === false && d.priorite !== 'URGENT' ? 'À régler' : 'À prélever';
    if (d.etape === 'PRELEVEE') return d.codeEchantillon && !d.recuLe ? 'À réceptionner' : 'À saisir';
    if (d.etape === 'A_VALIDER') return 'À valider';
    return d.etape === 'VALIDEE' ? 'Publié' : 'Annulée';
  }

  scanner(): void {
    const code = this.tube.trim();
    if (!code) return;
    this.messageScan.set('');
    this.labo.tube(code).subscribe({
      next: examens => {
        const fiche = examens.find(e => e.etape !== 'VALIDEE') ?? examens[0];
        void this.router.navigate(['/laboratoire'], {queryParams: {demande: fiche.id}});
      },
      error: e => this.messageScan.set(e.error?.detail || 'Code inconnu : vérifiez l’étiquette.'),
    });
  }
}
