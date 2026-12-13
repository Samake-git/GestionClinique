import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { CaisseService, DossierCaisse, LigneFacture, ModeReglement, Reglement, VisiteCaisse } from '../service/caisse.service';
import { ServerPagesComponent } from '../shared/server-pages.component';
import { PriseEnChargeComponent } from '../shared/prise-en-charge.component';
import { ModaleComponent } from '../shared/modale.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { StructureOfficielle, StructureService } from '../service/structure.service';
import { GuideComponent } from '../shared/guide.component';

@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ServerPagesComponent, ModaleComponent, PriseEnChargeComponent],
  templateUrl: './caisse.component.html',
  styleUrl: './caisse.component.css',
})
export class CaisseComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  private readonly caisse = inject(CaisseService);
  private readonly structures = inject(StructureService);
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  readonly modes: Record<ModeReglement, string> = {
    ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement',
  };
  numero: number | null = null;
  dossier?: DossierCaisse;
  visites: VisiteCaisse[] = [];
  analyses: LigneFacture[] = [];
  recherche = '';
  rechercheAppliquee = '';
  page = 0;
  suite = false;
  chargement = false;
  envoi = false;
  erreur = '';
  confirmation = '';
  ligne: LigneFacture = {libelle: '', quantite: 1, prixUnitaire: 0};
  montant: number | null = null;
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  modaleActe = false;
  modaleEncaissement = false;
  modaleAnalyses = false;
  /** Faux si le module Laboratoire n'est pas souscrit. */
  laboratoire = true;
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
    {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  ];
  private reference?: string;

  get analysesAAjouter(): LigneFacture[] {
    return this.analyses.filter(analyse => !this.dossier?.facture?.lignes.some(ligne => ligne.analyseId === analyse.analyseId));
  }

  get montantValide(): boolean {
    return this.montant !== null && Number.isSafeInteger(this.montant) && this.montant > 0
      && this.montant <= (this.dossier?.facture?.reste ?? 0);
  }

  /** Espèces : monnaie à rendre (négative si la somme remise ne couvre pas le montant). */
  get monnaie(): number | null {
    return this.remis === null || this.montant === null ? null : this.remis - this.montant;
  }

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    },
      error: () => this.erreur = 'Coordonnées officielles indisponibles. Impression suspendue.'});
    const numero = this.route.snapshot.paramMap.get('ticketId');
    if (numero !== null) {
      if (!Number.isSafeInteger(Number(numero)) || Number(numero) <= 0) {
        this.erreur = 'Numéro de ticket invalide.';
        return;
      }
      this.numero = Number(numero);
    }
    this.charger();
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }

  charger(page = this.page, recherche = this.rechercheAppliquee): void {
    if (this.chargement || this.envoi) return;
    this.chargement = true;
    this.erreur = '';
    if (this.numero === null) {
      this.caisse.rechercher(recherche.trim(), page).pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({items, suite}) => {
          this.visites = items;
          this.suite = suite;
          this.page = page;
          this.rechercheAppliquee = recherche;
        },
        error: () => this.erreur = 'Impossible de charger les visites.',
      });
    } else {
      this.caisse.consulter(this.numero).pipe(finalize(() => this.chargement = false)).subscribe({
        next: dossier => this.dossier = dossier,
        error: () => this.erreur = 'Impossible de retrouver cette visite en caisse.',
      });
      this.caisse.analyses(this.numero).subscribe({
        next: analyses => this.analyses = analyses,
        // 403 : module Laboratoire non souscrit, la section reste simplement vide.
        error: (e: {status?: number}) => { this.analyses = []; this.laboratoire = e?.status !== 403; if (this.laboratoire) this.erreur = 'Impossible de charger les analyses facturables.'; },
      });
    }
  }

  effacerRecherche(): void {
    this.recherche = '';
    this.charger(0, '');
  }

  ouvrir(): void { this.enregistrer('', {}, 'Facture ouverte.'); }

  get totalAAjouter(): number {
    return this.analysesAAjouter.reduce((somme, a) => somme + a.prixUnitaire * a.quantite, 0);
  }

  aDesAnalyses(facture: {lignes: LigneFacture[]}): boolean { return facture.lignes.some(l => !!l.analyseId); }

  /** Toutes les analyses prescrites et pas encore facturées, l'une après l'autre (le serveur refuse les doublons). */
  toutAjouter(): void {
    const suivante = this.analysesAAjouter[0];
    if (!suivante?.analyseId) return;
    const restantes = this.analysesAAjouter.length;
    this.enregistrer(`/analyses/${suivante.analyseId}`, {}, restantes > 1 ? 'Analyses ajoutées à la facture.' : 'Analyse ajoutée à la facture.',
      () => { if (restantes > 1) setTimeout(() => this.toutAjouter()); else this.modaleAnalyses = false; });
  }

  ajouterAnalyse(ligne: LigneFacture): void {
    if (ligne.analyseId) this.enregistrer(`/analyses/${ligne.analyseId}`, {}, 'Analyse ajoutée à la facture.');
  }

  ouvrirActe(): void {
    this.ligne = {libelle: '', quantite: 1, prixUnitaire: 0};
    this.modaleActe = true;
  }

  ajouter(): void {
    this.enregistrer('/lignes', this.ligne, 'Acte ajouté.', () => this.modaleActe = false);
  }

  confirmerRetrait(ligne: LigneFacture, index: number): void {
    this.confirmations.confirmer({
      titre: 'Retirer cet acte ?', danger: true, bouton: 'Retirer',
      texte: `« ${ligne.libelle} » (${this.fcfa(ligne.quantite * ligne.prixUnitaire)}) sera retiré de la facture.`,
    }).subscribe(ok => { if (ok) this.enregistrer(`/lignes/${index}/retirer`, ligne, 'Acte retiré.'); });
  }

  ouvrirEncaissement(): void {
    this.montant = this.dossier?.facture?.reste ?? null;
    this.mode = 'ESPECES';
    this.referenceExterne = '';
    this.remis = null;
    this.reference = undefined;
    this.modaleEncaissement = true;
  }

  encaisser(): void {
    if (!this.montantValide || this.envoi) return;
    // Même référence si l'utilisateur renvoie après une coupure : le serveur ne compte le règlement qu'une fois.
    this.reference ??= crypto.randomUUID();
    this.enregistrer('/paiements', {montant: this.montant, mode: this.mode, reference: this.reference,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim() || null},
      'Règlement enregistré.', () => {
        this.reference = undefined;
        this.modaleEncaissement = false;
      });
  }

  annuler(reglement: Reglement): void {
    this.confirmations.motif({
      titre: `Annuler le reçu nº ${reglement.id} ?`, danger: true, bouton: 'Annuler le reçu', icone: 'undo',
      texte: `${this.fcfa(reglement.montant)} en ${this.modes[reglement.mode].toLowerCase()} seront retirés de l’encaissé. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation',
    }).subscribe(motif => {
      if (motif) this.enregistrer(`/paiements/${reglement.id}/annuler`, {motif}, 'Règlement annulé.');
    });
  }

  imprimer(reglement: Reglement): void {
    const facture = this.dossier?.facture;
    const visite = this.dossier?.visite;
    if (!facture || !visite || reglement.annuleLe || !this.structure) return;
    this.imprimerDocument(`Reçu ${this.structure.nom} ${reglement.id}`, [
      `${this.structure.nom} — REÇU DE RÈGLEMENT`,
      `Reçu nº ${reglement.id} · Facture nº ${facture.id}`,
      `Visite nº ${visite.ticketId} · ${visite.prenom} ${visite.nom}`,
      new Date(reglement.datePaiement).toLocaleString('fr-FR'),
      '',
      `Montant de ce règlement : ${this.fcfa(reglement.montant)}`,
      `Mode : ${this.modes[reglement.mode]}${reglement.referenceExterne ? ' · Réf. ' + reglement.referenceExterne : ''}`,
      `Compte de caisse nº ${reglement.caissierId}`,
    ]);
  }

  imprimerFacture(): void {
    const facture = this.dossier?.facture;
    const visite = this.dossier?.visite;
    if (!facture || !visite || !this.structure) return;
    this.imprimerDocument(`Facture ${this.structure.nom} ${facture.id}`, [
      `${this.structure.nom} — FACTURE Nº ${facture.id}`,
      `Visite nº ${visite.ticketId} · ${visite.prenom} ${visite.nom}`,
      new Date(facture.dateCreation).toLocaleString('fr-FR'),
      '',
      ...facture.lignes.map(ligne =>
        `${ligne.libelle} · ${ligne.quantite} × ${this.fcfa(ligne.prixUnitaire)} = ${this.fcfa(ligne.quantite * ligne.prixUnitaire)}`),
      '',
      `Total : ${this.fcfa(facture.total)}`,
      ...(facture.priseEnCharge ? [
        `Prise en charge ${facture.priseEnCharge.organisme} (${facture.priseEnCharge.taux} %, assuré nº ${facture.priseEnCharge.numeroAssure}) : `
          + this.fcfa(facture.partAssureur),
        `Part du patient : ${this.fcfa(facture.total - facture.partAssureur)}`,
      ] : []),
      `Encaissé : ${this.fcfa(facture.encaisse)}`,
      `Reste à payer : ${this.fcfa(facture.reste)}`,
    ]);
  }

  private fcfa(montant: number): string {
    return `${montant.toLocaleString('fr-FR')} FCFA`;
  }

  private async imprimerDocument(titre: string, lignes: string[]): Promise<void> {
    if (!this.structure) return;
    lignes.splice(1, 0, [this.structure.adresse, this.structure.telephone, this.structure.email,
      this.structure.agrement ? `Agrément ${this.structure.agrement}` : ''].filter(Boolean).join(' · '));
    if (this.structure.piedDePage) lignes.push('', this.structure.piedDePage);
    const fenetre = window.open('', '_blank', 'width=600,height=700');
    if (!fenetre) {
      this.erreur = 'Autorisez la fenêtre d’impression du document.';
      return;
    }
    fenetre.opener = null;
    fenetre.document.title = titre;
    const contenu = fenetre.document.createElement('pre');
    contenu.style.whiteSpace = 'pre-wrap';
    contenu.textContent = lignes.join('\n');
    fenetre.document.body.append(contenu);
    const images: HTMLImageElement[] = [];
    if (this.logoUrl) {
      const logo = fenetre.document.createElement('img');
      logo.src = this.logoUrl;
      logo.alt = 'Logo de la structure';
      logo.style.cssText = 'display:block;max-width:100px;max-height:70px;margin:1.5rem 0';
      fenetre.document.body.insertBefore(logo, contenu);
      images.push(logo);
    }
    if (this.cachetUrl) {
      const cachet = fenetre.document.createElement('img');
      cachet.src = this.cachetUrl;
      cachet.alt = 'Cachet de la structure';
      cachet.style.cssText = 'display:block;max-width:110px;max-height:80px;margin:1rem 0';
      fenetre.document.body.append(cachet);
      images.push(cachet);
    }
    await Promise.all(images.map(image => image.decode().catch(() => undefined)));
    fenetre.print();
  }

  private enregistrer(action: string, donnees: object, message: string, apres?: () => void): void {
    if (!this.numero || !this.dossier || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.confirmation = '';
    this.caisse.modifier(this.numero, action, donnees).pipe(finalize(() => this.envoi = false)).subscribe({
      next: facture => {
        if (this.dossier) this.dossier.facture = facture;
        this.confirmation = message;
        apres?.();
      },
      error: error => {
        this.erreur = error.status === 409 ? 'La facture a changé ou l’opération est incompatible avec son état. Actualisez-la.'
          : error.status === 403 ? 'Votre compte ne permet pas cette opération.'
          : error.status === 0 ? 'Connexion interrompue. Vérifiez la facture avant de réessayer.'
          : 'L’opération a échoué. Vérifiez les informations saisies.';
      },
    });
  }

}
