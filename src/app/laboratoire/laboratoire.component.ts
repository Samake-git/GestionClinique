import { CommonModule } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, OnInit, viewChild, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ModaleComponent } from '../shared/modale.component';
import { catchError, concatMap, finalize, forkJoin, from, map, Observable, of, switchMap, toArray } from 'rxjs';
import { CatalogueReferenceComponent } from './catalogue-reference.component';
import { OrganisationLaboComponent } from './organisation-labo.component';
import { PrescriptionLaboComponent } from './prescription-labo.component';
import { TypeAnalyse } from '../interfaces/type-analyse.model';
import { AuthService } from '../service/auth.service';
import { ActionLabo, Anteriorite, classements, completerReference, parametreConnu, ContexteSaisie, DemandeAnalyse, DictionnaireLabo, duree, EtapeAnalyse, LaboratoireService, libelleReference, libellesJournal, MesureLaboratoire, Prescription, ReferenceLaboratoire, TableauDelais, valeursPossibles, variation, FileLabo } from '../service/laboratoire.service';
import { TypeAnalyseService } from '../service/type-analyse.service';
import { AppareilDisponible, etatsControle, QualiteLaboService } from '../service/qualite-labo.service';
import { ServerPagesComponent } from '../shared/server-pages.component';
import { GuideComponent } from '../shared/guide.component';

type EtapeSuivi = 'regle' | 'prelever' | 'reception' | 'saisie' | 'validation' | 'remise';
/** Ordre du laboratoire : règlement, prélèvement, réception, saisie, validation, remise du compte rendu. */
const ETAPES_SUIVI: {cle: EtapeSuivi; libelle: string; court: string; consigne: string}[] = [
  {cle: 'regle', libelle: 'Règlement à la caisse', court: 'À régler', consigne: 'Hors urgence, l’analyse se règle avant le prélèvement.'},
  {cle: 'prelever', libelle: 'Prélèvement', court: 'À prélever', consigne: 'Prélevez le patient, vérifiez la nature de l’échantillon, puis passez à la suite.'},
  {cle: 'reception', libelle: 'Réception de l’échantillon', court: 'À réceptionner', consigne: 'Contrôlez le tube (identité, volume, aspect) : acceptez-le ou refusez-le.'},
  {cle: 'saisie', libelle: 'Saisie des résultats', court: 'À saisir', consigne: 'Passez l’échantillon sur l’appareil et saisissez les résultats.'},
  {cle: 'validation', libelle: 'Validation biologique', court: 'À valider', consigne: 'Le biologiste relit les résultats et publie le compte rendu.'},
  {cle: 'remise', libelle: 'Compte rendu', court: 'Publié', consigne: 'Résultat validé : imprimez le compte rendu pour le patient ou le médecin.'},
];

@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, RouterLink, MatIconModule, ServerPagesComponent, ModaleComponent, CatalogueReferenceComponent,
    PrescriptionLaboComponent, OrganisationLaboComponent],
  templateUrl: './laboratoire.component.html',
  styleUrl: './laboratoire.component.css',
})
export class LaboratoireComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly labo = inject(LaboratoireService);
  private readonly types = inject(TypeAnalyseService);
  private readonly qualite = inject(QualiteLaboService);
  readonly etatsControle = etatsControle;
  appareilsSaisie: AppareilDisponible[] = [];
  appareilSaisie: number | null = null;
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly ficheElement = viewChild<ElementRef<HTMLElement>>('ficheElement');
  readonly etapes: Record<EtapeAnalyse, string> = {
    DEMANDEE: 'À prélever', PRELEVEE: 'Prélevée', A_VALIDER: 'À valider',
    VALIDEE: 'Publié', ANNULEE: 'Annulée',
  };
  readonly classements = classements;
  readonly libelleReference = libelleReference;
  readonly libellesJournal = libellesJournal;
  readonly valeursPossibles = valeursPossibles;
  contexteSaisie: ContexteSaisie | null = null;
  anteriorites = new Map<string, Anteriorite>();
  catalogueReferenceOuvert = false;
  organisationOuverte = false;
  urgentes = false;
  tableauDelais: TableauDelais | null = null;
  retardsOuverts = false;
  readonly duree = duree;
  consultation?: number;
  etape: EtapeAnalyse | '' = '';
  /** Liste de travail de la paillasse (réception ou saisie), choisie depuis le parcours ou le menu. */
  file: FileLabo | '' = '';
  /** Code du bilan à proposer à l’ouverture de « Nouvelle demande » (prescription depuis la maternité). */
  bilanPropose: string | null = null;
  page = 0;
  suite = false;
  demandes: DemandeAnalyse[] = [];
  catalogue: TypeAnalyse[] = [];
  typeId: number | null = null;
  typeReferenceId: number | null = null;
  references: ReferenceLaboratoire[] = [];
  apercuReferences: ReferenceLaboratoire[] = [];
  nomFichierReferences = '';
  mesures: MesureLaboratoire[] = [];
  choixReferences = new Map<MesureLaboratoire, ReferenceLaboratoire[]>();
  aChoisir = new Set<MesureLaboratoire>();
  indicesReferences = new Map<MesureLaboratoire, string>();
  codeEchantillon = '';
  natureEchantillon = '';
  communication = '';
  conclusion = '';
  relu = false;
  private saisieExaminee?: string | null;
  private versionExaminee?: number;
  referencesOccupees = false;
  referencesChargees = false;
  messageReferences = '';
  erreurReferences = '';
  saisieEnChargement = false;
  erreurSaisie = '';
  erreurClassement = '';
  classementEnCours = false;
  classementSimule?: MesureLaboratoire[];
  selection?: DemandeAnalyse;
  action: 'saisir' | 'annuler' | 'prelever' | 'refuser' | 'retour' | 'valider' | 'rectifier' | null = null;
  texte = '';
  valeurLibre = '';
  chargement = false;
  suivisEnAttente = 0;
  envoi = false;
  erreur = '';
  confirmation = '';
  dictionnaire: DictionnaireLabo | null = null;
  serieOuverte = false;
  serieChargement = false;
  serieEnvoi = false;
  serie: DemandeAnalyse[] = [];
  serieChoix = new Set<number>();
  serieErreurs: string[] = [];
  serieRelu = false;
  /** Filtre instantané sur la page affichée (patient, examen, médecin, nº). */
  filtreTexte = '';

  /** Les urgences d'abord, puis l'ordre du serveur (le plus récent d'abord) ; filtrées par la saisie. */
  get demandesAffichees(): DemandeAnalyse[] {
    const t = this.filtreTexte.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const liste = t ? this.demandes.filter(d => `${d.patient} ${d.examen} ${d.prescripteur ?? ''} ${d.id} ${d.bilan ?? ''} ${d.codeEchantillon ?? ''}`
      .toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(t)) : this.demandes;
    const poids = (d: DemandeAnalyse) => (d.etape === 'VALIDEE' || d.etape === 'ANNULEE' ? 4 : 0) + (d.priorite === 'URGENT' ? 0 : 2) - (d.enRetard ? 1 : 0);
    return [...liste].sort((a, b) => poids(a) - poids(b));
  }

  /** Les six étapes d'une analyse, dans l'ordre du laboratoire. */
  suivi(f: DemandeAnalyse): {cle: EtapeSuivi; libelle: string; etat: 'fait' | 'actuelle' | 'avenir' | 'annulee'; quand?: string | null; note?: string}[] {
    const rang = this.rangEtape(f);
    const quand: Partial<Record<EtapeSuivi, string | null | undefined>> = {
      prelever: f.preleveLe, reception: f.recuLe, saisie: f.saisiLe, validation: f.etape === 'VALIDEE' ? f.termineLe : null,
    };
    return ETAPES_SUIVI.map((e, i) => ({
      cle: e.cle, libelle: e.libelle, quand: quand[e.cle] ?? null,
      note: e.cle === 'regle' && f.regle === false && f.priorite === 'URGENT' ? 'urgence, à régulariser' : undefined,
      etat: f.etape === 'ANNULEE' ? (i + 1 < rang ? 'fait' : 'annulee') : i + 1 < rang ? 'fait' : i + 1 === rang ? 'actuelle' : 'avenir',
    }));
  }

  /** Rang (1 à 6) de l'étape en cours ; 7 quand tout est terminé. */
  rangEtape(f: DemandeAnalyse): number {
    switch (f.etape) {
      case 'DEMANDEE': return f.regle === false && f.priorite !== 'URGENT' ? 1 : 2;
      case 'PRELEVEE': return f.codeEchantillon && !f.recuLe ? 3 : 4;
      case 'A_VALIDER': return 5;
      case 'VALIDEE': return 6;
      default: return f.preleveLe ? (f.recuLe ? (f.saisiLe ? 5 : 4) : 3) : 2;
    }
  }

  etapeActuelle(f: DemandeAnalyse): {cle: EtapeSuivi; libelle: string; consigne: string; rang: number} | null {
    if (f.etape === 'ANNULEE') return null;
    const rang = this.rangEtape(f);
    const e = ETAPES_SUIVI[rang - 1];
    return e ? {...e, rang} : null;
  }

  etatCourt(d: DemandeAnalyse): {cle: string; libelle: string} {
    if (d.etape === 'ANNULEE') return {cle: 'annulee', libelle: 'Annulée'};
    const e = ETAPES_SUIVI[this.rangEtape(d) - 1];
    return {cle: e.cle, libelle: e.court};
  }

  /** Rang de la demande ouverte dans la liste affichée. */
  positionFiche(f: DemandeAnalyse): {rang: number; total: number} | null {
    const liste = this.demandesAffichees;
    const i = liste.findIndex(d => d.id === f.id);
    return i < 0 ? null : {rang: i + 1, total: liste.length};
  }

  /** Demande précédente dans la liste affichée (toutes, pour pouvoir revenir en arrière). */
  demandePrecedente(f: DemandeAnalyse): DemandeAnalyse | null {
    const liste = this.demandesAffichees;
    const i = liste.findIndex(d => d.id === f.id);
    return i > 0 ? liste[i - 1] : null;
  }

  /** Ferme le suivi ; la liste derrière est rafraîchie. */
  fermerFiche(): void {
    if (this.envoi) return;
    this.selection = undefined;
    this.confirmation = '';
    this.etiquettesAImprimer = [];
    if (this.route.snapshot.queryParamMap.get('demande'))
      void this.router.navigate([], {relativeTo: this.route, queryParams: {demande: null}, queryParamsHandling: 'merge', replaceUrl: true});
  }

  /** Prochaine demande à traiter dans la liste (même ordre que l'affichage), pour enchaîner sans chercher. */
  demandeSuivante(f: DemandeAnalyse): DemandeAnalyse | null {
    // D'abord la prochaine analyse encore à faire après celle-ci, sinon la première restée à faire.
    const liste = this.demandesAffichees;
    const i = liste.findIndex(d => d.id === f.id);
    const aFaire = (d: DemandeAnalyse) => d.id !== f.id && d.etape !== 'VALIDEE' && d.etape !== 'ANNULEE';
    return liste.slice(i + 1).find(aFaire) ?? liste.find(aFaire) ?? null;
  }

  ngOnInit(): void {
    this.labo.dictionnaire().subscribe({next: dictionnaire => this.dictionnaire = dictionnaire, error: () => this.dictionnaire = null});
    const parametre = this.route.snapshot.paramMap.get('consultationId');
    if (parametre !== null) {
      const id = Number(parametre);
      if (!Number.isSafeInteger(id) || id <= 0) {
        this.erreur = 'Numéro de consultation invalide.';
        return;
      }
      this.consultation = id;
    }
    this.chargerTypes();
    // Hors consultation, la liste se charge à la lecture des paramètres d'URL (étape du parcours) : un seul appel.
    if (this.consultation) this.charger();
    if (!this.consultation) {
      this.chargerSuivis();
      this.chargerDelais();
    }
    // Les outils du biologiste s’ouvrent aussi depuis le sous-menu « Laboratoire » (?outil=…),
    // et les listes de travail de la paillasse depuis le parcours (?etape=…, ?file=…).
    if (!this.consultation) {
      let premiereLecture = true;
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(parametres => {
        const etape = parametres.get('etape');
        const file = parametres.get('file');
        const suivant: EtapeAnalyse | '' = etape && etape in this.etapes ? etape as EtapeAnalyse : '';
        const fileSuivante: FileLabo | '' = file === 'reception' || file === 'saisie' ? file : '';
        if (parametres.get('urgentes') && premiereLecture) { this.urgentes = true; premiereLecture = false; this.etape = ''; this.file = ''; this.charger(0); return; }
        if (premiereLecture || suivant !== this.etape || fileSuivante !== this.file) {
          premiereLecture = false;
          this.etape = suivant;
          this.file = fileSuivante;
          this.urgentes = false;
          this.selection = undefined;
          this.charger(0);
        }
        this.ouvrirOutil(parametres.get('outil'));
      });
    } else if (this.route.snapshot.queryParamMap.get('prescrire')) {
      // Prescription ouverte depuis un autre service (maternité) : la fenêtre s’ouvre avec le bilan proposé.
      this.bilanPropose = this.route.snapshot.queryParamMap.get('prescrire');
      if (this.auth.hasPermission('LABORATOIRE.CREATE')) this.ouvrirDemande();
    }
    const demande = Number(this.route.snapshot.queryParamMap.get('demande'));
    if (demande > 0 && Number.isSafeInteger(demande)) {
      this.labo.fiche(demande).subscribe({
        next: fiche => this.ouvrirFiche(fiche),
        error: () => this.erreur = 'Impossible de retrouver la demande.',
      });
    }
  }

  /** Étape du parcours de la paillasse (lien du bandeau ou du menu). */
  filtrerEtape(etape: EtapeAnalyse | ''): void {
    void this.router.navigate([], {relativeTo: this.route, queryParams: {etape: etape || null, file: null}});
  }

  get etapeParcours(): string {
    if (this.file) return this.file;
    return this.etape === 'DEMANDEE' ? 'prelever' : this.etape === 'A_VALIDER' ? 'valider' : '';
  }

  /** Médecin qui demande sans travailler à la paillasse : il ne voit le résultat qu'une fois validé et payé. */
  get prescripteurSeul(): boolean {
    return !this.auth.isUserAdmin() && !this.auth.hasPermission('LABORATOIRE.UPDATE') && !this.auth.hasPermission('LABORATOIRE.VALIDER');
  }

  get peutPublier(): boolean {
    return this.auth.getUserRole()?.nom === 'LABORANTIN' && this.auth.hasPermission('LABORATOIRE.VALIDER');
  }

  private ouvrirOutil(outil: string | null): void {
    if (!outil || !this.auth.hasPermission('LABORATOIRE.VALIDER')) return;
    if (outil === 'serie') this.ouvrirSerie();
    else if (outil === 'bilans') this.organisationOuverte = true;
    else if (outil === 'references') this.ouvrirCatalogue();
    else if (outil === 'catalogue') this.catalogueReferenceOuvert = true;
    else return;
    // L'outil est ouvert : on retire « ?outil » pour qu'un nouveau clic dans le menu le rouvre.
    void this.router.navigate([], {relativeTo: this.route, queryParams: {outil: null}, queryParamsHandling: 'merge', replaceUrl: true});
  }

  chargerTypes(): void {
    if (this.consultation ? this.auth.hasPermission('LABORATOIRE.CREATE') : this.auth.hasPermission('LABORATOIRE.VALIDER')) {
      this.types.getAllTypeAnalyses().subscribe({
        next: catalogue => this.catalogue = catalogue,
        error: () => this.erreur = 'Impossible de charger les types d’analyse.',
      });
    }
  }

  chargerDelais(): void {
    if (this.consultation) return;
    this.labo.delais().subscribe({next: tableau => this.tableauDelais = tableau, error: () => this.tableauDelais = null});
  }

  /** Après la prescription : confirmation, et mention des examens déjà en cours non prescrits à nouveau. */
  prescrit(prescription: Prescription): void {
    this.demandeOuverte = false;
    const creees = prescription.creees.length;
    this.confirmation = (creees ? `${creees} examen(s) prescrit(s).` : 'Aucun nouvel examen prescrit.')
      + (prescription.ignorees.length ? ` Déjà en cours, non prescrit(s) à nouveau : ${prescription.ignorees.join(', ')}.` : '');
    if (creees) this.choisir(prescription.creees[0]);
    this.charger(0);
  }

  changerPriorite(fiche: DemandeAnalyse): void {
    this.enregistrer(this.labo.changerPriorite(fiche.id, fiche.priorite === 'URGENT' ? 'ROUTINE' : 'URGENT'),
      fiche.priorite === 'URGENT' ? 'Demande repassée en routine.' : 'Demande passée en urgence.');
  }

  /** Prélève en une fois tous les examens à prélever de la même demande, puis ouvre leurs étiquettes. */
  preleverTout(fiche: DemandeAnalyse): void {
    if (this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.labo.lister(0, fiche.consultationId).pipe(
      map(({items}) => items.filter(d => d.etape === 'DEMANDEE').map(d => d.id).sort((a, b) => a - b)),
      switchMap(ids => this.labo.prelevementGroupe(ids.length ? ids : [fiche.id]).pipe(map(etiquettes => ({ids, etiquettes})))),
      finalize(() => this.envoi = false),
    ).subscribe({
      next: ({ids}) => {
        const tous = ids.length ? ids : [fiche.id];
        this.etiquettesAImprimer = tous;
        this.confirmation = `${tous.length} examen(s) prélevé(s). Étape suivante : réception de l’échantillon.`;
        this.labo.fiche(fiche.id).subscribe({next: f => this.choisir(f)});
        this.charger();
        this.chargerDelais();
      },
      error: erreur => this.erreur = erreur.error?.detail || 'Impossible d’enregistrer le prélèvement.',
    });
  }

  /** Étiquettes du dernier prélèvement groupé, à imprimer sans quitter le suivi. */
  etiquettesAImprimer: number[] = [];

  imprimerEtiquette(fiche: DemandeAnalyse): void {
    this.router.navigate(['/laboratoire/etiquettes'], {queryParams: {ids: fiche.id}});
  }

  filtrerUrgentes(): void {
    this.page = 0;
    this.selection = undefined;
    if (this.urgentes) this.etape = '';
    this.charger();
  }

  private chargerSuivis(): void {
    this.labo.totalSuivisCritiques().subscribe({
      next: total => this.suivisEnAttente = total,
      error: () => this.suivisEnAttente = 0,
    });
  }

  private requete = 0;

  charger(page = this.page): void {
    const numero = ++this.requete;
    this.chargement = true;
    this.erreur = '';
    this.labo.lister(page, this.consultation, this.etape || undefined, this.urgentes && !this.consultation, this.file || undefined)
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({items, suite}) => {
          if (numero !== this.requete) return; // réponse d'un filtre déjà remplacé
          this.page = page;
          this.suite = suite;
          this.demandes = items;
          const actualisee = items.find(demande => demande.id === this.selection?.id);
          if (actualisee) this.selection = actualisee;
        },
        error: () => this.erreur = 'Impossible de charger les demandes.',
      });
  }

  demander(): void {
    if (!this.consultation || !this.typeId || this.envoi) return;
    this.enregistrer(this.labo.demander(this.consultation, this.typeId), 'Demande enregistrée.');
  }

  choisir(demande: DemandeAnalyse): void {
    if (this.selection?.id !== demande.id) this.etiquettesAImprimer = [];
    this.selection = demande;
    this.action = null;
    this.texte = '';
    this.communication = '';
    this.conclusion = '';
    this.relu = false;
    this.valeurLibre = '';
    this.codeEchantillon = '';
    this.natureEchantillon = demande.etape === 'DEMANDEE' ? demande.echantillonAttendu ?? '' : '';
    this.reinitialiserClassement();
  }

  codeScanne = '';
  scanMessage = '';

  /** Ouvre la fiche du tube scanné : l'identification passe par le code-barres, jamais par une saisie du nom. */
  scanner(): void {
    const code = this.codeScanne.trim();
    if (!code) return;
    this.labo.tube(code).subscribe({
      next: examens => {
        const fiche = examens.find(e => e.etape !== 'VALIDEE') ?? examens[0];
        this.scanMessage = `Tube ${code} · ${fiche.patient} · ${examens.length} examen(s)`;
        this.codeScanne = '';
        this.ouvrirFiche(fiche);
      },
      error: erreur => this.scanMessage = erreur.error?.detail || 'Code inconnu : vérifiez l’étiquette.',
    });
  }

  ouvrirFiche(demande: DemandeAnalyse): void {
    if (this.selection?.id !== demande.id) { this.confirmation = ''; this.erreur = ''; }
    this.choisir(demande);
    afterNextRender(() => this.ficheElement()?.nativeElement.focus(), {injector: this.injector});
  }

  executer(action: ActionLabo): void {
    if (!this.selection || this.envoi) return;
    const securiserPublication = action === 'valider' || action === 'rectifier';
    if (securiserPublication && !this.relu) return;
    if ((action === 'saisir' || action === 'rectifier') && !this.mesuresValides) return;
    const options: Record<ActionLabo, object> = {
      prelever: {code: this.codeEchantillon, nature: this.natureEchantillon},
      reception: {accepte: this.action !== 'refuser', motif: this.texte},
      saisir: {mesures: this.mesures, appareilId: this.appareilSaisie},
      annuler: {texte: this.texte},
      retour: {motif: this.texte, saisiLe: this.saisieExaminee},
      valider: {saisiLe: this.saisieExaminee, communication: this.communication, conclusion: this.conclusion},
      rectifier: {revision: this.versionExaminee, mesures: this.mesures, texte: this.valeurLibre,
        motif: this.texte, communication: this.communication, conclusion: this.conclusion},
    };
    const fiche = this.selection;
    // Réception par tube : tous les examens qui partagent ce code d’échantillon sont acceptés ou refusés ensemble.
    const requete = action === 'reception' && fiche.codeEchantillon
      ? this.labo.recevoirTube(fiche.codeEchantillon, this.action !== 'refuser', this.texte)
        .pipe(map(demandes => demandes.find(d => d.id === fiche.id) ?? demandes[0]))
      : this.labo.enregistrer(fiche.id, action, options[action]);
    const refus = action === 'reception' && this.action === 'refuser';
    const messages: Record<ActionLabo, string> = {
      prelever: 'Prélèvement enregistré. Étape suivante : réception de l’échantillon.',
      reception: refus ? 'Échantillon refusé : un nouveau prélèvement est à faire.' : 'Échantillon accepté. Étape suivante : saisie des résultats.',
      saisir: 'Résultats transmis. Étape suivante : validation biologique.',
      annuler: 'Demande annulée.',
      retour: 'Résultats renvoyés pour correction.',
      valider: 'Compte rendu publié. Il ne reste qu’à l’imprimer.',
      rectifier: 'Rectificatif publié.',
    };
    this.enregistrer(requete, messages[action]);
  }

  ouvrirSaisie(fiche: DemandeAnalyse, action: 'saisir' | 'rectifier' = 'saisir'): void {
    this.action = action;
    this.versionExaminee = fiche.versionRapport;
    this.texte = '';
    this.communication = '';
    this.conclusion = '';
    this.relu = false;
    this.valeurLibre = fiche.resultat ?? '';
    this.mesures = [];
    this.reinitialiserClassement();
    this.choixReferences.clear();
    this.aChoisir.clear();
    this.indicesReferences.clear();
    this.erreurSaisie = '';
    this.contexteSaisie = null;
    this.anteriorites.clear();
    this.appareilsSaisie = [];
    this.appareilSaisie = null;
    this.saisieEnChargement = true;
    forkJoin({
      appareils: action === 'saisir' ? this.qualite.disponibles(fiche.typeId).pipe(catchError(() => of([]))) : of([]),
      references: this.labo.references(fiche.typeId),
      contexte: this.labo.contexte(fiche.id).pipe(catchError(() => of(null))),
      publication: action === 'rectifier' && fiche.versionRapport ? this.labo.rapport(fiche.id, fiche.versionRapport) : of(null),
    }).pipe(finalize(() => this.saisieEnChargement = false)).subscribe({
      next: ({appareils, references, contexte, publication}) => {
        if (this.selection?.id !== fiche.id || this.action !== action) return;
        // Appareil proposé : celui déjà utilisé, sinon le premier disponible dont le contrôle est conforme.
        this.appareilsSaisie = appareils;
        const libres = appareils.filter(a => !a.bloque);
        this.appareilSaisie = libres.find(a => a.id === fiche.appareilId)?.id
          ?? (libres.find(a => a.etatControle === 'CONFORME' || a.etatControle === 'ALERTE') ?? libres[0])?.id ?? null;
        this.conclusion = publication?.rapport.conclusion ?? '';
        this.contexteSaisie = contexte;
        this.anteriorites = new Map((contexte?.anteriorites ?? []).map(a => [this.cle({parametre: a.parametre} as ReferenceLaboratoire), a]));
        // Norme choisie par le serveur selon le sexe, l’âge et la grossesse de la patiente ou du patient.
        const normes = new Map((contexte?.normes ?? []).map(reference => [this.cle(reference), reference]));
        const groupes = new Map<string, ReferenceLaboratoire[]>();
        for (const reference of references) {
          const cle = this.cle(reference);
          groupes.set(cle, [...(groupes.get(cle) ?? []), reference]);
        }
        for (const mesure of fiche.mesures ?? []) {
          const cle = this.cle(mesure.reference);
          if (mesure.reference.calcul) {
            groupes.delete(cle);
            continue;
          }
          const choix = groupes.get(cle) ?? [];
          const copie = {...mesure, reference: {...mesure.reference}};
          this.mesures.push(copie);
          this.choixReferences.set(copie, [copie.reference, ...choix.filter(r => JSON.stringify(r) !== JSON.stringify(mesure.reference))]);
          groupes.delete(cle);
        }
        if (action === 'saisir') {
          for (const choix of groupes.values()) {
            if (choix.every(reference => reference.calcul)) continue;
            const preferee = normes.get(this.cle(choix[0]));
            const indice = preferee ? choix.findIndex(r => JSON.stringify(r) === JSON.stringify(preferee)) : -1;
            const mesure = {reference: {...choix[Math.max(indice, 0)]}, valeur: '', commentaire: ''};
            this.mesures.push(mesure);
            this.choixReferences.set(mesure, choix);
            if (indice >= 0) this.indicesReferences.set(mesure, String(indice));
            else if (choix.length > 1) this.aChoisir.add(mesure);
          }
        }
        if (!this.mesures.length && (action !== 'rectifier' || !fiche.resultat)) this.ajouterMesure();
      },
      error: () => {
        if (this.selection?.id === fiche.id && this.action === action) {
          this.erreurSaisie = 'Impossible de charger les références de cet examen.';
        }
      },
    });
  }

  get mesuresValides(): boolean {
    return !this.saisieEnChargement && !this.erreurSaisie && (this.mesures.length > 0
      ? this.mesures.every(mesure => mesure.reference.parametre.trim() && mesure.valeur.trim() && !this.aChoisir.has(mesure))
      : this.action === 'rectifier' && !!this.valeurLibre.trim());
  }

  appliquerReference(mesure: MesureLaboratoire, indice: string): void {
    const reference = this.choixReferences.get(mesure)?.[Number(indice)];
    if (indice === '' || !reference) {
      this.aChoisir.add(mesure);
      this.indicesReferences.delete(mesure);
      return;
    }
    mesure.reference = {...reference};
    this.indicesReferences.set(mesure, indice);
    this.aChoisir.delete(mesure);
  }

  anteriorite(mesure: MesureLaboratoire): Anteriorite | undefined {
    return this.anteriorites.get(this.cle(mesure.reference));
  }

  ecart(mesure: MesureLaboratoire): number | null {
    return variation(mesure.valeur, mesure.reference.unite, this.anteriorite(mesure));
  }

  ecartImportant(mesure: MesureLaboratoire): boolean {
    const ecart = this.ecart(mesure);
    return ecart !== null && !!mesure.reference.delta && Math.abs(ecart) > Number(mesure.reference.delta);
  }

  /** Paramètres calculés par le serveur (VGM, DFG…), renvoyés après les mesures saisies. */
  get valeursCalculees(): MesureLaboratoire[] {
    return this.classementSimule?.slice(this.mesures.length) ?? [];
  }

  critique(fiche: DemandeAnalyse): boolean {
    return fiche.mesures?.some(m => m.classement === 'CRITIQUE_BAS' || m.classement === 'CRITIQUE_HAUT');
  }

  ouvrirAction(action: typeof this.action): void {
    this.action = action;
    this.saisieExaminee = this.selection?.saisiLe;
    if (action === 'prelever' && this.selection) {
      this.natureEchantillon = this.catalogue.find(type => type.id === this.selection?.typeId)?.echantillon ?? '';
    }
    this.texte = '';
    this.relu = false;
    this.communication = '';
    this.conclusion = '';
  }

  private cle(reference: ReferenceLaboratoire): string {
    return reference.parametre.trim().toLocaleLowerCase('fr');
  }

  ajouterMesure(): void {
    this.mesures.push({reference: this.referenceVide(), valeur: '', commentaire: ''});
    this.reinitialiserClassement();
  }

  /** Paramètre reconnu : unité, type de résultat, valeurs possibles et norme générale sont proposés automatiquement. */
  completerParametre(reference: ReferenceLaboratoire): void {
    if (completerReference(reference, this.dictionnaire, this.contexteSaisie)) this.reinitialiserClassement();
  }

  /** Éditeur des références : un paramètre aux normes multiples (âge, sexe, grossesse) reçoit toutes celles du catalogue. */
  completerLigne(reference: ReferenceLaboratoire): void {
    const connu = parametreConnu(this.dictionnaire, reference.parametre);
    const vide = !reference.typeReference && !reference.norme && !reference.borneBasse && !reference.borneHaute;
    const index = this.references.indexOf(reference);
    if (connu && vide && !connu.typeReference && connu.references.length > 1 && index >= 0) {
      this.references.splice(index, 1, ...connu.references.map(norme => ({...norme})));
      this.messageReferences = `${connu.references.length} normes du catalogue ajoutées pour « ${connu.parametre} » (selon l’âge, le sexe ou la grossesse). Retirez celles que votre laboratoire n’utilise pas.`;
      return;
    }
    completerReference(reference, this.dictionnaire);
  }

  /** Demandes à valider dont toutes les mesures sont dans la référence : le biologiste peut les publier en une fois. */
  ouvrirSerie(): void {
    if (!this.peutPublier) return;
    this.serieOuverte = true;
    this.serieChargement = true;
    this.serieErreurs = [];
    this.serieRelu = false;
    this.serie = [];
    this.serieChoix.clear();
    from([0, 1, 2, 3, 4]).pipe(
      concatMap(page => this.labo.lister(page, undefined, 'A_VALIDER')),
      toArray(), finalize(() => this.serieChargement = false),
    ).subscribe({
      next: pages => {
        const vues = new Map<number, DemandeAnalyse>();
        for (const {items} of pages) for (const fiche of items) vues.set(fiche.id, fiche);
        this.serie = [...vues.values()].filter(fiche => this.normale(fiche));
        this.serie.forEach(fiche => this.serieChoix.add(fiche.id));
      },
      error: () => this.serieErreurs = ['Impossible de charger les résultats à valider.'],
    });
  }

  normale(fiche: DemandeAnalyse): boolean {
    return fiche.etape === 'A_VALIDER' && !!fiche.mesures?.length && fiche.mesures.every(m => m.classement === 'DANS_REFERENCE');
  }

  basculerSerie(id: number, coche: boolean): void {
    if (coche) this.serieChoix.add(id); else this.serieChoix.delete(id);
  }

  validerSerie(): void {
    const choisies = this.serie.filter(fiche => this.serieChoix.has(fiche.id));
    if (!this.peutPublier || !choisies.length || !this.serieRelu || this.serieEnvoi) return;
    this.serieEnvoi = true;
    this.serieErreurs = [];
    from(choisies).pipe(
      concatMap(fiche => this.labo.enregistrer(fiche.id, 'valider', {saisiLe: fiche.saisiLe, communication: '', conclusion: ''}).pipe(
        map(() => null),
        catchError(erreur => of(`${fiche.examen} · ${fiche.patient} : ${erreur.error?.detail || 'validation impossible'}`)))),
      toArray(), finalize(() => this.serieEnvoi = false),
    ).subscribe(resultats => {
      this.serieErreurs = resultats.filter((r): r is string => !!r);
      const publiees = choisies.length - this.serieErreurs.length;
      this.confirmation = publiees ? `${publiees} compte(s) rendu(s) publié(s) en série.` : '';
      if (!this.serieErreurs.length) this.serieOuverte = false;
      else this.serie = this.serie.filter(fiche => this.serieErreurs.some(e => e.startsWith(`${fiche.examen} · ${fiche.patient} :`)));
      this.serieChoix = new Set(this.serie.map(fiche => fiche.id));
      this.serieRelu = false;
      this.charger();
      this.chargerDelais();
    });
  }

  reinitialiserClassement(): void {
    this.classementSimule = undefined;
    this.erreurClassement = '';
  }

  verifierClassement(fiche: DemandeAnalyse): void {
    if (!this.mesuresValides || this.classementEnCours || this.envoi) return;
    this.reinitialiserClassement();
    this.classementEnCours = true;
    const action = this.action;
    this.labo.classer(fiche.id, this.mesures, action === 'rectifier' ? this.versionExaminee : undefined)
      .pipe(finalize(() => this.classementEnCours = false)).subscribe({
        next: mesures => {
          if (this.selection?.id === fiche.id && this.action === action) this.classementSimule = mesures;
        },
        error: erreur => this.erreurClassement = erreur.error?.detail || 'Impossible de vérifier le classement.',
      });
  }

  chargerReferences(id: number | null): void {
    this.references = [];
    this.annulerImport();
    this.referencesChargees = false;
    this.messageReferences = '';
    this.erreurReferences = '';
    if (id === null) return;
    this.referencesOccupees = true;
    this.labo.references(id).pipe(finalize(() => this.referencesOccupees = false)).subscribe({
      next: references => {
        this.references = references;
        this.referencesChargees = true;
      },
      error: () => this.erreurReferences = 'Impossible de charger les références. Réessayez.',
    });
  }

  catalogueOuvert = false;
  demandeOuverte = false;

  ouvrirCatalogue(): void { this.catalogueOuvert = true; }
  fermerCatalogue(): void { if (!this.referencesOccupees) this.catalogueOuvert = false; }

  ouvrirDemande(): void {
    this.typeId = null;
    this.erreur = '';
    this.demandeOuverte = true;
  }
  fermerDemande(): void { if (!this.envoi) this.demandeOuverte = false; }

  /** Ferme la fenêtre d'action en cours (prélèvement, saisie, validation, motif), sauf pendant un envoi. */
  fermerAction(): void {
    if (this.envoi || this.classementEnCours) return;
    this.action = null;
    this.erreur = '';
  }

  get titreAction(): string {
    switch (this.action) {
      case 'prelever': return 'Enregistrer le prélèvement';
      case 'saisir': return 'Saisie des résultats';
      case 'rectifier': return 'Rectificatif du compte rendu';
      case 'valider': return 'Relire et publier';
      case 'annuler': return 'Annuler la demande';
      case 'retour': return 'Renvoyer pour correction';
      case 'refuser': return 'Refuser l’échantillon';
      default: return '';
    }
  }

  telechargerModele(): void {
    if (!this.typeReferenceId || this.referencesOccupees) return;
    this.labo.modeleReferences(this.typeReferenceId).subscribe({
      next: modele => {
        const url = URL.createObjectURL(modele);
        const lien = document.createElement('a');
        lien.href = url;
        lien.download = 'references-laboratoire.csv';
        lien.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.erreurReferences = 'Impossible de télécharger le modèle.',
    });
  }

  lireFichierReferences(event: Event): void {
    const champ = event.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier || !this.typeReferenceId || this.referencesOccupees) return;
    this.annulerImport();
    this.erreurReferences = '';
    this.messageReferences = '';
    if (!/\.csv$/i.test(fichier.name) || fichier.size > 65536) {
      this.erreurReferences = 'Sélectionnez un CSV UTF-8 de 64 Kio maximum.';
      return;
    }
    this.referencesOccupees = true;
    this.labo.importerReferences(this.typeReferenceId, fichier)
      .pipe(finalize(() => this.referencesOccupees = false)).subscribe({
        next: lignes => {
          this.apercuReferences = lignes;
          this.nomFichierReferences = fichier.name;
        },
        error: erreur => this.erreurReferences = erreur.error?.detail || 'Le fichier n’a pas pu être lu.',
      });
  }

  ajouterImport(): void {
    const cle = (r: ReferenceLaboratoire) => JSON.stringify([this.cle(r), (r.contexte ?? '').trim().toLocaleLowerCase('fr')]);
    const deja = new Set(this.references.map(cle));
    if (this.references.length + this.apercuReferences.length > 50 || this.apercuReferences.some(r => deja.has(cle(r)))) {
      this.erreurReferences = 'Vérifiez les doublons par paramètre et contexte, et la limite de 50 références par examen.';
      return;
    }
    this.references = [...this.references, ...this.apercuReferences];
    this.annulerImport();
    this.erreurReferences = '';
    this.messageReferences = 'Lignes ajoutées au brouillon. Vérifiez-les puis enregistrez les références.';
  }

  annulerImport(): void {
    this.apercuReferences = [];
    this.nomFichierReferences = '';
  }

  ajouterReference(): void {
    this.references.push(this.referenceVide());
  }

  get referencesValides(): boolean {
    return this.references.every(reference => reference.parametre.trim());
  }

  enregistrerReferences(): void {
    if (!this.typeReferenceId || this.referencesOccupees || !this.referencesChargees || !this.referencesValides) return;
    this.referencesOccupees = true;
    this.messageReferences = '';
    this.erreurReferences = '';
    this.labo.enregistrerReferences(this.typeReferenceId, this.references)
      .pipe(finalize(() => this.referencesOccupees = false)).subscribe({
        next: references => {
          this.references = references;
          this.messageReferences = 'Références enregistrées pour cet examen.';
        },
        error: erreur => this.erreurReferences = erreur.error?.detail || 'Impossible d’enregistrer les références.',
      });
  }

  private referenceVide(): ReferenceLaboratoire {
    return {parametre: '', unite: '', norme: '', contexte: '', typeReference: null};
  }

  private enregistrer(requete: Observable<DemandeAnalyse>, confirmation: string): void {
    this.envoi = true;
    this.erreur = '';
    this.confirmation = '';
    requete.pipe(finalize(() => this.envoi = false)).subscribe({
      next: demande => {
        this.demandeOuverte = false;
        this.choisir(demande);
        this.confirmation = confirmation;
        this.charger();
        if (!this.consultation) {
          this.chargerSuivis();
          this.chargerDelais();
        }
      },
      error: erreur => this.erreur = erreur.error?.detail ||
        'Impossible d’enregistrer. Vérifiez les informations et vos droits.',
    });
  }
}
