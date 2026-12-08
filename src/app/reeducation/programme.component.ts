import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import {
  aujourdhui, Bilan, DossierProgramme, FicheBilan, FicheProgramme, Jour, libellesBilans, libellesJours, libellesSpecialites,
  libellesStatutsProgramme, libellesStatutsSeance, libellesTechniques, messageErreur, Recu, ReeducationService, Seance, StatutProgramme,
  Technique, Therapeute, TypeBilan,
} from '../service/reeducation.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { ficheProgrammeNettoyee, ficheProgrammeValide, FormulaireProgrammeComponent } from './formulaire-programme.component';

type Onglet = 'seances' | 'bilans' | 'caisse';
type Modale = 'serie' | 'seance' | 'deplacer' | 'realiser' | 'bilan' | 'modifier' | 'statut' | 'encaissement' | null;

/** Programme de rééducation d'un patient : séances, bilans, progression de la douleur et encaissements. */
@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, FormulaireProgrammeComponent],
  templateUrl: './programme.component.html',
  styleUrl: './programme.component.css',
})
export class ProgrammeComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(ReeducationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirmations = inject(ConfirmationService);
  readonly specialites = libellesSpecialites;
  readonly statutsProgramme = libellesStatutsProgramme;
  readonly statutsSeance = libellesStatutsSeance;
  readonly techniques = libellesTechniques;
  readonly listeTechniques = Object.entries(libellesTechniques) as [Technique, string][];
  readonly bilansLibelles = libellesBilans;
  readonly jours = libellesJours;
  readonly modes: Record<ModeReglement, string> = {ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement'};
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
    {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  ];
  readonly echelle = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  dossier?: DossierProgramme;
  introuvable = false;
  onglet: Onglet = 'seances';
  modale: Modale = null;
  occupe = false;
  erreur = '';
  confirmation = '';
  therapeutes: Therapeute[] = [];

  serie = {aPartirDu: aujourdhui(), jours: [] as Jour[], heure: '08:00', nombre: null as number | null, therapeuteId: null as number | null};
  seance = {date: aujourdhui(), heure: '08:00', dureeMinutes: null as number | null, therapeuteId: null as number | null};
  cible?: Seance;
  realisation = {techniques: [] as Technique[], douleurAvant: null as number | null, douleurApres: null as number | null,
    observations: '', exercicesDomicile: ''};
  bilan: FicheBilan = this.bilanVide('INITIAL');
  edition!: FicheProgramme;
  changement = {statut: 'TERMINE' as StatutProgramme, motif: '', conclusion: ''};
  montant: number | null = null;
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  private referencePaiement?: string;

  get actif(): boolean { return this.dossier?.statut === 'EN_COURS'; }
  get clos(): boolean { return this.dossier?.statut === 'TERMINE' || this.dossier?.statut === 'ABANDONNE'; }
  get peutSaisir(): boolean { return this.auth.hasPermission('REEDUCATION.CREATE'); }
  get peutGerer(): boolean { return this.auth.hasPermission('REEDUCATION.UPDATE'); }
  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }
  get peutAnnulerReglement(): boolean { return this.auth.hasPermission('CAISSE.UPDATE'); }
  get jour(): string { return aujourdhui(); }

  get seancesVisibles(): Seance[] { return this.dossier?.seances ?? []; }
  get faites(): Seance[] { return this.seancesVisibles.filter(s => s.statut === 'REALISEE'); }

  /** Courbe de la douleur (EVA 0 à 10), avant et après chaque séance faite. */
  get courbe(): {avant: {x: number; y: number; v: number}[]; apres: {x: number; y: number; v: number}[]; traitAvant: string; traitApres: string; n: number} {
    const liste = this.faites.filter(s => s.douleurAvant !== null || s.douleurApres !== null);
    const n = Math.max(liste.length, 2);
    const x = (i: number) => 30 + i * (260 / (n - 1));
    const y = (v: number) => 120 - v * 11;
    const avant = liste.map((s, i) => ({x: x(i), y: s.douleurAvant === null ? -1 : y(s.douleurAvant), v: s.douleurAvant ?? -1})).filter(p => p.v >= 0);
    const apres = liste.map((s, i) => ({x: x(i), y: s.douleurApres === null ? -1 : y(s.douleurApres), v: s.douleurApres ?? -1})).filter(p => p.v >= 0);
    const trait = (pts: {x: number; y: number}[]) => pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return {avant, apres, traitAvant: trait(avant), traitApres: trait(apres), n: liste.length};
  }

  get prochaine(): Seance | undefined {
    return this.seancesVisibles.find(s => s.statut === 'PLANIFIEE' && s.debut.slice(0, 10) >= this.jour);
  }

  get serieValide(): boolean {
    const n = this.serie.nombre;
    return this.serie.jours.length > 0 && !!this.serie.heure && !!this.serie.aPartirDu && this.serie.aPartirDu >= this.jour
      && (n === null || (Number.isSafeInteger(n) && n >= 1 && n <= (this.dossier?.compteurs.aPlanifier ?? 0)));
  }

  /** Dates que la série va produire, pour les montrer avant d'enregistrer. */
  get apercuSerie(): string[] {
    if (!this.serie.jours.length || !this.serie.aPartirDu) return [];
    const codes: Jour[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const total = Math.min(this.serie.nombre ?? this.dossier?.compteurs.aPlanifier ?? 0, 100);
    const dates: string[] = [];
    const d = new Date(`${this.serie.aPartirDu}T12:00:00Z`);
    for (let i = 0; i < 400 && dates.length < total; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      if (this.serie.jours.includes(codes[d.getUTCDay()])) dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  }

  get realisationValide(): boolean { return this.realisation.techniques.length > 0; }

  get bilanValide(): boolean {
    const b = this.bilan;
    const dans = (v: number | null, min: number, max: number) => v === null || (Number.isSafeInteger(v) && v >= min && v <= max);
    const une = [b.douleur, b.amplitude, b.force, b.autonomie, b.perimetreMarche].some(v => v !== null)
      || !!b.testFonctionnel?.trim() || !!b.commentaire?.trim();
    return une && dans(b.douleur, 0, 10) && dans(b.amplitude, 0, 360) && dans(b.force, 0, 5) && dans(b.autonomie, 0, 100)
      && dans(b.perimetreMarche, 0, 100_000);
  }

  get aBilanInitial(): boolean { return !!this.dossier?.bilans.some(b => b.type === 'INITIAL'); }
  get aBilanFinal(): boolean { return !!this.dossier?.bilans.some(b => b.type === 'FINAL'); }

  get montantValide(): boolean {
    return this.montant !== null && Number.isSafeInteger(this.montant) && this.montant > 0
      && this.montant <= (this.dossier?.facturation.encaissable ?? 0);
  }

  get monnaie(): number | null {
    return this.mode === 'ESPECES' && this.remis !== null && this.montant !== null ? this.remis - this.montant : null;
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { this.introuvable = true; return; }
    this.service.therapeutes().subscribe({next: t => this.therapeutes = t, error: () => undefined});
    this.service.dossier(id).subscribe({
      next: d => {
        this.dossier = d;
        const params = this.route.snapshot.queryParamMap;
        const seance = d.seances.find(s => s.id === Number(params.get('seance')));
        if (seance?.statut === 'PLANIFIEE' && this.peutSaisir) this.ouvrirRealisation(seance);
        else if (params.get('nouveau')) this.confirmation = 'Programme ouvert. Faites le bilan initial puis planifiez les séances.';
        if (params.keys.length) this.router.navigate([], {queryParams: {}, replaceUrl: true});
      },
      error: e => { this.introuvable = true; this.erreur = e.status === 404 ? 'Ce programme n’existe pas.' : 'Impossible de charger le programme.'; },
    });
  }

  changerOnglet(o: Onglet): void { this.onglet = o; this.confirmation = ''; this.erreur = ''; }

  // ------------------------------------------------------------ Planification

  ouvrirSerie(): void {
    const d = this.dossier!;
    const parSemaine = d.seancesParSemaine ?? 3;
    const defaut: Jour[][] = [[], ['MONDAY'], ['MONDAY', 'THURSDAY'], ['MONDAY', 'WEDNESDAY', 'FRIDAY'], ['MONDAY', 'TUESDAY', 'THURSDAY', 'FRIDAY'],
      ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']];
    this.serie = {aPartirDu: this.jour, jours: defaut[Math.min(parSemaine, 5)] ?? [], heure: '08:00', nombre: null, therapeuteId: d.therapeuteId};
    this.ouvrir('serie');
  }

  basculerJour(j: Jour): void {
    this.serie.jours = this.serie.jours.includes(j) ? this.serie.jours.filter(x => x !== j) : [...this.serie.jours, j];
  }

  enregistrerSerie(): void {
    if (!this.serieValide) return;
    const nombre = this.apercuSerie.length;
    this.executer(this.service.serie(this.dossier!.id, {...this.serie, therapeuteId: this.serie.therapeuteId}),
      `${nombre} séance(s) planifiée(s).`, 'seances');
  }

  ouvrirSeance(): void {
    this.seance = {date: this.jour, heure: '08:00', dureeMinutes: null, therapeuteId: this.dossier!.therapeuteId};
    this.ouvrir('seance');
  }

  enregistrerSeance(): void {
    const s = this.seance;
    if (!s.date || !s.heure) return;
    this.executer(this.service.planifier(this.dossier!.id, {debut: `${s.date}T${s.heure}:00`, dureeMinutes: s.dureeMinutes,
      therapeuteId: s.therapeuteId}), 'Séance planifiée.', 'seances');
  }

  ouvrirDeplacement(s: Seance): void {
    this.cible = s;
    this.seance = {date: s.debut.slice(0, 10), heure: s.debut.slice(11, 16), dureeMinutes: s.dureeMinutes, therapeuteId: s.therapeuteId};
    this.ouvrir('deplacer');
  }

  enregistrerDeplacement(): void {
    const s = this.seance;
    if (!this.cible || !s.date || !s.heure) return;
    this.executer(this.service.deplacer(this.cible.id, {debut: `${s.date}T${s.heure}:00`, dureeMinutes: s.dureeMinutes,
      therapeuteId: s.therapeuteId}), 'Séance déplacée.', 'seances');
  }

  // ------------------------------------------------------------ Séance faite, absence, annulation

  ouvrirRealisation(s: Seance): void {
    this.cible = s;
    const derniere = [...this.faites].reverse()[0];
    this.realisation = {techniques: derniere ? [...derniere.techniques] : [], douleurAvant: derniere?.douleurApres ?? null, douleurApres: null,
      observations: '', exercicesDomicile: derniere?.exercicesDomicile ?? ''};
    this.ouvrir('realiser');
  }

  basculerTechnique(t: Technique): void {
    const liste = this.realisation.techniques;
    this.realisation.techniques = liste.includes(t) ? liste.filter(x => x !== t) : [...liste, t];
  }

  enregistrerRealisation(): void {
    if (!this.cible || !this.realisationValide) return;
    const r = this.realisation;
    this.executer(this.service.realiser(this.cible.id, {...r, observations: r.observations.trim() || null,
      exercicesDomicile: r.exercicesDomicile.trim() || null}), `Séance ${this.cible.numero} enregistrée comme faite.`, 'seances');
  }

  absence(s: Seance): void {
    this.confirmations.confirmer({titre: `Patient absent à la séance ${s.numero} ?`, bouton: 'Noter l’absence', icone: 'event_busy',
      texte: 'La séance n’est pas facturée et ne compte pas dans les séances faites. Pensez à replanifier.'}).subscribe(ok => {
      if (ok) this.executer(this.service.absence(s.id, null), 'Absence notée. Planifiez une séance de remplacement.', 'seances');
    });
  }

  annuler(s: Seance): void {
    const faite = s.statut === 'REALISEE';
    this.confirmations.motif({titre: faite ? `Annuler la séance ${s.numero} déjà faite ?` : 'Annuler cette séance ?', danger: true,
      bouton: 'Annuler la séance', icone: 'event_busy', motif: faite ? 'Motif de l’annulation' : 'Motif (patient empêché, kiné absent…)',
      texte: faite ? 'La séance ne sera plus facturée ; ce qui a déjà été payé reste au crédit du patient. L’annulation reste tracée.'
        : 'Le créneau est libéré. La séance reste visible, barrée.'}).subscribe(motif => {
      if (motif?.trim()) this.executer(this.service.annuler(s.id, motif.trim()), 'Séance annulée.', 'seances');
    });
  }

  // ------------------------------------------------------------ Bilans

  bilanVide(type: TypeBilan): FicheBilan {
    return {type, douleur: null, amplitude: null, force: null, autonomie: null, perimetreMarche: null, testFonctionnel: null, commentaire: null};
  }

  ouvrirBilan(): void {
    const d = this.dossier!;
    const type: TypeBilan = !this.aBilanInitial ? 'INITIAL' : d.compteurs.restantes <= 1 ? 'FINAL' : 'INTERMEDIAIRE';
    this.bilan = this.bilanVide(type);
    this.ouvrir('bilan');
  }

  enregistrerBilan(): void {
    if (!this.bilanValide) return;
    const b = this.bilan;
    this.executer(this.service.bilan(this.dossier!.id, {...b, testFonctionnel: b.testFonctionnel?.trim() || null,
      commentaire: b.commentaire?.trim() || null}), `${this.bilansLibelles[b.type]} enregistré.`, 'bilans');
  }

  /** Écart entre le premier et le dernier bilan, pour une mesure donnée. */
  evolution(cle: 'douleur' | 'amplitude' | 'force' | 'autonomie' | 'perimetreMarche'): {debut: number; fin: number} | null {
    const valeurs = (this.dossier?.bilans ?? []).map(b => b[cle]).filter((v): v is number => v !== null);
    return valeurs.length >= 2 ? {debut: valeurs[0], fin: valeurs[valeurs.length - 1]} : null;
  }

  // ------------------------------------------------------------ Programme

  ouvrirModification(): void {
    const d = this.dossier!;
    this.edition = {specialite: d.specialite, indication: d.indication, zone: d.zone, prescripteur: d.prescripteur,
      prescriptionRecue: d.prescriptionRecue, datePrescription: d.datePrescription, therapeuteId: d.therapeuteId, objectifs: d.objectifs,
      seancesPrevues: d.compteurs.prevues, seancesParSemaine: d.seancesParSemaine, dureeSeanceMinutes: d.dureeSeanceMinutes,
      tarifSeance: d.facturation.tarifSeance, facturation: d.facturation.mode, montantForfait: d.facturation.forfait, dateDebut: d.dateDebut};
    this.ouvrir('modifier');
  }

  get editionValide(): boolean { return !!this.edition && ficheProgrammeValide(this.edition); }

  enregistrerModification(): void {
    if (!this.editionValide) return;
    this.executer(this.service.modifier(this.dossier!.id, ficheProgrammeNettoyee(this.edition)), 'Programme mis à jour.');
  }

  ouvrirStatut(statut: StatutProgramme): void {
    this.changement = {statut, motif: '', conclusion: this.dossier?.conclusion ?? ''};
    if (statut === 'EN_COURS') {
      this.executer(this.service.statut(this.dossier!.id, 'EN_COURS', null, null), 'Programme repris. Replanifiez les séances.');
      return;
    }
    this.ouvrir('statut');
  }

  get statutValide(): boolean {
    return this.changement.statut === 'TERMINE' || !!this.changement.motif.trim();
  }

  enregistrerStatut(): void {
    if (!this.statutValide) return;
    const c = this.changement;
    const messages: Record<StatutProgramme, string> = {EN_COURS: '', SUSPENDU: 'Programme suspendu ; les séances à venir sont annulées.',
      TERMINE: 'Programme terminé. Le compte rendu est prêt à imprimer.', ABANDONNE: 'Programme clos comme abandonné.'};
    this.executer(this.service.statut(this.dossier!.id, c.statut, c.motif.trim() || null, c.conclusion.trim() || null), messages[c.statut]);
  }

  // ------------------------------------------------------------ Caisse

  ouvrirEncaissement(): void {
    const f = this.dossier!.facturation;
    this.montant = f.reste > 0 ? f.reste : f.mode === 'A_LA_SEANCE' && f.tarifSeance ? Math.min(f.tarifSeance, f.encaissable) : f.encaissable;
    this.mode = 'ESPECES';
    this.referenceExterne = '';
    this.remis = null;
    this.referencePaiement = crypto.randomUUID();
    this.ouvrir('encaissement');
  }

  encaisser(): void {
    if (!this.montantValide || !this.montant) return;
    this.referencePaiement ??= crypto.randomUUID();
    const montant = this.montant;
    this.executer(this.service.encaisser(this.dossier!.id, {montant, mode: this.mode, reference: this.referencePaiement,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim() || null}), `Règlement de ${this.fcfa(montant)} enregistré.`,
      'caisse', () => this.referencePaiement = undefined);
  }

  annulerReglement(r: Recu): void {
    this.confirmations.motif({titre: `Annuler le règlement de ${this.fcfa(r.montant)} ?`, bouton: 'Annuler le règlement', danger: true,
      icone: 'undo', motif: 'Motif de l’annulation',
      texte: `${this.fcfa(r.montant)} en ${this.modes[r.mode].toLowerCase()} seront retirés de l’encaissé. L’annulation reste tracée.`})
      .subscribe(motif => {
        if (motif?.trim()) this.executer(this.service.annulerReglement(this.dossier!.id, r.id, motif.trim()), 'Règlement annulé.', 'caisse');
      });
  }

  // ------------------------------------------------------------ Outils

  /** Une séance passée encore « planifiée » doit être renseignée. */
  aRenseigner(s: Seance): boolean { return s.statut === 'PLANIFIEE' && s.debut.slice(0, 10) <= this.jour; }

  futur(s: Seance): boolean { return s.debut.slice(0, 10) > this.jour; }

  nomBilan(b: Bilan): string { return this.bilansLibelles[b.type]; }

  fcfa(n: number): string { return `${n.toLocaleString('fr-FR')} FCFA`; }

  imprimer(): void { window.print(); }

  fermer(): void { if (!this.occupe) this.modale = null; }

  private ouvrir(m: NonNullable<Modale>): void { this.erreur = ''; this.confirmation = ''; this.modale = m; }

  private executer(requete: Observable<DossierProgramme>, message: string, onglet?: Onglet, apres?: () => void): void {
    if (this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    requete.subscribe({
      next: d => {
        this.occupe = false;
        this.dossier = d;
        this.modale = null;
        if (onglet) this.onglet = onglet;
        this.confirmation = message;
        apres?.();
      },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'L’opération n’a pas pu être enregistrée.'); },
    });
  }
}
