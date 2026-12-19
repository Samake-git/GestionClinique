import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../service/auth.service';
import {
  aujourdhui, FicheProgramme, libellesCotes, libellesSpecialites, libellesStatutsProgramme, libellesStatutsSeance, libellesTechniques,
  ListeProgrammes, messageErreur, Pilotage, Prescription, ReeducationService, ReferencesReeducation, ResumeProgramme, SeanceDuJour,
  StatutProgramme, TableauReeducation, Therapeute,
} from '../service/reeducation.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { ficheProgrammeNettoyee, ficheProgrammeValide, ficheProgrammeVide, FormulaireProgrammeComponent } from './formulaire-programme.component';

type Onglet = 'planning' | 'prescriptions' | 'programmes' | 'suivi' | 'paiements' | 'resultats';
/** Le dernier prix de séance saisi est proposé au programme suivant : le kiné n’a pas à le retaper. */
const TARIF_MEMORISE = 'keneyaso.kine.tarifSeance';
const tarifMemorise = (): number | null => Number(localStorage.getItem(TARIF_MEMORISE)) || null;
const ONGLETS: Onglet[] = ['planning', 'prescriptions', 'programmes', 'suivi', 'paiements', 'resultats'];

/** Centre de rééducation : planning du jour, programmes des patients, points à surveiller et chiffres du centre. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, ChoixPatientComponent, FormulaireProgrammeComponent],
  templateUrl: './reeducation.component.html',
  styleUrl: './reeducation.component.css',
})
export class ReeducationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(ReeducationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly specialites = libellesSpecialites;
  readonly statutsProgramme = libellesStatutsProgramme;
  readonly statutsSeance = libellesStatutsSeance;
  readonly listeStatuts = Object.entries(libellesStatutsProgramme) as [StatutProgramme, string][];
  readonly techniquesLibelles = libellesTechniques;
  readonly cotesLibelles = libellesCotes;

  file?: {enAttente: Prescription[]; traitees: Prescription[]};
  pilotage?: Pilotage;
  references?: ReferencesReeducation;
  periode: 30 | 90 | 365 = 90;
  accueil?: Prescription;
  aRegler?: ResumeProgramme[];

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

  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }
  get totalARegler(): number { return (this.aRegler ?? []).reduce((s, r) => s + r.reste, 0); }

  ngOnInit(): void {
    const onglet = this.route.snapshot.queryParamMap.get('onglet') as Onglet | null;
    if (onglet && ONGLETS.includes(onglet)) this.onglet = onglet;
    this.service.references().subscribe({next: r => this.references = r, error: () => undefined});
    this.charger();
    // Les liens du sous-menu changent seulement l’adresse : l’onglet suit, et « nouveau » ouvre la fiche.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(p => {
      const o = p.get('onglet') as Onglet | null;
      const voulu: Onglet = o && ONGLETS.includes(o) ? o : 'planning';
      if (voulu !== this.onglet) this.changerOnglet(voulu);
      if (p.get('action') === 'nouveau') {
        if (this.peutCreer) this.ouvrir();
        this.router.navigate([], {queryParams: {action: null}, queryParamsHandling: 'merge', replaceUrl: true});
      }
    });
    this.service.therapeutes().subscribe({next: t => this.therapeutes = t, error: () => undefined});
  }

  charger(): void {
    this.service.tableau().subscribe({
      next: t => { this.tableau = t; this.erreur = ''; if (this.estAujourdhui && !this.therapeute) this.planning = t.aujourdhui; },
      error: e => this.erreur = e.status === 403 ? 'Votre compte ne permet pas de consulter la rééducation.' : 'Impossible de charger le centre de rééducation.',
    });
    if (!this.estAujourdhui || this.therapeute) this.chargerPlanning();
    if (this.onglet === 'programmes') this.chargerProgrammes();
    this.chargerFile();
    if (this.onglet === 'resultats') this.chargerPilotage();
    if (this.onglet === 'paiements') this.chargerARegler();
  }

  chargerARegler(): void {
    this.service.aRegler().subscribe({next: l => this.aRegler = l, error: e => this.erreur = messageErreur(e, 'Impossible de charger les paiements.')});
  }

  // ------------------------------------------------------------ Prescriptions des médecins

  chargerFile(): void {
    this.service.prescriptions().subscribe({next: f => this.file = f, error: () => undefined});
  }

  attente(p: Prescription): string {
    const h = p.heuresAttente;
    return h < 1 ? 'il y a moins d’une heure' : h < 24 ? `depuis ${h} h` : `depuis ${Math.floor(h / 24)} jour(s)`;
  }

  /** Accueil d'une prescription : le formulaire du programme est prérempli, le centre ajoute tarif, référent et date de début. */
  accueillir(p: Prescription): void {
    this.accueil = p;
    this.patient = {id: p.patient.id, nom: p.patient.nom} as PatientChoisi;
    this.fiche = {...ficheProgrammeVide(), specialite: p.specialite, indication: p.indication, zone: p.zone, prescripteur: p.prescripteur,
      prescriptionRecue: true, datePrescription: p.creeLe.slice(0, 10), objectifs: p.objectifs, seancesPrevues: p.seances ?? 10,
      seancesParSemaine: p.seancesParSemaine, diagnosticCode: p.diagnosticCode, cote: p.cote, precautions: p.precautions,
      tarifSeance: tarifMemorise()};
    const kines = this.therapeutes.filter(t => t.role === 'KINESITHERAPEUTE');
    if (kines.length === 1) this.fiche.therapeuteId = kines[0].id;
    this.erreurModale = '';
    this.ouverture = true;
  }

  refuser(p: Prescription): void {
    this.confirmations.motif({titre: `Refuser la prescription de ${p.patient.nom} ?`, bouton: 'Refuser', danger: true, icone: 'block',
      motif: 'Motif (prescription incomplète, contre-indication, patient orienté ailleurs…)',
      texte: 'Le motif est conservé et visible par le médecin prescripteur.'}).subscribe(motif => {
      if (!motif?.trim()) return;
      this.service.refuser(p.id, motif.trim()).subscribe({
        next: () => this.chargerFile(),
        error: e => this.erreur = messageErreur(e, 'Le refus n’a pas pu être enregistré.'),
      });
    });
  }

  // ------------------------------------------------------------ Résultats du centre

  chargerPilotage(): void {
    const au = aujourdhui();
    const d = new Date(`${au}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - this.periode + 1);
    this.service.pilotage(d.toISOString().slice(0, 10), au).subscribe({
      next: p => this.pilotage = p, error: e => this.erreur = messageErreur(e, 'Impossible de charger les résultats du centre.'),
    });
  }

  changerPeriode(p: 30 | 90 | 365): void { this.periode = p; this.chargerPilotage(); }

  /** Répartition triée pour les barres (motifs ou états de sortie, domaines). */
  repartition(r: Record<string, number> | undefined, libelles?: {code: string; libelle: string}[]): {libelle: string; n: number; pc: number}[] {
    const entrees = Object.entries(r ?? {}).filter(([, n]) => n > 0);
    const total = entrees.reduce((s, [, n]) => s + n, 0) || 1;
    return entrees.sort((a, b) => b[1] - a[1]).map(([code, n]) => ({
      libelle: libelles?.find(l => l.code === code)?.libelle ?? (this.specialites as Record<string, string>)[code] ?? code, n, pc: Math.round(n / total * 100),
    }));
  }

  changerOnglet(o: Onglet): void {
    this.onglet = o;
    this.router.navigate([], {queryParams: {onglet: o === 'planning' ? null : o}, replaceUrl: true});
    if (o === 'programmes' && !this.liste) this.chargerProgrammes();
    if (o === 'resultats' && !this.pilotage) this.chargerPilotage();
    if (o === 'prescriptions') this.chargerFile();
    if (o === 'paiements') this.chargerARegler();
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
    this.accueil = undefined;
    this.patient = null;
    this.fiche = {...ficheProgrammeVide(), tarifSeance: tarifMemorise()};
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
    const fiche = {...ficheProgrammeNettoyee(this.fiche), patientId: this.patient!.id};
    const requete = this.accueil ? this.service.accueillir(this.accueil.id, fiche) : this.service.ouvrir(fiche);
    requete.subscribe({
      next: d => {
        if (fiche.tarifSeance) localStorage.setItem(TARIF_MEMORISE, String(fiche.tarifSeance));
        this.occupe = false; this.ouverture = false; this.router.navigate(['/reeducation/programmes', d.id], {queryParams: {nouveau: 1}}); },
      error: e => { this.occupe = false; this.erreurModale = messageErreur(e, 'L’ouverture du programme a échoué.'); },
    });
  }

  fcfa(n: number): string { return `${n.toLocaleString('fr-FR')} FCFA`; }
}
