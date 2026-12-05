import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../service/auth.service';
import {
  aujourdhui, FicheProgramme, libellesSpecialites, libellesStatutsProgramme, libellesStatutsSeance, ListeProgrammes, messageErreur,
  ReeducationService, ResumeProgramme, SeanceDuJour, StatutProgramme, TableauReeducation, Therapeute,
} from '../service/reeducation.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { ficheProgrammeNettoyee, ficheProgrammeValide, ficheProgrammeVide, FormulaireProgrammeComponent } from './formulaire-programme.component';

type Onglet = 'planning' | 'programmes' | 'suivi';

/** Centre de rééducation : planning du jour, programmes des patients, points à surveiller et chiffres du centre. */
@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, ChoixPatientComponent, FormulaireProgrammeComponent],
  templateUrl: './reeducation.component.html',
  styleUrl: './reeducation.component.css',
})
export class ReeducationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(ReeducationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  readonly specialites = libellesSpecialites;
  readonly statutsProgramme = libellesStatutsProgramme;
  readonly statutsSeance = libellesStatutsSeance;
  readonly listeStatuts = Object.entries(libellesStatutsProgramme) as [StatutProgramme, string][];

  tableau?: TableauReeducation;
  erreur = '';
  onglet: Onglet = 'planning';
  therapeutes: Therapeute[] = [];

  jour = aujourdhui();
  therapeute: number | null = null;
  planning: SeanceDuJour[] = [];
  chargementPlanning = false;
  action?: number;

  liste?: ListeProgrammes;
  statut: StatutProgramme | null = 'EN_COURS';
  recherche = '';
  page = 0;
  private readonly frappe = new Subject<void>();

  ouverture = false;
  occupe = false;
  erreurModale = '';
  patient: PatientChoisi | null = null;
  fiche: FicheProgramme = ficheProgrammeVide();

  constructor() {
    this.frappe.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => { this.page = 0; this.chargerProgrammes(); });
  }

  get peutCreer(): boolean { return this.auth.hasPermission('REEDUCATION.CREATE'); }
  get ficheValide(): boolean { return !!this.patient && ficheProgrammeValide(this.fiche); }
  get estAujourdhui(): boolean { return this.jour === aujourdhui(); }
  get aFaire(): number { return this.planning.filter(s => s.statut === 'PLANIFIEE').length; }

  ngOnInit(): void {
    const onglet = this.route.snapshot.queryParamMap.get('onglet');
    if (onglet === 'programmes' || onglet === 'suivi') this.onglet = onglet;
    this.charger();
    this.service.therapeutes().subscribe({next: t => this.therapeutes = t, error: () => undefined});
  }

  charger(): void {
    this.service.tableau().subscribe({
      next: t => { this.tableau = t; this.erreur = ''; if (this.estAujourdhui && !this.therapeute) this.planning = t.aujourdhui; },
      error: e => this.erreur = e.status === 403 ? 'Votre compte ne permet pas de consulter la rééducation.' : 'Impossible de charger le centre de rééducation.',
    });
    if (!this.estAujourdhui || this.therapeute) this.chargerPlanning();
    if (this.onglet === 'programmes') this.chargerProgrammes();
  }

  changerOnglet(o: Onglet): void {
    this.onglet = o;
    this.router.navigate([], {queryParams: {onglet: o === 'planning' ? null : o}, replaceUrl: true});
    if (o === 'programmes' && !this.liste) this.chargerProgrammes();
  }

  // ------------------------------------------------------------ Planning

  decaler(n: number): void {
    const d = new Date(`${this.jour}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    this.jour = d.toISOString().slice(0, 10);
    this.chargerPlanning();
  }

  revenirAujourdhui(): void { this.jour = aujourdhui(); this.chargerPlanning(); }

  chargerPlanning(): void {
    if (!this.jour) return;
    this.chargementPlanning = true;
    this.service.planning(this.jour, this.therapeute).subscribe({
      next: p => { this.planning = p; this.chargementPlanning = false; },
      error: () => { this.planning = []; this.chargementPlanning = false; },
    });
  }

  passee(s: SeanceDuJour): boolean { return s.statut === 'PLANIFIEE' && Date.parse(`${s.debut}Z`) + s.dureeMinutes * 60_000 < Date.now(); }

  enCoursMaintenant(s: SeanceDuJour): boolean {
    const debut = Date.parse(`${s.debut}Z`);
    return s.statut === 'PLANIFIEE' && debut <= Date.now() && Date.now() < debut + s.dureeMinutes * 60_000;
  }

  realiser(s: SeanceDuJour): void { this.router.navigate(['/reeducation/programmes', s.programmeId], {queryParams: {seance: s.id}}); }

  absent(s: SeanceDuJour): void {
    if (this.action) return;
    this.confirmations.confirmer({titre: `${s.patient.nom} est absent ?`, bouton: 'Noter l’absence', icone: 'event_busy',
      texte: `La séance de ${s.debut.slice(11, 16)} sera notée « patient absent ». Elle n’est pas facturée et ne compte pas dans les séances faites.`})
      .subscribe(ok => {
        if (!ok) return;
        this.action = s.id;
        this.service.absence(s.id, null).subscribe({
          next: () => { this.action = undefined; this.charger(); this.chargerPlanning(); },
          error: e => { this.action = undefined; this.erreur = messageErreur(e, 'L’absence n’a pas pu être notée.'); },
        });
      });
  }

  // ------------------------------------------------------------ Programmes

  chercher(): void { this.frappe.next(); }

  chargerProgrammes(): void {
    this.service.programmes(this.statut, this.recherche, this.page).subscribe({
      next: l => this.liste = l,
      error: e => this.erreur = messageErreur(e, 'Impossible de charger les programmes.'),
    });
  }

  allerPage(p: number): void { this.page = p; this.chargerProgrammes(); }

  progression(r: ResumeProgramme): number {
    return r.compteurs.prevues ? Math.min(100, r.compteurs.realisees / r.compteurs.prevues * 100) : 0;
  }

  pire(r: ResumeProgramme): string | null {
    return r.alertes.some(a => a.niveau === 'DANGER') ? 'DANGER' : r.alertes.some(a => a.niveau === 'ATTENTION') ? 'ATTENTION' : null;
  }

  // ------------------------------------------------------------ Ouverture

  ouvrir(): void {
    this.patient = null;
    this.fiche = ficheProgrammeVide();
    // Un seul kinésithérapeute dans le centre : il est proposé comme référent.
    const kines = this.therapeutes.filter(t => t.role === 'KINESITHERAPEUTE');
    if (kines.length === 1) this.fiche.therapeuteId = kines[0].id;
    this.erreurModale = '';
    this.ouverture = true;
  }

  fermer(): void { if (!this.occupe) this.ouverture = false; }

  enregistrer(): void {
    if (!this.ficheValide || this.occupe) return;
    this.occupe = true;
    this.erreurModale = '';
    this.service.ouvrir({...ficheProgrammeNettoyee(this.fiche), patientId: this.patient!.id}).subscribe({
      next: d => { this.occupe = false; this.ouverture = false; this.router.navigate(['/reeducation/programmes', d.id], {queryParams: {nouveau: 1}}); },
      error: e => { this.occupe = false; this.erreurModale = messageErreur(e, 'L’ouverture du programme a échoué.'); },
    });
  }

  fcfa(n: number): string { return `${n.toLocaleString('fr-FR')} FCFA`; }
}
