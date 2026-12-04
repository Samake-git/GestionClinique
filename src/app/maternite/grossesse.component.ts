import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import {
  Cpn, DossierGrossesse, FicheAccouchement, FicheCpn, FicheCpon, FicheEnfant, FicheGrossesse, libellesAllaitement, libellesDelivrance,
  libellesEtatMere, libellesIssues, libellesLochies, libellesModes, libellesPerinee, libellesPresentations, libellesProteinurie,
  libellesRisques, libellesSexes, libellesStatuts, MaterniteService, sa,
} from '../service/maternite.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { ficheValide, FormulaireGrossesseComponent } from './formulaire-grossesse.component';

type Onglet = 'prenatal' | 'accouchement' | 'suites' | 'historique';
type Modale = 'cpn' | 'accouchement' | 'cpon' | 'modifier' | 'interruption' | null;

/** Dossier d'une grossesse : suivi prénatal, accouchement et nouveau-nés, suites de couches. */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, FormulaireGrossesseComponent],
  templateUrl: './grossesse.component.html',
  styleUrl: './grossesse.component.css',
})
export class GrossesseComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(MaterniteService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  readonly sa = sa;
  readonly risques = libellesRisques;
  readonly statuts = libellesStatuts;
  readonly presentations = libellesPresentations;
  readonly proteinuries = libellesProteinurie;
  readonly modes = libellesModes;
  readonly delivrances = libellesDelivrance;
  readonly perinees = libellesPerinee;
  readonly etatsMere = libellesEtatMere;
  readonly sexes = libellesSexes;
  readonly issues = libellesIssues;
  readonly lochies = libellesLochies;
  readonly allaitements = libellesAllaitement;
  readonly liste = <K extends string>(r: Record<K, string>) => Object.entries(r) as [K, string][];
  readonly aujourdhui = new Date().toISOString().slice(0, 10);

  dossier?: DossierGrossesse;
  introuvable = false;
  onglet: Onglet = 'prenatal';
  modale: Modale = null;
  occupe = false;
  erreur = '';
  confirmation = '';

  cpn: FicheCpn = {};
  accouchement!: FicheAccouchement;
  cpon: FicheCpon = {};
  edition!: FicheGrossesse;
  interruption = {date: this.aujourdhui, motif: ''};

  get enCours(): boolean { return this.dossier?.statut === 'EN_COURS'; }
  get peutSaisir(): boolean { return this.auth.hasPermission('MATERNITE.CREATE'); }
  get peutGerer(): boolean { return this.auth.hasPermission('MATERNITE.UPDATE'); }
  get cpnActives(): Cpn[] { return (this.dossier?.consultations ?? []).filter(c => !c.annuleLe); }
  get peutAccoucher(): boolean { return this.enCours && this.peutSaisir && (this.dossier?.ageGestationnel ?? 0) >= 22 * 7; }

  /** Âge gestationnel du jour de l'accouchement saisi (calcul côté écran, contrôlé par le serveur). */
  get ageAccouchement(): number | null {
    if (!this.dossier || !this.accouchement?.survenuLe) return null;
    const jour = this.accouchement.survenuLe.slice(0, 10);
    return Math.round((Date.parse(`${jour}T12:00:00Z`) - Date.parse(`${this.dossier.debut}T12:00:00Z`)) / 86_400_000);
  }

  get accouchementValide(): boolean {
    const a = this.accouchement;
    return !!a && !!a.mode && !!a.survenuLe && a.enfants.length > 0 && a.enfants.every(e => !!e.sexe)
      && (this.ageAccouchement ?? 0) >= 22 * 7;
  }

  get cpnValide(): boolean {
    const c = this.cpn;
    return (c.tensionSystolique == null) === (c.tensionDiastolique == null)
      && (!c.prochainRendezVous || !c.faiteLe || c.prochainRendezVous > c.faiteLe);
  }

  /** Courbe de hauteur utérine : points des CPN entre 16 et 40 SA, avec la zone attendue (SA − 4 ± 4 cm). */
  get courbeHu(): {points: {x: number; y: number; hu: number; sa: number}[]; zone: string; ligne: string} {
    const x = (s: number) => 30 + (s - 16) / 24 * 260;
    const y = (cm: number) => 130 - (cm - 8) / 32 * 120;
    const points = this.cpnActives.filter(c => c.hauteurUterine !== null && c.ageGestationnel >= 16 * 7 && c.ageGestationnel <= 40 * 7)
      .map(c => ({x: x(c.ageGestationnel / 7), y: y(c.hauteurUterine!), hu: c.hauteurUterine!, sa: Math.floor(c.ageGestationnel / 7)}));
    const haut = [20, 36].map(s => `${x(s)},${y(s - 4 + 4)}`).join(' ');
    const bas = [36, 20].map(s => `${x(s)},${y(s - 4 - 4)}`).join(' ');
    return {points, zone: `${haut} ${bas}`, ligne: points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')};
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { this.introuvable = true; return; }
    this.service.dossier(id).subscribe({
      next: d => { this.dossier = d; this.onglet = d.statut === 'ACCOUCHEE' ? 'accouchement' : 'prenatal'; },
      error: e => { this.introuvable = true; this.erreur = e.status === 404 ? 'Cette grossesse n’existe pas.' : 'Impossible de charger le dossier.'; },
    });
  }

  changerOnglet(o: Onglet): void { this.onglet = o; this.confirmation = ''; this.erreur = ''; }

  // ------------------------------------------------------------ Saisies

  ouvrirCpn(): void {
    const derniere = this.cpnActives.at(-1);
    this.cpn = {faiteLe: this.aujourdhui, poids: null, tensionSystolique: null, tensionDiastolique: null, hauteurUterine: null,
      bruitsCoeur: null, mouvementsActifs: null, presentation: null, oedemes: null, proteinurie: null, hemoglobine: null,
      dosePaludisme: null, doseTetanos: null, ferAcideFolique: true, moustiquaire: false, deparasitage: false, examens: null,
      observations: null, prochainRendezVous: this.decaler(this.aujourdhui, 28)};
    if (derniere?.dosePaludisme) this.cpn.dosePaludisme = null;
    this.ouvrir('cpn');
  }

  /** Dose de TPI proposée : la suivante de la dernière donnée. */
  get doseTpiSuivante(): number {
    const derniere = [...this.cpnActives].reverse().find(c => c.dosePaludisme !== null);
    return (derniere?.dosePaludisme ?? 0) + 1;
  }

  get doseVatSuivante(): number {
    const derniere = [...this.cpnActives].reverse().find(c => c.doseTetanos !== null);
    return (derniere?.doseTetanos ?? 0) + 1;
  }

  enregistrerCpn(): void {
    if (!this.cpnValide) return;
    const c = this.cpn;
    this.executer(this.service.consultation(this.dossier!.id, {...c, examens: c.examens?.trim() || null,
      observations: c.observations?.trim() || null}), 'Consultation prénatale enregistrée.', 'prenatal');
  }

  annulerCpn(c: Cpn): void {
    this.confirmations.motif({titre: `Annuler la CPN nº ${c.numero} ?`, bouton: 'Annuler la consultation', danger: true, icone: 'undo',
      texte: 'La consultation reste visible, barrée, avec le motif. Les suivantes ne sont pas renumérotées.', motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (motif?.trim()) this.executer(this.service.annulerConsultation(c.id, motif.trim()), 'Consultation annulée.', 'prenatal');
      });
  }

  ouvrirAccouchement(): void {
    const maintenant = new Date();
    maintenant.setSeconds(0, 0);
    this.accouchement = {survenuLe: maintenant.toISOString().slice(0, 16), mode: 'VOIE_BASSE', presentation: 'CEPHALIQUE', dureeTravail: null,
      delivrance: 'DIRIGEE', perteSanguine: null, perinee: 'INTACT', etatMere: 'BON', complications: null, accoucheur: null,
      sejourId: null, enfants: [this.enfantVide()]};
    this.ouvrir('accouchement');
  }

  enfantVide(): FicheEnfant {
    return {sexe: null, issue: 'VIVANT', poids: null, taille: null, perimetreCranien: null, apgar1: null, apgar5: null, apgar10: null,
      reanimation: false, allaitementPrecoce: true, vitamineK: true, vaccinsNaissance: false, observations: null, creerDossier: true, prenom: null};
  }

  ajouterEnfant(): void { if (this.accouchement.enfants.length < 4) this.accouchement.enfants = [...this.accouchement.enfants, this.enfantVide()]; }

  retirerEnfant(i: number): void { this.accouchement.enfants = this.accouchement.enfants.filter((_, j) => j !== i); }

  enregistrerAccouchement(): void {
    if (!this.accouchementValide) return;
    const a = this.accouchement;
    // L'heure saisie est celle de Bamako (UTC+0).
    const fiche: FicheAccouchement = {...a, survenuLe: `${a.survenuLe}:00Z`,
      delivrance: a.mode === 'CESARIENNE' ? 'CESARIENNE' : a.delivrance, perinee: a.mode === 'CESARIENNE' ? null : a.perinee,
      complications: a.complications?.trim() || null, accoucheur: a.accoucheur?.trim() || null,
      enfants: a.enfants.map(e => ({...e, prenom: e.prenom?.trim() || null, observations: e.observations?.trim() || null,
        creerDossier: e.issue === 'VIVANT' && e.creerDossier}))};
    this.executer(this.service.accoucher(this.dossier!.id, fiche), 'Accouchement enregistré.', 'accouchement');
  }

  ouvrirCpon(): void {
    this.cpon = {faiteLe: this.aujourdhui, tensionSystolique: null, tensionDiastolique: null, temperature: null, involutionNormale: true,
      lochies: 'NORMALES', allaitement: 'EXCLUSIF', planification: null, etatEnfant: null, observations: null};
    this.ouvrir('cpon');
  }

  enregistrerCpon(): void {
    const c = this.cpon;
    if ((c.tensionSystolique == null) !== (c.tensionDiastolique == null)) return;
    this.executer(this.service.suites(this.dossier!.id, {...c, planification: c.planification?.trim() || null,
      etatEnfant: c.etatEnfant?.trim() || null, observations: c.observations?.trim() || null}), 'Consultation postnatale enregistrée.', 'suites');
  }

  ouvrirModification(): void {
    const d = this.dossier!;
    this.edition = {ddr: d.ddr, termePrevu: d.ddr ? null : d.termePrevu, gestite: d.gestite, parite: d.parite, enfantsVivants: d.enfantsVivants,
      avortements: d.avortements, cesariennes: d.cesariennes, risques: [...d.risques], antecedents: d.antecedents};
    this.ouvrir('modifier');
  }

  get editionValide(): boolean { return !!this.edition && ficheValide(this.edition); }

  enregistrerModification(): void {
    if (!this.editionValide) return;
    this.executer(this.service.modifier(this.dossier!.id, {...this.edition, antecedents: this.edition.antecedents?.trim() || null}),
      'Informations de la grossesse mises à jour.');
  }

  ouvrirInterruption(): void { this.interruption = {date: this.aujourdhui, motif: ''}; this.ouvrir('interruption'); }

  enregistrerInterruption(): void {
    if (!this.interruption.motif.trim()) return;
    this.executer(this.service.interrompre(this.dossier!.id, this.interruption.date, this.interruption.motif.trim()),
      'La grossesse est close comme interrompue.');
  }

  // ------------------------------------------------------------ Outils

  ta(s: number | null, d: number | null): string { return s === null ? '—' : `${s}/${d}`; }

  taElevee(s: number | null, d: number | null): boolean { return s !== null && (s >= 140 || (d ?? 0) >= 90); }

  imprimer(): void { window.print(); }

  fermer(): void { if (!this.occupe) this.modale = null; }

  private decaler(jour: string, n: number): string {
    const d = new Date(`${jour}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  private ouvrir(m: NonNullable<Modale>): void { this.erreur = ''; this.confirmation = ''; this.modale = m; }

  private executer(requete: Observable<DossierGrossesse>, message: string, onglet?: Onglet): void {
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
      },
      error: e => {
        this.occupe = false;
        this.erreur = e.status === 403 ? 'Votre compte ne permet pas cette opération.'
          : typeof e.error?.detail === 'string' ? e.error.detail : 'L’opération n’a pas pu être enregistrée.';
      },
    });
  }
}
