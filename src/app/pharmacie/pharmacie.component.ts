import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { ConfirmationService } from '../shared/confirmation.service';
import { PriseEnChargeComponent } from '../shared/prise-en-charge.component';
import { ModaleComponent } from '../shared/modale.component';
import { ServerPagesComponent } from '../shared/server-pages.component';
import { Observable } from 'rxjs';
import { messageErreur } from '../shared/message-erreur';
import { AuthService } from '../service/auth.service';
import { LigneOrdonnance, Lot, Medicament, Mouvement, Ordonnance, PharmacieService, Reception, RecuPharmacie, OrdonnanceAServir } from '../service/pharmacie.service';
import { ModeReglement } from '../service/caisse.service';
import { SituationCaisseComponent } from '../shared/situation-caisse.component';
import { MouvementsStockComponent } from './mouvements-stock.component';
import { DepartSortie, SortieStockComponent } from './sortie-stock.component';
import { AlertesComponent } from './alertes.component';
import { ReferentielComponent } from './referentiel.component';
import { GuideComponent } from '../shared/guide.component';
import { quantiteEnPresentations } from '../prescription/posologie';

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, SituationCaisseComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, ServerPagesComponent, ModaleComponent, ReferentielComponent, AlertesComponent,
    PriseEnChargeComponent, MouvementsStockComponent, SortieStockComponent],
  templateUrl: './pharmacie.component.html',
  styleUrl: './pharmacie.component.css',
})
export class PharmacieComponent {
  readonly auth = inject(AuthService);
  private readonly pharmacie = inject(PharmacieService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  receptionOuverte = false;
  onglet: 'delivrance' | 'stock' | 'mouvements' | 'medicaments' | 'alertes' = 'delivrance';
  /** Lot à sortir du stock ou à compter. */
  sortie: DepartSortie | null = null;
  /** Total des alertes de stock, affiché sur l'onglet. */
  nombreAlertes = 0;
  readonly modes: Record<ModeReglement, string> = {
    ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement',
  };
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
    {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  ];
  modaleEncaissement = false;
  montant: number | null = null;
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  private referencePaiement?: string;
  rechercheMedicament = '';
  propositions: Medicament[] = [];
  medicamentChoisi?: Medicament;
  rechercheEnCours = false;
  numero: number | null = null;
  ordonnance?: Ordonnance;
  lots: Lot[] = [];
  recherche = '';
  page = 0;
  suiteStock = false;
  rechercheAppliquee = '';
  pageLots = 0;
  suiteLots = false;
  reception: Reception = {produit: '', presentation: '', numeroLot: '', peremption: '', quantite: null};
  ligne?: LigneOrdonnance;
  lotId: number | null = null;
  quantite: number | null = null;
  autorisee: number | null = null;
  mouvement?: Mouvement;
  motif = '';
  erreur = '';
  confirmation = '';
  occupe = false;
  aServir: OrdonnanceAServir[] = [];
  private reference?: string;

  get montantValide(): boolean {
    return this.montant !== null && Number.isSafeInteger(this.montant) && this.montant > 0
      && this.montant <= (this.ordonnance?.facturation.reste ?? 0);
  }

  /** Espèces : monnaie à rendre (négative si la somme remise ne couvre pas le montant). */
  get monnaie(): number | null {
    return this.mode === 'ESPECES' && this.remis !== null && this.montant !== null ? this.remis - this.montant : null;
  }

  ngOnInit(): void {
    if (this.auth.hasPermission('PHARMACIE.READ')) {
      this.pharmacie.alertes().subscribe({
        next: a => this.nombreAlertes = a.nombreStockBas + a.nombrePeremptionsProches + a.nombrePerimes, error: () => {},
      });
    }
    this.chargerFile();
    if (this.route.snapshot.queryParamMap.get('onglet') === 'alertes' && this.auth.hasPermission('PHARMACIE.READ')) this.changerOnglet('alertes');
    const numero = Number(this.route.snapshot.queryParamMap.get('ordonnance'));
    if (Number.isSafeInteger(numero) && numero > 0) {
      this.numero = numero;
      this.rechercherOrdonnance();
    }
  }

  changerOnglet(onglet: typeof this.onglet): void {
    this.onglet = onglet;
    this.erreur = '';
    this.confirmation = '';
    if (onglet === 'stock') this.rechercherLots(0);
    if (onglet === 'delivrance') this.chargerFile();
  }

  /** File d’attente : plus besoin de taper le numéro, l’ordonnance s’ouvre d’un clic. */
  chargerFile(): void {
    this.pharmacie.aServir().subscribe({next: file => this.aServir = file, error: () => this.aServir = []});
  }

  servir(id: number): void {
    this.numero = id;
    this.rechercherOrdonnance();
  }

  rechercherOrdonnance(): void {
    if (!this.numero || !Number.isSafeInteger(this.numero) || this.numero < 1) return;
    this.ordonnance = undefined;
    this.fermerFormulaires();
    this.executer(this.pharmacie.consulter(this.numero), ordonnance => this.ordonnance = ordonnance, 'Ordonnance introuvable.');
  }

  /** Après l'ajout ou le retrait d'une prise en charge : le reste à payer par le patient change. */
  rechargerOrdonnance(): void {
    const id = this.ordonnance?.id;
    if (id) this.executer(this.pharmacie.consulter(id), ordonnance => this.ordonnance = ordonnance, 'Ordonnance introuvable.');
  }

  rechercherLots(page: number, recherche = this.rechercheAppliquee): void {
    this.executer(this.pharmacie.lots(recherche, page), ({items, suite}) => {
      this.page = page;
      this.lots = items;
      this.suiteStock = suite;
      this.rechercheAppliquee = recherche;
    }, 'Impossible de charger le stock.');
  }

  apresSortie(message: string): void {
    this.sortie = null;
    this.confirmation = message;
    this.rechercherLots(this.page);
    this.pharmacie.alertes().subscribe({next: a => this.nombreAlertes = a.nombreStockBas + a.nombrePeremptionsProches + a.nombrePerimes, error: () => {}});
  }

  ouvrirReception(): void {
    this.erreur = '';
    this.confirmation = '';
    this.reception = {produit: '', presentation: '', numeroLot: '', peremption: '', quantite: null, medicamentId: null};
    this.rechercheMedicament = '';
    this.propositions = [];
    this.medicamentChoisi = undefined;
    this.receptionOuverte = true;
    this.chercherMedicaments();
  }

  /** Propose les médicaments actifs du référentiel correspondant à la saisie. */
  chercherMedicaments(): void {
    this.rechercheEnCours = true;
    this.pharmacie.medicaments(this.rechercheMedicament.trim(), 0).subscribe({
      next: ({items}) => { this.rechercheEnCours = false; this.propositions = items; },
      error: () => { this.rechercheEnCours = false; this.propositions = []; },
    });
  }

  choisirMedicament(medicament: Medicament): void {
    this.medicamentChoisi = medicament;
    this.reception.medicamentId = medicament.id;
    this.reception.produit = medicament.nom;
    this.reception.presentation = medicament.presentation ?? '';
  }

  changerMedicament(): void {
    this.medicamentChoisi = undefined;
    this.reception.medicamentId = null;
    this.reception.produit = '';
  }

  fermerReception(): void { if (!this.occupe) this.receptionOuverte = false; }

  recevoir(): void {
    if (!this.reception.quantite || !Number.isSafeInteger(this.reception.quantite)) return;
    this.executer(this.pharmacie.recevoir(this.reception), lot => {
      this.receptionOuverte = false;
      this.reception = {produit: '', presentation: '', numeroLot: '', peremption: '', quantite: null, medicamentId: null};
      this.medicamentChoisi = undefined;
      this.recherche = lot.produit;
      this.confirmation = 'Lot réceptionné.';
      this.rechercherLots(0, this.recherche);
    }, 'Vérifiez le lot, sa quantité et sa date de péremption.');
  }

  preparer(ligne: LigneOrdonnance): void {
    this.fermerFormulaires();
    this.ligne = ligne;
    this.autorisee = ligne.autorisee;
    this.lots = [];
    this.chargerLotsPourRemise(0);
  }

  chargerLotsPourRemise(page: number): void {
    const ligne = this.ligne;
    if (!ligne) return;
    this.executer(this.pharmacie.lots(ligne.produit, page, true), ({items, suite}) => {
      this.pageLots = page;
      this.suiteLots = suite;
      this.lotId = null;
      const presentation = ligne.mouvements.find(mouvement => !mouvement.annuleLe)?.presentation.toLocaleLowerCase();
      this.lots = items.filter(lot => !presentation || lot.presentation.toLocaleLowerCase() === presentation);
      // Premier lot à expirer proposé d’office (règle FEFO) ; quantités préremplies depuis l’ordonnance.
      const lot = this.lots[0];
      if (!lot) return;
      this.lotId = lot.id;
      this.autorisee ??= quantiteEnPresentations(ligne.quantitePrescrite, lot.presentation);
      if (this.autorisee) this.quantite = Math.max(0, Math.min(this.autorisee - ligne.remise, lot.disponible)) || null;
    }, 'Impossible de charger les lots disponibles.');
  }

  /** Le pharmacien change de lot : la quantité remise suit le stock de ce lot. */
  get lotRemis() { return this.lots.find(l => l.id === this.lotId); }

  lotChoisi(): void {
    const lot = this.lots.find(l => l.id === this.lotId);
    if (!lot || !this.ligne || !this.autorisee) return;
    this.quantite = Math.max(0, Math.min(this.autorisee - this.ligne.remise, lot.disponible)) || null;
  }

  delivrer(): void {
    if (!this.ordonnance || !this.ligne || !this.lotId || !this.autorisee || !this.quantite
      || !Number.isSafeInteger(this.autorisee) || !Number.isSafeInteger(this.quantite)) return;
    this.reference ??= crypto.randomUUID();
    const remise = {detailId: this.ligne.id, lotId: this.lotId, quantite: this.quantite,
      quantiteAutorisee: this.autorisee, reference: this.reference};
    this.executer(this.pharmacie.delivrer(this.ordonnance.id, remise), ordonnance => {
      this.ordonnance = ordonnance;
      this.fermerFormulaires();
      this.confirmation = 'Délivrance enregistrée.';
    }, 'Vérifiez la quantité, le produit et le stock du lot.');
  }

  choisirAnnulation(mouvement: Mouvement): void {
    this.fermerFormulaires();
    this.confirmations.motif({titre: 'Annuler cette délivrance ?', bouton: 'Annuler l’écriture', danger: true, icone: 'undo',
      texte: `${mouvement.quantite} · ${mouvement.presentation} du lot ${mouvement.lot} : la quantité sera remise en stock.`,
      motif: 'Motif de la correction'})
      .subscribe(motif => {
        if (!motif?.trim()) return;
        this.mouvement = mouvement;
        this.motif = motif.trim();
        this.annuler();
      });
  }

  /** Ferme la fenêtre de délivrance, sauf pendant un enregistrement. */
  fermerDelivrance(): void { if (!this.occupe) this.fermerFormulaires(); }

  annuler(): void {
    if (!this.ordonnance || !this.mouvement || !this.motif.trim()) return;
    this.executer(this.pharmacie.annuler(this.ordonnance.id, this.mouvement.id, this.motif), ordonnance => {
      this.ordonnance = ordonnance;
      this.fermerFormulaires();
      this.confirmation = 'Écriture annulée et stock corrigé.';
    }, 'Impossible de corriger cette délivrance.');
  }

  ouvrirEncaissement(): void {
    if (!this.ordonnance || this.ordonnance.facturation.reste <= 0) return;
    this.erreur = '';
    this.confirmation = '';
    this.montant = this.ordonnance.facturation.reste;
    this.mode = 'ESPECES';
    this.referenceExterne = '';
    this.remis = null;
    this.referencePaiement = crypto.randomUUID();
    this.modaleEncaissement = true;
  }

  fermerEncaissement(): void { if (!this.occupe) this.modaleEncaissement = false; }

  encaisser(): void {
    if (!this.ordonnance || !this.montantValide || !this.montant) return;
    this.referencePaiement ??= crypto.randomUUID();
    const reglement = {montant: this.montant, mode: this.mode, reference: this.referencePaiement,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim() || null};
    this.executer(this.pharmacie.encaisser(this.ordonnance.id, reglement), ordonnance => {
      this.ordonnance = ordonnance;
      this.modaleEncaissement = false;
      this.referencePaiement = undefined;
      this.confirmation = `Règlement de ${this.fcfa(reglement.montant)} enregistré.`;
    }, 'Vérifiez le montant et la référence de la transaction.');
  }

  annulerReglement(recu: RecuPharmacie): void {
    const ordonnance = this.ordonnance;
    if (!ordonnance) return;
    this.confirmations.motif({titre: 'Annuler ce règlement ?', bouton: 'Annuler le règlement', danger: true, icone: 'undo',
      texte: `${this.fcfa(recu.montant)} en ${this.modes[recu.mode].toLowerCase()} seront retirés de l’encaissé. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (!motif?.trim()) return;
        this.executer(this.pharmacie.annulerReglement(ordonnance.id, recu.id, motif.trim()), resultat => {
          this.ordonnance = resultat;
          this.confirmation = 'Règlement annulé.';
        }, 'Impossible d’annuler ce règlement.');
      });
  }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

  fermerFormulaires(): void {
    this.erreur = '';
    this.ligne = undefined;
    this.mouvement = undefined;
    this.reference = undefined;
    this.quantite = null;
    this.lotId = null;
    this.pageLots = 0;
    this.suiteLots = false;
    this.motif = '';
  }

  private executer<T>(requete: Observable<T>, succes: (valeur: T) => void, message: string): void {
    if (this.occupe) return;
    this.erreur = '';
    this.occupe = true;
    requete.subscribe({
      next: valeur => {
        this.occupe = false;
        succes(valeur);
      },
      error: erreur => {
        this.occupe = false;
        if (this.mouvement && !this.ligne) this.fermerFormulaires();
        this.erreur = erreur.status === 403 ? 'Votre compte ne permet pas cette opération.' : messageErreur(erreur, erreur.status === 409
          ? 'L’opération est en conflit avec le stock ou l’historique. Vérifiez les informations.' : message);
      },
    });
  }
}
