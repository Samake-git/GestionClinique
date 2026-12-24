import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import { SituationCaisseComponent } from '../shared/situation-caisse.component';
import {
  ActeSejour, DossierSejour, HospitalisationService, libellesSorties, ModeSortie, RecuSejour,
} from '../service/hospitalisation.service';
import { ouvrirPdf } from '../prescription/posologie';
import { CalendrierComponent } from '../shared/calendrier.component';
import { ChoixMedecinComponent } from '../shared/choix-medecin.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { PriseEnChargeComponent } from '../shared/prise-en-charge.component';

interface LitLibre { id: number; libelle: string; tarif: number; }

@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, PiedDocumentComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, PriseEnChargeComponent, SituationCaisseComponent, CalendrierComponent, ChoixMedecinComponent],
  templateUrl: './sejour.component.html',
  styleUrl: './sejour.component.css',
})
export class SejourComponent implements OnInit {
  readonly signataires = [{role: 'Le patient ou son accompagnant'}, {role: 'Le médecin référent'}, {role: 'La structure', cachet: true}];
  readonly auth = inject(AuthService);
  private readonly service = inject(HospitalisationService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  readonly sorties = libellesSorties;
  readonly sortiesListe = Object.entries(libellesSorties) as [ModeSortie, string][];
  readonly modes: Record<ModeReglement, string> = {ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement'};
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'}, {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'},
    {cle: 'CARTE', libelle: 'Carte', icone: 'credit_card'}, {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'},
  ];

  sejour?: DossierSejour;
  introuvable = false;
  occupe = false;
  erreur = '';
  confirmation = '';
  modale: 'admission' | 'transfert' | 'sortie' | 'acte' | 'encaissement' | null = null;

  litsLibres: LitLibre[] = [];
  litTransfert: number | null = null;
  motifTransfert = '';
  /** Correction de l'admission : motif, médecin référent, sortie prévue. */
  correction = {motif: '', medecinId: null as number | null, sortiePrevue: ''};
  modeSortie: ModeSortie = 'DOMICILE';
  resume = '';
  acte = {libelle: '', quantite: 1 as number | null, prixUnitaire: null as number | null};
  montant: number | null = null;
  mode: ModeReglement = 'ESPECES';
  referenceExterne = '';
  remis: number | null = null;
  private referencePaiement?: string;

  get peutModifier(): boolean { return !!this.sejour?.enCours && this.auth.hasPermission('HOSPITALISATION.UPDATE'); }
  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }
  get peutAnnulerReglement(): boolean { return this.auth.hasPermission('CAISSE.UPDATE'); }

  get montantValide(): boolean {
    return this.montant !== null && Number.isSafeInteger(this.montant) && this.montant > 0
      && this.montant <= (this.sejour?.facturation.reste ?? 0);
  }

  get monnaie(): number | null {
    return this.mode === 'ESPECES' && this.remis !== null && this.montant !== null ? this.remis - this.montant : null;
  }

  get acteValide(): boolean {
    const {libelle, quantite, prixUnitaire} = this.acte;
    return !!libelle.trim() && quantite !== null && Number.isSafeInteger(quantite) && quantite > 0
      && prixUnitaire !== null && Number.isSafeInteger(prixUnitaire) && prixUnitaire >= 0;
  }

  get nuits(): number { return this.sejour?.placements.reduce((n, p) => n + p.nuits, 0) ?? 0; }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isSafeInteger(id) || id < 1) { this.introuvable = true; return; }
    this.executer(this.service.sejour(id), s => this.sejour = s, 'Séjour introuvable.', () => this.introuvable = true);
  }

  ouvrir(modale: NonNullable<typeof this.modale>): void {
    const sejour = this.sejour;
    if (!sejour) return;
    this.erreur = '';
    this.confirmation = '';
    if (modale === 'transfert') {
      this.litTransfert = null;
      this.motifTransfert = '';
      this.litsLibres = [];
      this.service.plan().subscribe({
        next: plan => this.litsLibres = plan.unites.filter(u => u.actif).flatMap(u => u.chambres.filter(c => c.actif).flatMap(c =>
          c.lits.filter(l => l.etat === 'LIBRE').map(l => ({id: l.id, libelle: `${u.nom} · chambre ${c.numero} · lit ${l.numero}`,
            tarif: c.tarifNuitee})))),
        error: () => this.erreur = 'Impossible de charger les lits libres.',
      });
    } else if (modale === 'admission') {
      this.correction = {motif: sejour.motif, medecinId: sejour.medecinId ?? null, sortiePrevue: sejour.sortiePrevue ?? ''};
    } else if (modale === 'sortie') {
      this.modeSortie = 'DOMICILE';
      this.resume = '';
    } else if (modale === 'acte') {
      this.acte = {libelle: '', quantite: 1, prixUnitaire: null};
    } else {
      if (sejour.facturation.reste <= 0) return;
      this.montant = sejour.facturation.reste;
      this.mode = 'ESPECES';
      this.referenceExterne = '';
      this.remis = null;
      this.referencePaiement = crypto.randomUUID();
    }
    this.modale = modale;
  }

  fermer(): void { if (!this.occupe) this.modale = null; }

  /** Après l'ajout ou le retrait d'une prise en charge : le reste à payer par le patient change. */
  recharger(): void {
    if (!this.sejour) return;
    this.confirmation = '';
    this.executer(this.service.sejour(this.sejour.id), s => this.sejour = s, 'Impossible de recharger le séjour.');
  }

  transferer(): void {
    if (!this.sejour || !this.litTransfert || !this.motifTransfert.trim()) return;
    this.executer(this.service.transferer(this.sejour.id, this.litTransfert, this.motifTransfert.trim()), s => {
      this.sejour = s;
      this.modale = null;
      this.confirmation = `Patient transféré : ${s.unite}, chambre ${s.chambre}, lit ${s.lit}. L’ancien lit part au nettoyage.`;
    }, 'Impossible de transférer le patient vers ce lit.');
  }

  corriger(): void {
    if (!this.sejour || !this.correction.motif.trim()) return;
    const {motif, medecinId, sortiePrevue} = this.correction;
    // Un nom écrit à la main avant le choix par compte est gardé tant qu'aucun médecin n'est choisi.
    const medecinReferent = medecinId || this.sejour.medecinId ? null : this.sejour.medecinReferent;
    this.executer(this.service.corriger(this.sejour.id, {motif: motif.trim(), medecinId, medecinReferent, sortiePrevue: sortiePrevue || null}), s => {
      this.sejour = s;
      this.modale = null;
      this.confirmation = 'Admission corrigée.';
    }, 'Impossible de corriger cette admission.');
  }

  imprimerCompteRendu(): void {
    const id = this.sejour?.id;
    if (id) this.executer(this.service.compteRendu(id), pdf => ouvrirPdf(pdf, 'compte-rendu-hospitalisation.pdf'), 'Le compte rendu n’a pas pu être préparé.');
  }

  sortir(): void {
    if (!this.sejour) return;
    this.executer(this.service.sortir(this.sejour.id, this.modeSortie, this.resume.trim() || null), s => {
      this.sejour = s;
      this.modale = null;
      this.confirmation = s.facturation.reste > 0
        ? `Sortie enregistrée. Il reste ${this.fcfa(s.facturation.reste)} à régler à la caisse.` : 'Sortie enregistrée. Le séjour est soldé.';
    }, 'Impossible d’enregistrer la sortie.');
  }

  ajouterActe(): void {
    if (!this.sejour || !this.acteValide) return;
    const acte = {libelle: this.acte.libelle.trim(), quantite: this.acte.quantite!, prixUnitaire: this.acte.prixUnitaire!};
    this.executer(this.service.ajouterActe(this.sejour.id, acte), s => {
      this.sejour = s;
      this.modale = null;
      this.confirmation = `« ${acte.libelle} » ajouté au séjour.`;
    }, 'Vérifiez le libellé, la quantité et le prix.');
  }

  annulerActe(acte: ActeSejour): void {
    const sejour = this.sejour;
    if (!sejour) return;
    this.confirmations.motif({titre: 'Annuler cet acte ?', bouton: 'Annuler l’acte', danger: true, icone: 'undo',
      texte: `${acte.quantite} × ${acte.libelle} (${this.fcfa(acte.montant)}) sera retiré du séjour. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (!motif?.trim()) return;
        this.executer(this.service.annulerActe(sejour.id, acte.id, motif.trim()), s => {
          this.sejour = s;
          this.confirmation = 'Acte annulé.';
        }, 'Impossible d’annuler cet acte.');
      });
  }

  encaisser(): void {
    if (!this.sejour || !this.montantValide || !this.montant) return;
    this.referencePaiement ??= crypto.randomUUID();
    const reglement = {montant: this.montant, mode: this.mode, reference: this.referencePaiement,
      referenceExterne: this.mode === 'ESPECES' ? null : this.referenceExterne.trim() || null};
    this.executer(this.service.encaisser(this.sejour.id, reglement), s => {
      this.sejour = s;
      this.modale = null;
      this.referencePaiement = undefined;
      this.confirmation = `Règlement de ${this.fcfa(reglement.montant)} enregistré.`;
    }, 'Vérifiez le montant et la référence de la transaction.');
  }

  annulerReglement(recu: RecuSejour): void {
    const sejour = this.sejour;
    if (!sejour) return;
    this.confirmations.motif({titre: 'Annuler ce règlement ?', bouton: 'Annuler le règlement', danger: true, icone: 'undo',
      texte: `${this.fcfa(recu.montant)} en ${this.modes[recu.mode].toLowerCase()} seront retirés de l’encaissé. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (!motif?.trim()) return;
        this.executer(this.service.annulerReglement(sejour.id, recu.id, motif.trim()), s => {
          this.sejour = s;
          this.confirmation = 'Règlement annulé.';
        }, 'Impossible d’annuler ce règlement.');
      });
  }

  imprimer(): void { window.print(); }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

  private executer<T>(requete: Observable<T>, succes: (valeur: T) => void, message: string, echec?: () => void): void {
    if (this.occupe) return;
    this.erreur = '';
    this.occupe = true;
    requete.subscribe({
      next: valeur => { this.occupe = false; succes(valeur); },
      error: erreur => {
        this.occupe = false;
        const detail = typeof erreur.error?.detail === 'string' && erreur.status !== 403 ? erreur.error.detail : '';
        this.erreur = erreur.status === 403 ? 'Votre compte ne permet pas cette opération.' : detail || message;
        echec?.();
      },
    });
  }
}
