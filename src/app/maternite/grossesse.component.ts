import { estGardee, GARDEE } from '../hors-ligne/hors-ligne.interceptor';
import { SaisiesGardeesComponent } from '../hors-ligne/saisies-gardees.component';
import { SituationCaisseComponent } from '../shared/situation-caisse.component';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { PrescriptionLaboComponent } from '../laboratoire/prescription-labo.component';
import { DemandeAnalyse, Prescription } from '../service/laboratoire.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { AuthService } from '../service/auth.service';
import {
  Choix, Cpn, Cpon, DossierGrossesse, Enfant, Examen, FicheAccouchement, FicheCpn, FicheCpon, FicheEnfant, FicheExamen, FicheGrossesse,
  FichePf, FichePtme, FicheSurveillance, libelle, libellesAlimentation, libellesAllaitement, libellesAnesthesie, libellesCicatrice,
  libellesCordon, libellesDelivrance, libellesEtatMere, libellesGlobe, libellesInterpretation, libellesIssues, libellesLiquide,
  libellesLochies, libellesModes, libellesObservance, libellesPerinee, libellesProteinurie, libellesQualification, libellesResultat,
  libellesRisques, libellesSaignement, libellesSeins, libellesSexes, libellesStatuts, libellesUterotonique, MaterniteService, messageErreur,
  Pf, Referentiels, sa, Surveillance, VueAccouchement,
} from '../service/maternite.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { ChoixGroupesComponent } from './choix-groupes.component';
import { CourbesGrossesseComponent, HU_MAXIMUM, HU_MINIMUM_TERME, huAnormale } from './courbes-grossesse.component';
import { ficheDe, ficheValide, FormulaireGrossesseComponent } from './formulaire-grossesse.component';
import { SalleNaissanceComponent } from './salle-naissance.component';

type Onglet = 'obstetrical' | 'prenatal' | 'bilans' | 'ptme' | 'accouchement' | 'suites' | 'cpon' | 'pf' | 'historique';
type Modale = 'cpn' | 'examen' | 'ptme' | 'accouchement' | 'enfant' | 'surveillance' | 'cpon' | 'pf' | 'modifier' | 'interruption' | null;
/** Bornes et repères cliniques, identiques à ceux du serveur. */
export const TPI_DEBUT_SA = 13;
export const TPI_LIMITE_SA = 15;
export const VAT_DELAIS = ['au premier contact', '≥ 4 semaines après VAT 1', '≥ 6 mois après VAT 2', '≥ 1 an après VAT 3', '≥ 1 an après VAT 4'];

/** Dossier d'une grossesse : CPN, bilans, PTME, accouchement, suites de couches (6 h), CPoN et planification familiale. */
import { CalendrierComponent } from '../shared/calendrier.component';
import { DossierObstetricalComponent } from './dossier-obstetrical.component';
import { EtapeGuidee, EtapesComponent } from '../shared/etapes.component';
@Component({
  standalone: true,
  imports: [PrescriptionLaboComponent, SaisiesGardeesComponent, DossierObstetricalComponent, EtapesComponent, CalendrierComponent, SituationCaisseComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, FormulaireGrossesseComponent, ChoixGroupesComponent,
    CourbesGrossesseComponent, SalleNaissanceComponent],
  templateUrl: './grossesse.component.html',
  styleUrl: './grossesse.component.css',
})
export class GrossesseComponent implements OnInit {
  /** Relit l'état du paiement à la caisse après chaque enregistrement (CPN, accouchement…). */
  versionCaisse = 0;
  readonly auth = inject(AuthService);
  private readonly service = inject(MaterniteService);
  private readonly typesAnalyse = inject(TypeAnalyseService);
  private readonly route = inject(ActivatedRoute);
  /** Le bilan ne peut pas partir au laboratoire sans visite ouverte : on propose l’accueil. */
  sansVisite = false;
  envoiLabo = false;

  get peutPrescrireLabo(): boolean { return this.auth.hasPermission('LABORATOIRE.CREATE'); }

  /** Consultation du jour à laquelle le bilan se rattache : la fenêtre de demande est ouverte quand elle est connue. */
  laboPour: number | null = null;
  catalogueLabo: TypeAnalyse[] = [];

  demandesLabo: DemandeAnalyse[] = [];

  chargerDemandesLabo(): void {
    if (!this.dossier || !this.peutPrescrireLabo) return;
    this.service.demandesLaboratoire(this.dossier.id).subscribe({next: d => this.demandesLabo = d, error: () => this.demandesLabo = []});
  }

  etatLabo(a: DemandeAnalyse): string {
    if (a.etape === 'ANNULEE') return 'Annulée';
    if (!a.regle) return a.etape === 'VALIDEE' ? 'Résultat prêt, à payer à la caisse' : 'À payer à la caisse';
    return {DEMANDEE: 'Payée, à prélever', PRELEVEE: 'Prélevée, analyse en cours', A_VALIDER: 'Résultat en cours de validation', VALIDEE: 'Résultat prêt'}[a.etape] ?? '';
  }

  resumeLabo(a: DemandeAnalyse): string {
    return a.mesures?.length ? a.mesures.map(m => `${m.reference.parametre} : ${m.valeur}${m.reference.unite ? ' ' + m.reference.unite : ''}`).join(' · ') : (a.resultat ?? '');
  }

  bilanDemande(prescription: Prescription): void {
    this.laboPour = null;
    if (estGardee(prescription)) {
      this.confirmation = 'Demande d’analyses gardée sur ce poste : elle partira seule au retour du réseau.';
      return;
    }
    const n = prescription.creees.length;
    this.confirmation = (n ? `${n} examen(s) demandé(s) au laboratoire. La patiente passe à la caisse pour les régler.` : 'Aucun nouvel examen demandé.')
      + (prescription.ignorees.length ? ` Déjà en cours : ${prescription.ignorees.join(', ')}.` : '');
    this.versionCaisse++;
    this.chargerDemandesLabo();
  }

  /** Prescrit le bilan prénatal au laboratoire sans quitter le suivi : la demande s’ouvre avec le bilan coché. */
  prescrireLabo(): void {
    if (!this.dossier || this.envoiLabo) return;
    this.envoiLabo = true;
    this.sansVisite = false;
    this.erreur = '';
    this.confirmation = '';
    forkJoin({lien: this.service.consultationLaboratoire(this.dossier.id), types: this.typesAnalyse.getAllTypeAnalyses()}).subscribe({
      next: ({lien, types}) => {
        this.envoiLabo = false;
        this.catalogueLabo = types;
        this.laboPour = lien.consultationId;
      },
      error: erreur => {
        this.envoiLabo = false;
        this.erreur = erreur.error?.detail || 'Impossible d’ouvrir la prescription au laboratoire.';
        this.sansVisite = erreur.status === 409;
      },
    });
  }
  private readonly confirmations = inject(ConfirmationService);
  readonly sa = sa;
  readonly libelle = libelle;
  readonly vatDelais = VAT_DELAIS;
  readonly huMax = HU_MAXIMUM;
  readonly huMinTerme = HU_MINIMUM_TERME;
  readonly huAnormale = huAnormale;
  readonly l = {
    risques: libellesRisques, statuts: libellesStatuts, proteinuries: libellesProteinurie, modes: libellesModes, delivrances: libellesDelivrance,
    perinees: libellesPerinee, etatsMere: libellesEtatMere, sexes: libellesSexes, issues: libellesIssues, lochies: libellesLochies,
    allaitements: libellesAllaitement, liquides: libellesLiquide, qualifications: libellesQualification, uterotoniques: libellesUterotonique,
    anesthesies: libellesAnesthesie, seins: libellesSeins, cicatrices: libellesCicatrice, cordons: libellesCordon, globes: libellesGlobe,
    saignements: libellesSaignement, interpretations: libellesInterpretation, resultats: libellesResultat, observances: libellesObservance,
    alimentations: libellesAlimentation,
  };
  readonly liste = <K extends string>(r: Record<K, string>) => Object.entries(r) as [K, string][];
  readonly aujourdhui = new Date().toISOString().slice(0, 10);

  dossier?: DossierGrossesse;
  ref?: Referentiels;
  introuvable = false;
  onglet: Onglet = 'prenatal';
  modale: Modale = null;
  occupe = false;
  erreur = '';
  confirmation = '';

  /** Identifiant de l'élément modifié ; null pour une nouvelle saisie. */
  editionId: number | null = null;
  cpn: FicheCpn = {};
  examen!: FicheExamen;
  ptmeFiche!: FichePtme;
  accouchement!: FicheAccouchement;
  enfant!: FicheEnfant;
  surveillance!: FicheSurveillance;
  cpon: FicheCpon = {};
  pf!: FichePf;
  edition!: FicheGrossesse;
  interruption = {date: this.aujourdhui, motif: ''};

  get enCours(): boolean { return this.dossier?.statut === 'EN_COURS'; }
  get accouchee(): boolean { return this.dossier?.statut === 'ACCOUCHEE'; }
  get peutSaisir(): boolean { return this.auth.hasPermission('MATERNITE.CREATE'); }
  get peutGerer(): boolean { return this.auth.hasPermission('MATERNITE.UPDATE'); }
  get cpnActives(): Cpn[] { return (this.dossier?.consultations ?? []).filter(c => !c.annuleLe); }
  get peutAccoucher(): boolean { return this.enCours && this.peutSaisir && (this.dossier?.ageGestationnel ?? 0) >= 22 * 7; }
  get pfActives(): Pf[] { return (this.dossier?.planification ?? []).filter(p => !p.annuleLe); }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { this.introuvable = true; return; }
    this.service.referentiels().subscribe({next: r => this.ref = r});
    this.service.dossier(id).subscribe({
      next: d => { this.dossier = d; this.versionCaisse++; this.onglet = d.statut === 'ACCOUCHEE' ? 'accouchement' : 'prenatal'; },
      error: e => { this.introuvable = true; this.erreur = e.status === 404 ? 'Cette grossesse n’existe pas.' : 'Impossible de charger le dossier.'; },
    });
  }

  changerOnglet(o: Onglet): void { this.onglet = o; this.confirmation = ''; this.erreur = ''; if (o === 'bilans') this.chargerDemandesLabo(); }

  // ------------------------------------------------------------ CPN

  /** Âge gestationnel (jours) à une date donnée. */
  ageA(jour: string | null | undefined): number | null {
    if (!this.dossier || !jour) return null;
    return Math.round((Date.parse(`${jour.slice(0, 10)}T12:00:00Z`) - Date.parse(`${this.dossier.debut}T12:00:00Z`)) / 86_400_000);
  }

  get saCpn(): number | null { const a = this.ageA(this.cpn.faiteLe); return a === null ? null : Math.floor(a / 7); }

  /** Dose de TPI proposée : la suivante de la dernière donnée (hors CPN modifiée). */
  get doseTpiSuivante(): number {
    const donnees = this.cpnActives.filter(c => c.id !== this.editionId && c.dosePaludisme !== null).map(c => c.dosePaludisme!);
    return Math.max(0, ...donnees) + 1;
  }

  get doseVatSuivante(): number {
    const donnees = this.cpnActives.filter(c => c.id !== this.editionId && c.doseTetanos !== null).map(c => c.doseTetanos!);
    return Math.min(5, Math.max(this.dossier?.vatAnterieures ?? 0, ...donnees) + 1);
  }

  /** Doses VAT encore possibles (au-delà de celles reçues avant la grossesse). */
  get dosesVat(): number[] {
    const avant = this.dossier?.vatAnterieures ?? 0;
    return [1, 2, 3, 4, 5].filter(n => n > avant);
  }

  get tpiInterdite(): boolean { return this.saCpn !== null && this.saCpn < TPI_DEBUT_SA; }

  basculerTpi(): void {
    this.cpn.dosePaludisme = this.cpn.dosePaludisme == null ? Math.min(this.doseTpiSuivante, 6) : null;
  }

  /** Ajoute un conseil courant à la fin du texte libre, sans doublon ; la sage-femme peut ensuite l'adapter. */
  ajouterConseil(libelle: string): void {
    const texte = (this.cpn.conseilsTexte ?? '').trimEnd();
    if (texte.toLowerCase().includes(libelle.toLowerCase())) return;
    this.cpn.conseilsTexte = (texte ? `${texte}\n` : '') + `- ${libelle}`;
  }

  basculer(liste: string[] | undefined | null, code: string): string[] {
    const l = liste ?? [];
    return l.includes(code) ? l.filter(c => c !== code) : [...l, code];
  }

  /** Présentations groupées (céphalique, siège, autre) pour la liste déroulante. */
  get presentationsGroupees(): {nom: string; choix: Choix[]}[] {
    const groupes: {nom: string; choix: Choix[]}[] = [];
    for (const c of this.ref?.presentations ?? []) {
      let g = groupes.find(x => x.nom === c.groupe);
      if (!g) groupes.push(g = {nom: c.groupe ?? 'Autre', choix: []});
      g.choix.push(c);
    }
    return groupes;
  }

  get plaintesDanger(): string[] {
    return (this.cpn.plaintes ?? []).filter(p => this.ref?.plaintes.find(c => c.code === p)?.groupe === 'DANGER');
  }

  // ------------------------------------------------------------ Saisie en étapes (CPN et accouchement)

  /** Étape affichée dans la fenêtre de saisie en cours ; chaque étape est vérifiée avant de passer à la suivante. */
  pas = 0;
  private etapesVues = new Set<number>();

  get etapesCpn(): EtapeGuidee[] {
    return ['Date et plaintes', 'Examen général', 'Examen obstétrical', 'Préventions', 'Conseils et rendez-vous']
      .map((libelle, i) => ({cle: String(i), libelle, faite: this.etapesVues.has(i) && !this.problemeCpn(i)}));
  }

  get etapesAccouchement(): EtapeGuidee[] {
    const noms = ['Travail', 'Naissance', 'Délivrance', 'Mère'];
    if (!this.editionId) noms.push(this.accouchement && this.accouchement.enfants.length > 1 ? 'Nouveau-nés' : 'Nouveau-né');
    return noms.map((libelle, i) => ({cle: String(i), libelle, faite: this.etapesVues.has(i) && !this.problemeAccouchement(i)}));
  }

  /** Ce qui empêche de quitter l'étape i de la CPN (null : rien). */
  problemeCpn(i: number): string | null {
    const c = this.cpn;
    if (i === 0 && !c.faiteLe) return 'Indiquez la date de la consultation.';
    if (i === 1 && (c.tensionSystolique == null) !== (c.tensionDiastolique == null)) return 'Indiquez les deux chiffres de la tension.';
    if (i === 3 && c.dosePaludisme != null && this.tpiInterdite) return 'La TPI ne peut pas être donnée à ce terme : retirez la dose.';
    if (i === 4 && c.prochainRendezVous && c.faiteLe && c.prochainRendezVous <= c.faiteLe) return 'Le prochain rendez-vous doit être après la consultation.';
    return null;
  }

  /** Ce qui empêche de quitter l'étape i de l'accouchement (null : rien). */
  problemeAccouchement(i: number): string | null {
    const a = this.accouchement;
    if (!a) return null;
    if (i === 1) {
      if (!a.survenuLe) return 'Indiquez la date et l’heure de la naissance.';
      if (!a.mode) return 'Choisissez le mode d’accouchement.';
      if ((this.ageAccouchement ?? 0) < 22 * 7) return 'Avant 22 SA, enregistrez une interruption de grossesse et non un accouchement.';
      if (a.debutTravail && a.debutTravail > a.survenuLe) return 'Le début du travail doit précéder la naissance.';
    }
    if (i === 4 && !a.enfants.every(e => !!e.sexe)) return 'Indiquez le sexe de chaque nouveau-né.';
    return null;
  }

  aller(i: number): void { this.erreur = ''; this.pas = i; }

  suivant(quelle: 'cpn' | 'accouchement'): void {
    const probleme = quelle === 'cpn' ? this.problemeCpn(this.pas) : this.problemeAccouchement(this.pas);
    if (probleme) { this.erreur = probleme; return; }
    this.etapesVues.add(this.pas);
    this.aller(this.pas + 1);
  }

  get cpnValide(): boolean {
    const c = this.cpn;
    return !!c.faiteLe && (c.tensionSystolique == null) === (c.tensionDiastolique == null)
      && (!c.prochainRendezVous || c.prochainRendezVous > c.faiteLe) && !(c.dosePaludisme != null && this.tpiInterdite);
  }

  ouvrirCpn(c?: Cpn): void {
    this.pas = 0;
    this.etapesVues = new Set(c ? [0, 1, 2, 3, 4] : []);
    this.editionId = c?.id ?? null;
    this.cpn = c ? {
      faiteLe: c.faiteLe, plaintes: [...c.plaintes], plaintesDetail: c.plaintesDetail, poids: c.poids, tensionSystolique: c.tensionSystolique,
      tensionDiastolique: c.tensionDiastolique, pouls: c.pouls, temperature: c.temperature, hauteurUterine: c.hauteurUterine,
      bruitsCoeur: c.bruitsCoeur, mouvementsActifs: c.mouvementsActifs, presentation: c.presentation, oedemes: c.oedemes,
      proteinurie: c.proteinurie, glycosurie: c.glycosurie, hemoglobine: c.hemoglobine, dosePaludisme: c.dosePaludisme,
      doseTetanos: c.doseTetanos, ferAcideFolique: c.ferAcideFolique, moustiquaire: c.moustiquaire, deparasitage: c.deparasitage,
      // Les anciens conseils cochés passent dans le texte libre, qui devient la seule saisie.
      conseils: [], conseilsTexte: c.conseilsTexte ?? (c.conseils.length ? this.libelles(this.ref?.conseils, c.conseils) : null), examens: c.examens, observations: c.observations, prochainRendezVous: c.prochainRendezVous,
      antecedents: [...this.dossier!.antecedentsCoches],
    } : {
      faiteLe: this.aujourdhui, plaintes: [], plaintesDetail: null, poids: null, tensionSystolique: null, tensionDiastolique: null, pouls: null,
      temperature: null, hauteurUterine: null, bruitsCoeur: null, mouvementsActifs: null, presentation: null, oedemes: null, proteinurie: null,
      glycosurie: null, hemoglobine: null, dosePaludisme: null, doseTetanos: null, ferAcideFolique: true, moustiquaire: false,
      deparasitage: false, conseils: [], conseilsTexte: null, examens: null, observations: null, prochainRendezVous: this.decaler(this.aujourdhui, 28),
      antecedents: [...this.dossier!.antecedentsCoches],
    };
    this.ouvrir('cpn');
  }

  enregistrerCpn(): void {
    if (!this.cpnValide) return;
    const c = this.cpn;
    const fiche: FicheCpn = {...c, plaintesDetail: c.plaintesDetail?.trim() || null, examens: c.examens?.trim() || null,
      observations: c.observations?.trim() || null};
    this.executer(this.editionId ? this.service.modifierConsultation(this.editionId, fiche) : this.service.consultation(this.dossier!.id, fiche),
      this.editionId ? 'Consultation prénatale modifiée.' : 'Consultation prénatale enregistrée.', 'prenatal');
  }

  annulerCpn(c: Cpn): void {
    this.confirmations.motif({titre: `Annuler la CPN nº ${c.numero} ?`, bouton: 'Annuler la consultation', danger: true, icone: 'undo',
      texte: 'La consultation reste visible, barrée, avec le motif.', motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (motif?.trim()) this.executer(this.service.annulerConsultation(c.id, motif.trim()), 'Consultation annulée.', 'prenatal');
      });
  }

  // ------------------------------------------------------------ Bilans

  /** État de chaque bilan standard : dernier résultat connu, ou à faire. */
  get etatBilans(): {code: string; libelle: string; moment: string; essentiel: boolean; dernier: Examen | null; nombre: number}[] {
    return (this.ref?.bilans ?? []).map(b => {
      const faits = (this.dossier?.examens ?? []).filter(e => e.code === b.code);
      return {...b, dernier: faits.at(-1) ?? null, nombre: faits.length};
    });
  }

  ouvrirExamen(e?: Examen, code?: string): void {
    this.editionId = e?.id ?? null;
    this.examen = e ? {code: e.code, faitLe: e.faitLe, resultat: e.resultat, interpretation: e.interpretation, commentaire: e.commentaire}
      : {code: code ?? null, faitLe: this.aujourdhui, resultat: null, interpretation: 'NORMAL', commentaire: null};
    this.ouvrir('examen');
  }

  /** Résultats proposés selon le bilan (groupe sanguin, sérologies…). */
  get resultatsProposes(): string[] {
    switch (this.examen?.code) {
      case 'GROUPE_RHESUS': return ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
      case 'VIH': case 'SYPHILIS': case 'AGHBS': case 'HEPATITE_C': case 'PALUDISME': return ['Négatif', 'Positif'];
      case 'ELECTROPHORESE': return ['AA', 'AS', 'AC', 'SS', 'SC'];
      case 'ALBUMINE_SUCRE': return ['Albumine − / Sucre −', 'Albumine + / Sucre −', 'Albumine − / Sucre +'];
      default: return [];
    }
  }

  choisirResultat(r: string): void {
    this.examen.resultat = r;
    if (r === 'Positif') this.examen.interpretation = 'POSITIF';
    else if (r === 'Négatif') this.examen.interpretation = 'NEGATIF';
    else if (this.examen.code === 'GROUPE_RHESUS') this.examen.interpretation = r.endsWith('-') ? 'NEGATIF' : 'POSITIF';
    else if (this.examen.code === 'ELECTROPHORESE') this.examen.interpretation = r === 'AA' ? 'NORMAL' : 'ANORMAL';
  }

  enregistrerExamen(): void {
    const e = this.examen;
    if (!e.code || !e.faitLe) return;
    const fiche = {...e, resultat: e.resultat?.trim() || null, commentaire: e.commentaire?.trim() || null};
    this.executer(this.editionId ? this.service.modifierExamen(this.editionId, fiche) : this.service.ajouterExamen(this.dossier!.id, fiche),
      this.editionId ? 'Bilan modifié.' : 'Bilan enregistré.', 'bilans');
  }

  supprimerExamen(e: Examen): void {
    this.confirmations.confirmer({titre: `Supprimer « ${e.libelle} » du ${e.faitLe} ?`, texte: 'Le résultat sera retiré du dossier de grossesse.',
      bouton: 'Supprimer', danger: true, icone: 'delete'})
      .subscribe(ok => { if (ok) this.executer(this.service.supprimerExamen(e.id), 'Bilan supprimé.', 'bilans'); });
  }

  // ------------------------------------------------------------ PTME

  ouvrirPtme(): void {
    const p = this.dossier!.ptme;
    this.ptmeFiche = p ? {...p} as FichePtme : {
      conseilPreTest: false, statut: 'NON_TESTEE', dateDepistage: null, resultatAnnonce: false, partenaire: null, sousArv: false, debutArv: null,
      schemaArv: null, observance: null, chargeVirale: null, dateChargeVirale: null, prophylaxieEnfant: null, debutProphylaxie: null,
      cotrimoxazoleEnfant: null, alimentation: null, pcrEnfant: null, datePcr: null, serologie18Mois: null, observations: null,
    };
    delete (this.ptmeFiche as Partial<{modifieLe: unknown; modifiePar: unknown}>).modifieLe;
    delete (this.ptmeFiche as Partial<{modifieLe: unknown; modifiePar: unknown}>).modifiePar;
    this.ouvrir('ptme');
  }

  get vihPositive(): boolean { return this.ptmeFiche?.statut === 'POSITIVE_CONNUE' || this.ptmeFiche?.statut === 'POSITIVE_DEPISTEE'; }

  enregistrerPtme(): void {
    const p = this.ptmeFiche;
    const fiche: FichePtme = {...p, schemaArv: p.schemaArv?.trim() || null, prophylaxieEnfant: p.prophylaxieEnfant?.trim() || null,
      observations: p.observations?.trim() || null};
    if (!this.vihPositive) Object.assign(fiche, {sousArv: false, debutArv: null, schemaArv: null, observance: null});
    this.executer(this.service.ptme(this.dossier!.id, fiche), 'Suivi PTME enregistré.', 'ptme');
  }

  // ------------------------------------------------------------ Accouchement

  ouvrirAccouchement(a?: VueAccouchement): void {
    this.pas = 0;
    this.etapesVues = new Set(a ? [0, 1, 2, 3, 4] : []);
    this.editionId = a?.id ?? null;
    if (a) {
      this.accouchement = {...a, survenuLe: this.local(a.survenuLe)!, debutTravail: this.local(a.debutTravail),
        ruptureMembranes: this.local(a.ruptureMembranes), complicationsCochees: [...a.complicationsCochees], enfants: []};
    } else {
      const maintenant = new Date();
      maintenant.setSeconds(0, 0);
      this.accouchement = {survenuLe: maintenant.toISOString().slice(0, 16), mode: 'VOIE_BASSE', presentation: 'CEPHALIQUE_SOMMET',
        debutTravail: null, ruptureMembranes: null, liquide: 'CLAIR', dilatationAdmission: null, partogramme: true, dureeTravail: null,
        dureeExpulsion: null, delivrance: 'DIRIGEE', uterotonique: 'OCYTOCINE', tractionCordon: true, massageUterin: true,
        clampageTardif: true, placentaComplet: true, revisionUterine: false, perteSanguine: null, perinee: 'INTACT', dechirureDegre: null,
        suture: null, indicationCesarienne: null, anesthesie: null, complicationsCochees: [], sulfateMagnesium: false, antibiotiques: false,
        transfusion: false, etatMere: 'BON', complications: null, accoucheur: null, qualification: 'SAGE_FEMME', sejourId: null,
        enfants: [this.enfantVide()]};
      this.reprendreSalleDeNaissance(this.accouchement, maintenant);
    }
    this.ouvrir('accouchement');
  }

  /**
   * Préremplit l'accouchement depuis l'admission et le partographe : début du travail, rupture, liquide, dilatation à l'entrée,
   * présentation, antibiotiques si rupture prolongée, prophylaxie ARV de l'enfant si la mère vit avec le VIH.
   */
  private reprendreSalleDeNaissance(f: FicheAccouchement, naissance: Date): void {
    const d = this.dossier!;
    const adm = d.admission;
    const vih = d.ptme?.statut === 'POSITIVE_CONNUE' || d.ptme?.statut === 'POSITIVE_DEPISTEE';
    if (vih) f.enfants.forEach(e => e.prophylaxieArv = true);
    if (!adm) return;
    const dernier = d.partographe.at(-1);
    f.debutTravail = this.local(adm.debutTravail ?? adm.phaseActiveLe);
    f.ruptureMembranes = this.local(adm.ruptureMembranes);
    f.dilatationAdmission = adm.dilatation;
    f.partogramme = d.partographe.length > 0;
    if (adm.presentation) f.presentation = adm.presentation;
    const liquide = dernier?.liquide;
    f.liquide = liquide?.startsWith('MECONIAL') ? 'MECONIAL' : liquide === 'SANGLANT' ? 'SANGLANT' : liquide === 'CLAIR' ? 'CLAIR' : adm.liquide ?? 'CLAIR';
    if (adm.ruptureMembranes && naissance.getTime() - Date.parse(adm.ruptureMembranes) >= 12 * 3_600_000) f.antibiotiques = true;
    if (d.partographe.some(s => s.ocytocine)) f.complications = 'Ocytocine pendant le travail (voir partographe).';
  }

  enfantVide(): FicheEnfant {
    return {sexe: null, issue: 'VIVANT', poids: null, taille: null, perimetreCranien: null, temperature: null, apgar1: null, apgar5: null,
      apgar10: null, reanimation: false, allaitementPrecoce: true, vitamineK: true, vaccinsNaissance: false, sechage: true, peauAPeau: true,
      soinsCordon: true, soinsYeux: true, bcg: false, polio0: false, hepatiteB0: false, prophylaxieArv: null, refere: false, malformation: null,
      observations: null, creerDossier: true, prenom: null};
  }

  ajouterEnfant(): void { if (this.accouchement.enfants.length < 4) this.accouchement.enfants = [...this.accouchement.enfants, this.enfantVide()]; }

  retirerEnfant(i: number): void { this.accouchement.enfants = this.accouchement.enfants.filter((_, j) => j !== i); }

  /** Âge gestationnel le jour de l'accouchement saisi (calcul côté écran, contrôlé par le serveur). */
  get ageAccouchement(): number | null { return this.accouchement?.survenuLe ? this.ageA(this.accouchement.survenuLe) : null; }

  /** Durée du travail calculée depuis le début du travail (minutes). */
  get dureeCalculee(): number | null {
    const a = this.accouchement;
    if (!a?.debutTravail || !a.survenuLe) return null;
    const m = Math.round((Date.parse(`${a.survenuLe}:00Z`) - Date.parse(`${a.debutTravail}:00Z`)) / 60_000);
    return m >= 0 ? m : null;
  }

  get gatpaComplete(): boolean {
    const a = this.accouchement;
    return !!a && a.mode !== 'CESARIENNE' && !!a.uterotonique && a.uterotonique !== 'AUCUN' && !!a.tractionCordon && !!a.massageUterin;
  }

  get seuilHemorragie(): number { return this.accouchement?.mode === 'CESARIENNE' ? 1000 : 500; }

  get accouchementValide(): boolean {
    const a = this.accouchement;
    if (!a || !a.mode || !a.survenuLe || (this.ageAccouchement ?? 0) < 22 * 7) return false;
    if (a.debutTravail && a.debutTravail > a.survenuLe) return false;
    return this.editionId !== null || (a.enfants.length > 0 && a.enfants.every(e => !!e.sexe));
  }

  enregistrerAccouchement(): void {
    if (!this.accouchementValide) return;
    const a = this.accouchement;
    const cesarienne = a.mode === 'CESARIENNE';
    // L'heure saisie est celle de Bamako (UTC+0).
    const fiche: FicheAccouchement = {...a, survenuLe: this.instant(a.survenuLe)!, debutTravail: this.instant(a.debutTravail),
      ruptureMembranes: this.instant(a.ruptureMembranes), dureeTravail: a.debutTravail ? null : a.dureeTravail,
      delivrance: cesarienne ? 'CESARIENNE' : a.delivrance, perinee: cesarienne ? null : a.perinee,
      dechirureDegre: !cesarienne && a.perinee?.startsWith('DECHIRURE') ? a.dechirureDegre : null,
      indicationCesarienne: cesarienne ? a.indicationCesarienne?.trim() || null : null, anesthesie: cesarienne ? a.anesthesie : null,
      complications: a.complications?.trim() || null, accoucheur: a.accoucheur?.trim() || null,
      enfants: a.enfants.map(e => this.nettoyerEnfant(e))};
    this.executer(this.editionId ? this.service.modifierAccouchement(this.editionId, fiche) : this.service.accoucher(this.dossier!.id, fiche),
      this.editionId ? 'Accouchement modifié.' : 'Accouchement enregistré.', 'accouchement');
  }

  ouvrirEnfant(e: Enfant): void {
    this.editionId = e.id;
    const {id: _id, rang: _rang, patientId, patient: _p, numeroDossier: _n, ...reste} = e;
    this.enfant = {...reste, creerDossier: !!patientId, prenom: null};
    this.ouvrir('enfant');
  }

  enregistrerEnfant(): void {
    if (!this.enfant.sexe) return;
    this.executer(this.service.modifierEnfant(this.editionId!, this.nettoyerEnfant(this.enfant)), 'Nouveau-né mis à jour.', 'accouchement');
  }

  private nettoyerEnfant(e: FicheEnfant): FicheEnfant {
    return {...e, prenom: e.prenom?.trim() || null, observations: e.observations?.trim() || null, malformation: e.malformation?.trim() || null,
      creerDossier: e.issue === 'VIVANT' && e.creerDossier};
  }

  // ------------------------------------------------------------ Suites de couches (6 heures)

  /** Minutes écoulées entre l'accouchement et la surveillance saisie. */
  get minutesSurveillance(): number | null {
    const a = this.dossier?.accouchement;
    if (!a || !this.surveillance?.faiteLe) return null;
    return Math.round((Date.parse(`${this.surveillance.faiteLe}:00Z`) - Date.parse(a.survenuLe)) / 60_000);
  }

  get dansLesSixHeures(): boolean { const m = this.minutesSurveillance; return m !== null && m >= 0 && m <= 360; }

  /** Heures restantes de la surveillance rapprochée (affichées tant que les 6 h ne sont pas écoulées). */
  get finSurveillance(): string | null {
    const a = this.dossier?.accouchement;
    return a ? new Date(Date.parse(a.survenuLe) + 6 * 3_600_000).toISOString() : null;
  }

  ouvrirSurveillance(s?: Surveillance): void {
    this.editionId = s?.id ?? null;
    if (s) {
      this.surveillance = {faiteLe: this.local(s.faiteLe)!, tensionSystolique: s.tensionSystolique, tensionDiastolique: s.tensionDiastolique,
        pouls: s.pouls, temperature: s.temperature, globe: s.globe, saignement: s.saignement, miction: s.miction, teteeEnfant: s.teteeEnfant,
        etatEnfant: s.etatEnfant, observations: s.observations};
    } else {
      const a = this.dossier!.accouchement!;
      const derniere = this.dossier!.surveillances.at(-1);
      const pas = (derniere?.minutesApres ?? -15) < 60 ? 15 : 30;
      const proposee = Math.min(Date.parse(a.survenuLe) + Math.min(360, (derniere?.minutesApres ?? 0) + (derniere ? pas : 15)) * 60_000, Date.now());
      this.surveillance = {faiteLe: new Date(proposee).toISOString().slice(0, 16), tensionSystolique: null, tensionDiastolique: null, pouls: null,
        temperature: null, globe: 'BIEN_FORME', saignement: 'NORMAL', miction: null, teteeEnfant: null, etatEnfant: null, observations: null};
    }
    this.ouvrir('surveillance');
  }

  enregistrerSurveillance(): void {
    const s = this.surveillance;
    if (!this.dansLesSixHeures || (s.tensionSystolique == null) !== (s.tensionDiastolique == null)) return;
    const fiche = {...s, faiteLe: this.instant(s.faiteLe)!, etatEnfant: s.etatEnfant?.trim() || null, observations: s.observations?.trim() || null};
    this.executer(this.editionId ? this.service.modifierSurveillance(this.editionId, fiche) : this.service.surveiller(this.dossier!.id, fiche),
      this.editionId ? 'Surveillance modifiée.' : 'Surveillance enregistrée.', 'suites');
  }

  supprimerSurveillance(s: Surveillance): void {
    this.confirmations.confirmer({titre: `Supprimer la surveillance de H+${this.duree(s.minutesApres)} ?`, texte: 'La ligne sera retirée.',
      bouton: 'Supprimer', danger: true, icone: 'delete'})
      .subscribe(ok => { if (ok) this.executer(this.service.supprimerSurveillance(s.id), 'Surveillance supprimée.', 'suites'); });
  }

  surveillanceDanger(s: FicheSurveillance | Surveillance): boolean {
    return (s.tensionSystolique ?? 120) >= 160 || (s.tensionSystolique ?? 120) < 90 || (s.tensionDiastolique ?? 80) >= 110
      || (s.pouls ?? 80) > 110 || (s.temperature ?? 37) >= 38 || s.globe === 'MOU' || s.saignement === 'TRES_ABONDANT';
  }

  // ------------------------------------------------------------ CPoN

  ouvrirCpon(c?: Cpon): void {
    this.editionId = c?.id ?? null;
    if (c) {
      const {id: _id, numero: _n, joursApres: _j, auteur: _a, ...reste} = c;
      this.cpon = {...reste};
    } else {
      this.cpon = {faiteLe: this.aujourdhui, tensionSystolique: null, tensionDiastolique: null, pouls: null, temperature: null, hemoglobine: null,
        involutionNormale: true, lochies: 'NORMALES', seins: 'NORMAUX', cicatrice: this.dossier?.accouchement?.mode === 'CESARIENNE' ? 'BONNE'
          : 'NON_CONCERNEE', signesDepression: false, allaitement: 'EXCLUSIF', ferDonne: true, vitamineA: false, planification: null,
        methodePf: null, poidsEnfant: null, temperatureEnfant: null, cordon: 'PROPRE', ictere: false, vaccinsEnfantAJour: true, etatEnfant: null,
        observations: null, prochainRendezVous: null};
    }
    this.ouvrir('cpon');
  }

  get joursCpon(): number | null {
    const fin = this.dossier?.finLe;
    if (!fin || !this.cpon.faiteLe) return null;
    return Math.round((Date.parse(`${this.cpon.faiteLe}T12:00:00Z`) - Date.parse(`${fin}T12:00:00Z`)) / 86_400_000);
  }

  enregistrerCpon(): void {
    const c = this.cpon;
    if ((c.tensionSystolique == null) !== (c.tensionDiastolique == null)) return;
    const fiche = {...c, planification: c.planification?.trim() || null, etatEnfant: c.etatEnfant?.trim() || null,
      observations: c.observations?.trim() || null};
    this.executer(this.editionId ? this.service.modifierCpon(this.editionId, fiche) : this.service.suites(this.dossier!.id, fiche),
      this.editionId ? 'CPoN modifiée.' : 'CPoN enregistrée.', 'cpon');
  }

  // ------------------------------------------------------------ Planification familiale

  ouvrirPf(p?: Pf): void {
    this.editionId = p?.id ?? null;
    this.pf = p ? {grossesseId: p.grossesseId, faiteLe: p.faiteLe, type: p.type, methode: p.methode, quantite: p.quantite, poids: p.poids,
      tensionSystolique: p.tensionSystolique, tensionDiastolique: p.tensionDiastolique, prochainRendezVous: p.prochainRendezVous,
      retraitPrevu: p.retraitPrevu, effetsSecondaires: p.effetsSecondaires, observations: p.observations}
      : {grossesseId: this.dossier!.id, faiteLe: this.aujourdhui, type: this.pfActives.length ? 'RENOUVELLEMENT' : 'PREMIERE',
        methode: this.pfActives.at(-1)?.methode ?? 'INJECTABLE_3_MOIS', quantite: null, poids: null, tensionSystolique: null,
        tensionDiastolique: null, prochainRendezVous: null, retraitPrevu: null, effetsSecondaires: null, observations: null};
    this.ouvrir('pf');
  }

  get examenValide(): boolean { return !!this.examen?.code && !!this.examen?.faitLe; }

  get enfantValide(): boolean { return !!this.enfant?.sexe; }

  get pfValide(): boolean { return !!this.pf?.type && !!this.pf?.methode && !!this.pf?.faiteLe; }

  get methodePf() { return this.ref?.methodesPf.find(m => m.code === this.pf?.methode); }

  enregistrerPf(): void {
    const p = this.pf;
    if (!p.type || !p.methode || !p.faiteLe) return;
    const fiche = {...p, effetsSecondaires: p.effetsSecondaires?.trim() || null, observations: p.observations?.trim() || null};
    const requete = this.editionId ? this.service.modifierPf(this.editionId, fiche) : this.service.consultationPf(this.dossier!.patientId, fiche);
    this.executerPf(requete, this.editionId ? 'Consultation PF modifiée.' : 'Consultation PF enregistrée.');
  }

  annulerPf(p: Pf): void {
    this.confirmations.motif({titre: `Annuler la consultation PF du ${p.faiteLe} ?`, bouton: 'Annuler la consultation', danger: true,
      icone: 'undo', texte: 'Elle reste visible, barrée, avec le motif.', motif: 'Motif de l’annulation'})
      .subscribe(motif => { if (motif?.trim()) this.executerPf(this.service.annulerPf(p.id, motif.trim()), 'Consultation PF annulée.'); });
  }

  private executerPf(requete: Observable<Pf[]>, message: string): void {
    if (this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    requete.subscribe({
      next: r => {
        if (estGardee(r)) { this.occupe = false; this.modale = null; this.onglet = 'pf'; this.confirmation = GARDEE; return; }
        this.service.dossier(this.dossier!.id).subscribe({next: d => {
          this.occupe = false; this.dossier = d; this.versionCaisse++; this.modale = null; this.onglet = 'pf'; this.confirmation = message;
        }, error: () => { this.occupe = false; this.modale = null; this.confirmation = message; }});
      },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'L’opération n’a pas pu être enregistrée.'); },
    });
  }

  // ------------------------------------------------------------ Grossesse

  ouvrirModification(): void { this.edition = ficheDe(this.dossier!); this.ouvrir('modifier'); }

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

  /** Antécédents cochés, regroupés par grand type. */
  get antecedentsGroupes(): {nom: string; libelles: string[]}[] {
    const groupes: {nom: string; libelles: string[]}[] = [];
    for (const code of this.dossier?.antecedentsCoches ?? []) {
      const c = this.ref?.antecedents.find(x => x.code === code);
      const nom = c?.groupe ?? 'Autres';
      let g = groupes.find(x => x.nom === nom);
      if (!g) groupes.push(g = {nom, libelles: []});
      g.libelles.push(c?.libelle ?? code);
    }
    return groupes;
  }

  // ------------------------------------------------------------ Outils

  ta(s: number | null | undefined, d: number | null | undefined): string { return s == null ? '—' : `${s}/${d}`; }

  taElevee(s: number | null | undefined, d: number | null | undefined): boolean { return s != null && (s >= 140 || (d ?? 0) >= 90); }

  oui(v: boolean | null | undefined): string { return v == null ? '—' : v ? 'Oui' : 'Non'; }

  duree(minutes: number | null | undefined): string {
    if (minutes == null) return '—';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
  }

  libelles(liste: Choix[] | undefined, codes: string[] | null | undefined): string {
    return (codes ?? []).map(c => libelle(liste, c)).join(', ') || '—';
  }

  fermer(): void { if (!this.occupe) this.modale = null; }

  /** « 2026-12-05T10:30:00Z » → « 2026-12-05T10:30 » (heure de Bamako, UTC+0). */
  private local(i: string | null | undefined): string | null { return i ? i.slice(0, 16) : null; }

  private instant(v: string | null | undefined): string | null { return v ? `${v.slice(0, 16)}:00Z` : null; }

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
        if (estGardee(d)) { this.modale = null; this.confirmation = GARDEE; return; }
        this.dossier = d; this.versionCaisse++;
        this.modale = null;
        if (onglet) this.onglet = onglet;
        this.confirmation = message;
      },
      error: e => { this.occupe = false; this.erreur = messageErreur(e, 'L’opération n’a pas pu être enregistrée.'); },
    });
  }
}
