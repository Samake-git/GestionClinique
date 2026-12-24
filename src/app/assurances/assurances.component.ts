import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import {
  AssuranceService, Convention, Couverture, Creance, DetailBordereau, FicheConvention, FicheCouverture, FicheOrganisme,
  LigneBordereau, libellesQualites, libellesSources, libellesStatuts, libellesTypes, Organisme, QualiteAssure, RecuOrganisme,
  ResumeBordereau, TypeOrganisme,
} from '../service/assurance.service';
import { BordereauImprimeComponent } from './bordereau-imprime.component';
import { AuthService } from '../service/auth.service';
import { ModeReglement } from '../service/caisse.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { GuideComponent } from '../shared/guide.component';

type Onglet = 'creances' | 'bordereaux' | 'organismes' | 'assures';
type Modale = 'organisme' | 'convention' | 'couverture' | 'bordereau' | 'rejet' | 'encaissement' | null;

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [BordereauImprimeComponent, CalendrierComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, ModaleComponent, ChoixPatientComponent],
  templateUrl: './assurances.component.html',
  styleUrl: './assurances.component.css',
})
export class AssurancesComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(AssuranceService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  readonly types = libellesTypes;
  readonly typesListe = Object.entries(libellesTypes) as [TypeOrganisme, string][];
  readonly qualites = libellesQualites;
  readonly qualitesListe = Object.entries(libellesQualites) as [QualiteAssure, string][];
  readonly sources = libellesSources;
  readonly statuts = libellesStatuts;
  readonly modes: Record<ModeReglement, string> = {ESPECES: 'Espèces', MOBILE_MONEY: 'Mobile Money', CARTE: 'Carte', VIREMENT: 'Virement'};
  readonly modesListe: {cle: ModeReglement; libelle: string; icone: string}[] = [
    {cle: 'VIREMENT', libelle: 'Virement', icone: 'account_balance'}, {cle: 'CARTE', libelle: 'Chèque / carte', icone: 'credit_card'},
    {cle: 'MOBILE_MONEY', libelle: 'Mobile Money', icone: 'smartphone'}, {cle: 'ESPECES', libelle: 'Espèces', icone: 'payments'},
  ];

  onglet: Onglet = 'creances';
  occupe = false;
  erreur = '';
  confirmation = '';
  modale: Modale = null;

  organismes: Organisme[] | null = null;
  creances: Creance[] | null = null;
  bordereaux: ResumeBordereau[] | null = null;
  detail: DetailBordereau | null = null;
  patient: PatientChoisi | null = null;
  couvertures: Couverture[] | null = null;

  organismeEdite: number | null = null;
  ficheOrganisme: FicheOrganisme = this.organismeVide();
  conventionEditee: number | null = null;
  ficheConvention: FicheConvention = this.conventionVide();
  ficheCouverture: FicheCouverture = this.couvertureVide();
  nouveau = {organismeId: null as number | null, debut: '', fin: ''};
  apercu: LigneBordereau[] | null = null;
  ligneRejet: LigneBordereau | null = null;
  rejet = {montant: null as number | null, motif: ''};
  reglement = {montant: null as number | null, mode: 'VIREMENT' as ModeReglement, referenceExterne: ''};
  private referencePaiement?: string;

  get peutGerer(): boolean { return this.auth.hasPermission('ASSURANCES.GERER'); }
  get peutCouvrir(): boolean { return this.auth.hasPermission('ASSURANCES.CREATE'); }
  get peutEncaisser(): boolean { return this.auth.hasPermission('CAISSE.CREATE'); }
  get peutAnnuler(): boolean { return this.auth.hasPermission('CAISSE.UPDATE'); }

  get conventionsActives(): {id: number; libelle: string}[] {
    return (this.organismes ?? []).filter(o => o.actif).flatMap(o => o.conventions.filter(c => c.actif)
      .map(c => ({id: c.id, libelle: `${o.nom} · ${c.nom} (actes ${c.tauxActes} %, pharmacie ${c.tauxPharmacie} %, hospitalisation ${c.tauxHospitalisation} %)`})));
  }
  get totalAFacturer(): number { return (this.creances ?? []).reduce((s, c) => s + c.aFacturer, 0); }
  get totalEnAttente(): number { return (this.creances ?? []).reduce((s, c) => s + c.enAttente, 0); }
  get totalEnRetard(): number { return (this.creances ?? []).reduce((s, c) => s + c.enRetard, 0); }
  get totalRecu(): number { return (this.creances ?? []).reduce((s, c) => s + c.recu, 0); }
  get pretes(): LigneBordereau[] { return (this.apercu ?? []).filter(l => l.pret); }
  get montantApercu(): number { return this.pretes.reduce((s, l) => s + l.montantAssureur, 0); }

  get reglementValide(): boolean {
    const m = this.reglement.montant;
    return m !== null && Number.isSafeInteger(m) && m > 0 && m <= (this.detail?.resume.reste ?? 0)
      && (this.reglement.mode === 'ESPECES' || !!this.reglement.referenceExterne.trim());
  }

  ngOnInit(): void {
    const demande = this.route.snapshot.queryParamMap.get('onglet') as Onglet | null;
    this.changerOnglet(demande && ['creances', 'bordereaux', 'organismes', 'assures'].includes(demande) ? demande : 'creances');
    this.chargerOrganismes();
  }

  changerOnglet(onglet: Onglet): void {
    this.onglet = onglet;
    this.erreur = '';
    this.confirmation = '';
    if (onglet === 'creances') this.service.creances().subscribe({next: c => this.creances = c, error: () => this.erreurChargement()});
    if (onglet === 'bordereaux') this.chargerBordereaux();
  }

  // ------------------------------------------------------------ Organismes et conventions

  private chargerOrganismes(): void {
    this.service.organismes().subscribe({next: o => this.organismes = o, error: () => this.erreurChargement()});
  }

  ouvrirOrganisme(o?: Organisme): void {
    this.organismeEdite = o?.id ?? null;
    this.ficheOrganisme = o ? {nom: o.nom, type: o.type, telephone: o.telephone, email: o.email, adresse: o.adresse,
      delaiPaiementJours: o.delaiPaiementJours, actif: o.actif} : this.organismeVide();
    this.ouvrir('organisme');
  }

  enregistrerOrganisme(): void {
    const f = this.ficheOrganisme;
    const fiche = {...f, nom: f.nom.trim(), telephone: f.telephone?.trim() || null, email: f.email?.trim() || null,
      adresse: f.adresse?.trim() || null};
    const requete = this.organismeEdite ? this.service.modifierOrganisme(this.organismeEdite, fiche) : this.service.creerOrganisme(fiche);
    this.executer(requete, o => {
      this.organismes = o;
      this.modale = null;
      this.confirmation = this.organismeEdite ? 'Organisme mis à jour.' : `${fiche.nom} ajouté. Créez maintenant sa convention et ses taux.`;
    }, 'Vérifiez le nom, le type et le délai de paiement.');
  }

  ouvrirConvention(organisme: Organisme, c?: Convention): void {
    this.conventionEditee = c?.id ?? null;
    this.ficheConvention = c ? {organismeId: organisme.id, nom: c.nom, tauxActes: c.tauxActes, tauxPharmacie: c.tauxPharmacie,
      tauxHospitalisation: c.tauxHospitalisation, plafondParDocument: c.plafondParDocument, actif: c.actif}
      : {...this.conventionVide(), organismeId: organisme.id};
    this.ouvrir('convention');
  }

  tauxValide(t: number | null): boolean { return t !== null && Number.isInteger(t) && t >= 0 && t <= 100; }

  get conventionValide(): boolean {
    const f = this.ficheConvention;
    return !!f.nom.trim() && this.tauxValide(f.tauxActes) && this.tauxValide(f.tauxPharmacie) && this.tauxValide(f.tauxHospitalisation)
      && (f.plafondParDocument === null || (Number.isSafeInteger(f.plafondParDocument) && f.plafondParDocument > 0));
  }

  enregistrerConvention(): void {
    if (!this.conventionValide) return;
    const fiche = {...this.ficheConvention, nom: this.ficheConvention.nom.trim()};
    const requete = this.conventionEditee ? this.service.modifierConvention(this.conventionEditee, fiche) : this.service.creerConvention(fiche);
    this.executer(requete, o => {
      this.organismes = o;
      this.modale = null;
      this.confirmation = this.conventionEditee
        ? 'Convention mise à jour. Les nouveaux taux s’appliquent aux prochaines prises en charge.' : 'Convention créée.';
    }, 'Vérifiez les taux (0 à 100 %) et le plafond.');
  }

  // ------------------------------------------------------------ Assurés

  choisirPatient(p: PatientChoisi | null): void {
    this.patient = p;
    this.couvertures = null;
    this.confirmation = '';
    if (p) this.service.couvertures(p.id).subscribe({next: c => this.couvertures = c, error: () => this.erreurChargement()});
  }

  ouvrirCouverture(): void {
    this.ficheCouverture = this.couvertureVide();
    const actives = this.conventionsActives;
    if (actives.length === 1) this.ficheCouverture.conventionId = actives[0].id;
    this.ouvrir('couverture');
  }

  get couvertureValide(): boolean {
    const f = this.ficheCouverture;
    return !!f.conventionId && !!f.numeroAssure.trim() && (f.qualite === 'ASSURE_PRINCIPAL' || !!f.assurePrincipal?.trim())
      && (!f.debut || !f.fin || f.fin >= f.debut);
  }

  enregistrerCouverture(): void {
    if (!this.patient || !this.couvertureValide) return;
    const f = this.ficheCouverture;
    const fiche = {...f, numeroAssure: f.numeroAssure.trim(), assurePrincipal: f.qualite === 'ASSURE_PRINCIPAL' ? null : f.assurePrincipal?.trim() || null,
      debut: f.debut || null, fin: f.fin || null};
    this.executer(this.service.ajouterCouverture(this.patient.id, fiche), c => {
      this.couvertures = c;
      this.modale = null;
      this.confirmation = 'Couverture enregistrée : elle peut être appliquée en caisse, en pharmacie et à l’hospitalisation.';
    }, 'Vérifiez la convention, le numéro d’assuré et les dates.');
  }

  resilier(c: Couverture): void {
    this.confirmations.confirmer({titre: 'Résilier cette couverture ?', bouton: 'Résilier', danger: true, icone: 'remove_moderator',
      texte: `${c.organisme} (nº ${c.numeroAssure}) ne pourra plus être appliqué aux nouveaux documents. Les prises en charge déjà faites restent.`})
      .subscribe(ok => {
        if (ok) this.executer(this.service.resilierCouverture(c.id), liste => { this.couvertures = liste; this.confirmation = 'Couverture résiliée.'; },
          'Impossible de résilier cette couverture.');
      });
  }

  // ------------------------------------------------------------ Bordereaux

  chargerBordereaux(): void {
    this.service.bordereaux().subscribe({next: b => this.bordereaux = b, error: () => this.erreurChargement()});
  }

  ouvrirBordereau(organismeId?: number): void {
    const jour = this.aujourdhui();
    const debut = new Date();
    debut.setDate(1);
    this.nouveau = {organismeId: organismeId ?? null, debut: this.iso(debut), fin: jour};
    this.apercu = null;
    this.ouvrir('bordereau');
    if (organismeId) this.previsualiser();
  }

  previsualiser(): void {
    this.apercu = null;
    if (!this.nouveau.organismeId) return;
    this.service.aFacturer(this.nouveau.organismeId).subscribe({
      next: lignes => {
        const debut = this.nouveau.debut, fin = this.nouveau.fin;
        this.apercu = lignes.filter(l => { const jour = l.date.slice(0, 10); return (!debut || jour >= debut) && (!fin || jour <= fin); });
      },
      error: () => this.apercu = [],
    });
  }

  creerBordereau(): void {
    const {organismeId, debut, fin} = this.nouveau;
    if (!organismeId || !debut || !fin) return;
    this.executer(this.service.creerBordereau(organismeId, debut, fin), d => {
      this.modale = null;
      this.detail = d;
      this.onglet = 'bordereaux';
      this.chargerBordereaux();
      this.confirmation = `Bordereau ${d.resume.numero} préparé : ${d.resume.nombre} document(s), ${this.fcfa(d.resume.montant)}.`;
    }, 'Impossible de préparer ce bordereau.');
  }

  voir(b: ResumeBordereau): void {
    this.confirmation = '';
    this.executer(this.service.bordereau(b.id), d => this.detail = d, 'Bordereau introuvable.');
  }

  fermerDetail(): void { this.detail = null; }

  retirerLigne(l: LigneBordereau): void {
    const d = this.detail;
    if (!d) return;
    this.confirmations.confirmer({titre: 'Retirer ce document du bordereau ?', bouton: 'Retirer', icone: 'playlist_remove',
      texte: `${l.patient} (${this.sources[l.source]} nº ${l.sourceNumero ?? l.sourceId}) redeviendra modifiable et pourra figurer sur un prochain bordereau.`})
      .subscribe(ok => {
        if (!ok) return;
        this.executer(this.service.retirerLigne(d.resume.id, l.id), suite => {
          this.detail = suite;
          this.chargerBordereaux();
          this.confirmation = suite ? 'Document retiré du bordereau.' : 'Dernier document retiré : le bordereau a été supprimé.';
        }, 'Impossible de retirer ce document.');
      });
  }

  abandonner(): void {
    const d = this.detail;
    if (!d) return;
    this.confirmations.confirmer({titre: `Abandonner le bordereau ${d.resume.numero} ?`, bouton: 'Abandonner', danger: true,
      texte: 'Les documents sont libérés et pourront être facturés sur un autre bordereau.'})
      .subscribe(ok => {
        if (ok) this.executer(this.service.abandonner(d.resume.id), () => {
          this.detail = null;
          this.chargerBordereaux();
          this.confirmation = 'Bordereau abandonné.';
        }, 'Impossible d’abandonner ce bordereau.');
      });
  }

  envoyer(): void {
    const d = this.detail;
    if (!d) return;
    this.confirmations.confirmer({titre: `Envoyer le bordereau ${d.resume.numero} ?`, bouton: 'Marquer comme envoyé', icone: 'send',
      texte: `Le bordereau (${this.fcfa(d.resume.montant)}) ne pourra plus être modifié. L’échéance de paiement est calculée à partir d’aujourd’hui.`})
      .subscribe(ok => {
        if (ok) this.executer(this.service.envoyer(d.resume.id), suite => {
          this.detail = suite;
          this.chargerBordereaux();
          this.confirmation = `Bordereau envoyé. Paiement attendu avant le ${this.date(suite.resume.echeance)}.`;
        }, 'Impossible d’envoyer ce bordereau.');
      });
  }

  ouvrirRejet(l: LigneBordereau): void {
    this.ligneRejet = l;
    this.rejet = {montant: l.montantRejete || null, motif: l.motifRejet ?? ''};
    this.ouvrir('rejet');
  }

  get rejetValide(): boolean {
    const m = this.rejet.montant ?? 0;
    return Number.isSafeInteger(m) && m >= 0 && m <= (this.ligneRejet?.montantAssureur ?? 0) && (m === 0 || !!this.rejet.motif.trim());
  }

  enregistrerRejet(): void {
    const d = this.detail, l = this.ligneRejet;
    if (!d || !l || !this.rejetValide) return;
    const montant = this.rejet.montant ?? 0;
    this.executer(this.service.rejeter(d.resume.id, l.id, montant, montant ? this.rejet.motif.trim() : null), suite => {
      this.detail = suite;
      this.modale = null;
      this.chargerBordereaux();
      this.confirmation = montant ? `Rejet de ${this.fcfa(montant)} enregistré. Il ne retombe pas sur le patient.` : 'Rejet levé.';
    }, 'Vérifiez le montant rejeté.');
  }

  ouvrirEncaissement(): void {
    if (!this.detail) return;
    this.reglement = {montant: this.detail.resume.reste, mode: 'VIREMENT', referenceExterne: ''};
    this.referencePaiement = crypto.randomUUID();
    this.ouvrir('encaissement');
  }

  encaisser(): void {
    const d = this.detail;
    if (!d || !this.reglementValide) return;
    this.referencePaiement ??= crypto.randomUUID();
    const r = {montant: this.reglement.montant!, mode: this.reglement.mode, reference: this.referencePaiement,
      referenceExterne: this.reglement.mode === 'ESPECES' ? null : this.reglement.referenceExterne.trim()};
    this.executer(this.service.encaisser(d.resume.id, r), suite => {
      this.detail = suite;
      this.modale = null;
      this.referencePaiement = undefined;
      this.chargerBordereaux();
      this.confirmation = suite.resume.statut === 'REGLE' ? 'Paiement enregistré : le bordereau est soldé.'
        : `Paiement de ${this.fcfa(r.montant)} enregistré. Reste attendu : ${this.fcfa(suite.resume.reste)}.`;
    }, 'Vérifiez le montant et la référence du paiement.');
  }

  annulerPaiement(p: RecuOrganisme): void {
    const d = this.detail;
    if (!d) return;
    this.confirmations.motif({titre: 'Annuler ce paiement ?', bouton: 'Annuler le paiement', danger: true, icone: 'undo',
      texte: `${this.fcfa(p.montant)} seront retirés des sommes reçues de ${d.resume.organisme}. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation'})
      .subscribe(motif => {
        if (motif?.trim()) this.executer(this.service.annulerPaiement(d.resume.id, p.id, motif.trim()), suite => {
          this.detail = suite;
          this.chargerBordereaux();
          this.confirmation = 'Paiement annulé.';
        }, 'Impossible d’annuler ce paiement.');
      });
  }

  imprimer(): void { window.print(); }

  // ------------------------------------------------------------ Outils

  fermer(): void { if (!this.occupe) this.modale = null; }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

  date(iso: string | null): string { return iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—'; }

  private ouvrir(modale: NonNullable<Modale>): void {
    this.erreur = '';
    this.confirmation = '';
    this.modale = modale;
  }

  private aujourdhui(): string { return this.iso(new Date()); }

  private iso(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private organismeVide(): FicheOrganisme {
    return {nom: '', type: 'AMO', telephone: null, email: null, adresse: null, delaiPaiementJours: 30, actif: true};
  }

  private conventionVide(): FicheConvention {
    return {nom: 'Convention standard', tauxActes: 80, tauxPharmacie: 80, tauxHospitalisation: 80, plafondParDocument: null, actif: true};
  }

  private couvertureVide(): FicheCouverture {
    return {conventionId: null, numeroAssure: '', qualite: 'ASSURE_PRINCIPAL', assurePrincipal: null, debut: this.aujourdhui(), fin: null};
  }

  private erreurChargement(): void { this.erreur = 'Impossible de charger les données des assurances.'; }

  private executer<T>(requete: Observable<T>, succes: (valeur: T) => void, message: string): void {
    if (this.occupe) return;
    this.erreur = '';
    this.occupe = true;
    requete.subscribe({
      next: valeur => { this.occupe = false; succes(valeur); },
      error: erreur => {
        this.occupe = false;
        const detail = typeof erreur.error?.detail === 'string' && erreur.status !== 403 ? erreur.error.detail : '';
        this.erreur = erreur.status === 403 ? 'Votre compte ne permet pas cette opération.' : detail || message;
      },
    });
  }
}
