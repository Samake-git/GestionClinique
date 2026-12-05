import { ApiAbonnement } from './api-abonnement.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, OnInit, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { PaiementFactureComponent } from './paiement-facture.component';
import { finalize, Observable, Subscription, switchMap, takeWhile, timer } from 'rxjs';
import {
  Abonnement, CodeModule, Consommation, fcfa, FactureResume, LIBELLES_ETAT, LIBELLES_MOYEN, LIBELLES_NATURE, LIBELLES_STATUT_FACTURE,
  DeclarationPaiement, messageErreur, ModuleAbonnement, MoyenPaiement, Paiement,
} from './abonnement.models';
import { GuideComponent } from '../shared/guide.component';

interface Confirmation { titre: string; texte: string; bouton: string; danger?: boolean; action: () => Observable<unknown>; succes: string; }

@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, PaiementFactureComponent],
  templateUrl: './abonnement.component.html',
  styleUrl: './abonnement.component.css',
})
export class AbonnementComponent implements OnInit {
  private readonly http = inject(ApiAbonnement);
  private readonly destroy = inject(DestroyRef);
  private readonly dialogueConfirmation = viewChild<ElementRef<HTMLDialogElement>>('dialogueConfirmation');
  private readonly dialoguePaiement = viewChild<ElementRef<HTMLDialogElement>>('paiementDialogue');
  private readonly parcours = viewChild(PaiementFactureComponent);
  readonly fcfa = fcfa;
  readonly etats = LIBELLES_ETAT;
  readonly natures = LIBELLES_NATURE;
  readonly statutsFacture = LIBELLES_STATUT_FACTURE;
  readonly moyens = LIBELLES_MOYEN;

  abonnement?: Abonnement;
  historique: FactureResume[] = [];
  chargement = true;
  occupe = false;
  erreur = '';
  message = '';

  mois = 1;
  modulesChoisis = new Set<CodeModule>();

  confirmation: Confirmation | null = null;

  factureAPayer: FactureResume | null = null;
  operateur: MoyenPaiement = 'ORANGE_MONEY';
  telephone = '';
  paiement: Paiement | null = null;
  erreurPaiement = '';
  private suivi?: Subscription;

  /** Dernière déclaration de paiement de chaque facture (la plus récente d'abord côté serveur). */
  declarations = new Map<number, DeclarationPaiement>();

  consommation: Consommation | null = null;
  erreurConsommation = '';
  moisConsommation = this.aujourdhui().slice(0, 7);
  /** Les six derniers mois, du plus récent au plus ancien. */
  readonly moisDisponibles = Array.from({length: 6}, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const valeur = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {valeur, libelle: this.libelleMois(valeur)};
  });

  ngOnInit(): void { this.charger(); this.chargerConsommation(); }

  chargerDeclarations(): void {
    this.http.get<DeclarationPaiement[]>('/api/abonnement/declarations').subscribe({
      next: liste => {
        const parFacture = new Map<number, DeclarationPaiement>();
        for (const d of liste) if (!parFacture.has(d.factureId)) parFacture.set(d.factureId, d);
        this.declarations = parFacture;
      },
      error: () => this.declarations = new Map(),
    });
  }

  declaration(f: FactureResume): DeclarationPaiement | undefined { return this.declarations.get(f.id); }

  payer(f: FactureResume): void {
    if (f.paiementEnCours) { this.ouvrirPaiement(f); return; }
    this.parcours()?.ouvrir(f);
  }

  parcoursTermine(envoye: boolean): void { if (envoye) this.chargerDeclarations(); }

  chargerConsommation(): void {
    this.erreurConsommation = '';
    this.http.get<Consommation>('/api/abonnement/consommation', {mois: this.moisConsommation}).subscribe({
      next: c => this.consommation = c,
      error: erreur => { this.consommation = null; this.erreurConsommation = messageErreur(erreur, 'Relevé de consommation indisponible.'); },
    });
  }

  libelleMois(valeur: string): string {
    const [a, m] = valeur.split('-').map(Number);
    return new Date(a, m - 1, 1).toLocaleDateString('fr-FR', {month: 'long', year: 'numeric'});
  }

  moisSuivant(valeur: string): string {
    const [a, m] = valeur.split('-').map(Number);
    return new Date(a, m, 1).toLocaleDateString('fr-FR', {month: 'long'});
  }

  jauge(quantite: number, franchise: number): number { return Math.min(100, Math.round(quantite * 100 / Math.max(franchise, 1))); }

  get totalActes(): number { return this.consommation?.parJour.reduce((t, j) => t + j.quantite, 0) ?? 0; }

  /** Un point par jour du mois (jours sans activité compris), hauteur relative au jour le plus chargé. */
  get joursDuMois(): {jour: string; quantite: number; hauteur: number}[] {
    const c = this.consommation;
    if (!c) return [];
    const parJour = new Map(c.parJour.map(j => [j.jour, j.quantite]));
    const max = Math.max(1, ...c.parJour.map(j => j.quantite));
    const fin = Number(c.fin.slice(8, 10));
    return Array.from({length: fin}, (_, i) => {
      const jour = `${c.mois}-${String(i + 1).padStart(2, '0')}`;
      const quantite = parJour.get(jour) ?? 0;
      return {jour, quantite, hauteur: quantite ? Math.max(4, quantite * 100 / max) : 0};
    });
  }

  charger(): void {
    this.chargement = true;
    this.chargerDeclarations();
    this.http.get<Abonnement>('/api/abonnement').pipe(finalize(() => this.chargement = false)).subscribe({
      next: abonnement => {
        this.abonnement = abonnement;
        if (!abonnement.durees.includes(this.mois)) this.mois = abonnement.durees[0] ?? 1;
        if (!abonnement.abonnementEnCours && this.modulesChoisis.size === 0)
          abonnement.modules.filter(m => m.statut === 'ACTIF' || m.statut === 'RESILIATION_PROGRAMMEE')
            .forEach(m => this.modulesChoisis.add(m.code));
      },
      error: erreur => this.erreur = messageErreur(erreur, 'Impossible de charger votre abonnement. Réessayez.'),
    });
    this.http.get<FactureResume[]>('/api/abonnement/factures').subscribe({next: factures => this.historique = factures});
  }

  // ---------------------------------------------------------------- lecture

  get modulesActifs(): ModuleAbonnement[] {
    return this.abonnement?.modules.filter(m => m.statut === 'ACTIF' || m.statut === 'RESILIATION_PROGRAMMEE') ?? [];
  }

  get resumeModulesActifs(): string {
    const noms = this.modulesActifs.map(m => m.libelle);
    return noms.length ? noms.slice(0, 3).join(', ') + (noms.length > 3 ? '…' : '') : 'Aucun';
  }

  libelleModule(code: CodeModule | null): string {
    return this.abonnement?.modules.find(m => m.code === code)?.libelle ?? '';
  }

  get alerte(): {ton: 'info' | 'warning' | 'danger'; titre: string; texte: string} | null {
    const a = this.abonnement;
    if (!a) return null;
    switch (a.etat) {
      case 'SUSPENDU': return {ton: 'danger', titre: 'Accès suspendu', texte: 'Keneyaso a suspendu l’accès de votre structure. Contactez-nous pour le rétablir.'};
      case 'SANS_MODULE': return {ton: 'info', titre: 'Bienvenue sur Keneyaso', texte: 'Choisissez vos modules et la durée ci-dessous, puis réglez la facture : les services s’ouvrent dès la confirmation du paiement.'};
      case 'EXPIRE': return {ton: 'danger', titre: 'Abonnement expiré', texte: 'Les services sont suspendus. Vos données sont conservées et tout reprend dès le paiement du renouvellement.'};
      case 'A_RENOUVELER': return {ton: 'warning', titre: a.joursRestants === 0 ? 'Votre abonnement expire ce soir' : `Votre abonnement expire dans ${a.joursRestants} jour${(a.joursRestants ?? 0) > 1 ? 's' : ''}`,
        texte: 'Réglez la facture de renouvellement pour éviter toute interruption de service.'};
      default: return null;
    }
  }

  statutModule(m: ModuleAbonnement): {libelle: string; ton: string} {
    switch (m.statut) {
      case 'ACTIF': return {libelle: 'Actif', ton: 'ok'};
      case 'RESILIATION_PROGRAMMEE': return {libelle: `Résilié à partir du ${this.date(m.dateEffet)}`, ton: 'warning'};
      case 'ACTIVATION_EN_ATTENTE': return {libelle: 'En attente de paiement', ton: 'warning'};
      case 'TARIF_A_DEFINIR': return {libelle: 'Bientôt disponible', ton: 'neutral'};
      default: return {libelle: 'Disponible', ton: 'neutral'};
    }
  }

  /** Estimation affichée avant l’ajout ; le montant exact figure sur la facture. */
  prorata(m: ModuleAbonnement): number | null {
    const a = this.abonnement;
    if (!a || m.tarifMensuel == null) return null;
    if (!a.jusquau) return m.tarifMensuel;
    const jours = Math.round((new Date(a.jusquau).getTime() - new Date(this.aujourdhui()).getTime()) / 86_400_000) + 1;
    return Math.ceil(m.tarifMensuel * Math.max(jours, 1) / 30);
  }

  get modulesRenouvellement(): ModuleAbonnement[] {
    const a = this.abonnement;
    if (!a) return [];
    return a.abonnementEnCours ? a.modules.filter(m => m.statut === 'ACTIF')
      : a.modules.filter(m => this.modulesChoisis.has(m.code));
  }

  get totalRenouvellement(): {ht: number; tva: number; ttc: number; complet: boolean} {
    const modules = this.modulesRenouvellement;
    const complet = modules.length > 0 && modules.every(m => m.tarifMensuel != null);
    const ht = modules.reduce((total, m) => total + (m.tarifMensuel ?? 0) * this.mois, 0);
    const tva = Math.round(ht * (this.abonnement?.tauxTva ?? 0) / 100);
    return {ht, tva, ttc: ht + tva, complet};
  }

  get factureRenouvellementOuverte(): FactureResume | undefined {
    return this.abonnement?.facturesOuvertes.find(f => f.nature !== 'ACTIVATION');
  }

  basculerModule(code: CodeModule, coche: boolean): void {
    if (coche) this.modulesChoisis.add(code); else this.modulesChoisis.delete(code);
  }

  date(valeur: string | null | undefined): string {
    if (!valeur) return '—';
    const [a, m, j] = valeur.slice(0, 10).split('-');
    return `${j}/${m}/${a}`;
  }

  private aujourdhui(): string { return new Date().toISOString().slice(0, 10); }

  // ---------------------------------------------------------------- actions

  demanderActivation(m: ModuleAbonnement): void {
    const montant = this.prorata(m);
    const jusquau = this.abonnement?.jusquau;
    if (m.tarifMensuel === 0 && m.usage) {
      const u = m.usage;
      this.ouvrirConfirmation({
        titre: `Ajouter « ${m.libelle} »`,
        texte: `Ce module n’a pas de forfait : il s’ouvre immédiatement et vous ne payez que ce que vous utilisez, `
          + `soit ${fcfa(u.prixUnitaire)} par ${u.unite}${u.franchiseMensuelle ? ` au-delà de ${u.franchiseMensuelle} ${u.unites} inclus chaque mois` : ''}. `
          + `La consommation est facturée au début du mois suivant.`,
        bouton: 'Activer le module',
        action: () => this.http.post<unknown>(`/api/abonnement/modules/${m.code}/activation`, {}),
        succes: `« ${m.libelle} » est activé.`,
      });
      return;
    }
    this.ouvrirConfirmation({
      titre: `Ajouter « ${m.libelle} »`,
      texte: jusquau
        ? `Une facture d’environ ${fcfa(montant)} sera émise pour la période allant d’aujourd’hui au ${this.date(jusquau)}, date commune d’échéance de vos modules. Le module s’ouvre dès le paiement confirmé.`
        : `Une facture de ${fcfa(montant)} sera émise. Le module s’ouvre dès le paiement confirmé.`,
      bouton: 'Émettre la facture',
      action: () => this.http.post<unknown>(`/api/abonnement/modules/${m.code}/activation`, {}),
      succes: `Facture d’ajout de « ${m.libelle} » émise. Réglez-la pour ouvrir le module.`,
    });
  }

  demanderResiliation(m: ModuleAbonnement): void {
    const fin = this.abonnement?.jusquau;
    this.ouvrirConfirmation({
      titre: `Résilier « ${m.libelle} »`,
      texte: fin && this.abonnement?.etat !== 'EXPIRE'
        ? `Le module reste utilisable jusqu’au ${this.date(fin)} inclus, puis il ne sera plus renouvelé. Les données déjà saisies sont conservées.`
        : 'Le module sera retiré immédiatement. Les données déjà saisies sont conservées.',
      bouton: 'Confirmer la résiliation',
      danger: true,
      action: () => this.http.post<unknown>(`/api/abonnement/modules/${m.code}/resiliation`, {}),
      succes: `Résiliation de « ${m.libelle} » enregistrée.`,
    });
  }

  annulerDemande(m: ModuleAbonnement): void {
    if (m.demandeId == null) return;
    const activation = m.statut === 'ACTIVATION_EN_ATTENTE';
    this.ouvrirConfirmation({
      titre: activation ? `Renoncer à l’ajout de « ${m.libelle} »` : `Conserver « ${m.libelle} »`,
      texte: activation ? 'La facture d’ajout non réglée sera annulée.' : 'La résiliation programmée sera annulée : le module sera renouvelé avec les autres.',
      bouton: activation ? 'Annuler l’ajout' : 'Conserver le module',
      action: () => this.http.post<unknown>(`/api/abonnement/demandes/${m.demandeId}/annulation`, {}),
      succes: activation ? 'Ajout annulé.' : `« ${m.libelle} » sera renouvelé.`,
    });
  }

  preparerRenouvellement(): void {
    const a = this.abonnement;
    if (!a || this.occupe) return;
    const corps = a.abonnementEnCours ? {mois: this.mois} : {mois: this.mois, modules: [...this.modulesChoisis]};
    const remplace = this.factureRenouvellementOuverte;
    this.ouvrirConfirmation({
      titre: a.abonnementEnCours ? 'Renouveler l’abonnement' : 'Souscrire',
      texte: `Une facture de ${fcfa(this.totalRenouvellement.ttc)} pour ${this.mois} mois sera émise`
        + (remplace ? ` et remplacera la facture ${remplace.numero} non réglée.` : '.')
        + (a.abonnementEnCours ? ` La nouvelle période commencera le lendemain de l’échéance actuelle (${this.date(a.jusquau)}).` : ' La période commencera au paiement.'),
      bouton: 'Émettre la facture',
      action: () => this.http.post<FactureResume>('/api/abonnement/renouvellement', corps),
      succes: 'Facture émise. Vous pouvez la régler maintenant.',
    });
  }

  private ouvrirConfirmation(confirmation: Confirmation): void {
    this.erreur = '';
    this.message = '';
    this.confirmation = confirmation;
    this.dialogueConfirmation()?.nativeElement.showModal();
  }

  fermerConfirmation(): void {
    if (this.occupe) return;
    this.dialogueConfirmation()?.nativeElement.close();
    this.confirmation = null;
  }

  confirmer(): void {
    const c = this.confirmation;
    if (!c || this.occupe) return;
    this.occupe = true;
    const terminer = () => { this.occupe = false; this.fermerConfirmation(); this.charger(); this.chargerConsommation(); };
    c.action().subscribe({
      next: () => { this.message = c.succes; terminer(); },
      error: erreur => { this.erreur = messageErreur(erreur, 'Action impossible. Réessayez.'); terminer(); },
    });
  }

  // ---------------------------------------------------------------- paiement

  ouvrirPaiement(facture: FactureResume): void {
    this.factureAPayer = facture;
    this.paiement = null;
    this.erreurPaiement = '';
    this.dialoguePaiement()?.nativeElement.showModal();
  }

  lancerPaiement(): void {
    const facture = this.factureAPayer;
    if (!facture || this.occupe) return;
    this.occupe = true;
    this.erreurPaiement = '';
    this.http.post<Paiement>(`/api/abonnement/factures/${facture.id}/paiements`, {operateur: this.operateur, telephone: this.telephone})
      .pipe(finalize(() => this.occupe = false)).subscribe({
        next: paiement => { this.paiement = paiement; this.suivre(paiement); },
        error: erreur => this.erreurPaiement = messageErreur(erreur, 'Le paiement n’a pas pu être lancé. Réessayez.'),
      });
  }

  private suivre(paiement: Paiement): void {
    this.suivi?.unsubscribe();
    if (paiement.statut !== 'EN_ATTENTE') { this.terminer(paiement); return; }
    this.suivi = timer(3000, 3000).pipe(
      switchMap(() => this.http.get<Paiement>(`/api/abonnement/paiements/${paiement.id}`)),
      takeWhile(etat => etat.statut === 'EN_ATTENTE', true),
      takeUntilDestroyed(this.destroy),
    ).subscribe({
      next: etat => { this.paiement = etat; if (etat.statut !== 'EN_ATTENTE') this.terminer(etat); },
      error: () => this.erreurPaiement = 'Suivi interrompu. Rouvrez la page pour connaître l’état du paiement.',
    });
  }

  private terminer(paiement: Paiement): void {
    this.paiement = paiement;
    if (paiement.statut === 'REUSSI') this.charger();
  }

  simuler(accepte: boolean): void {
    if (!this.paiement) return;
    this.http.post<Paiement>(`/api/abonnement/paiements/${this.paiement.id}/simulation`, {accepte}).subscribe({
      next: paiement => { this.paiement = paiement; if (paiement.statut !== 'EN_ATTENTE') { this.suivi?.unsubscribe(); this.terminer(paiement); } },
      error: erreur => this.erreurPaiement = messageErreur(erreur, 'Simulation impossible.'),
    });
  }

  abandonner(): void {
    if (!this.paiement) return;
    this.suivi?.unsubscribe();
    this.http.post<Paiement>(`/api/abonnement/paiements/${this.paiement.id}/abandon`, {}).subscribe({
      next: paiement => this.paiement = paiement,
      error: erreur => this.erreurPaiement = messageErreur(erreur, 'Abandon impossible.'),
    });
  }

  reessayer(): void { this.paiement = null; this.erreurPaiement = ''; }

  fermerPaiement(): void {
    if (this.paiement?.statut === 'EN_ATTENTE') return;
    this.suivi?.unsubscribe();
    this.dialoguePaiement()?.nativeElement.close();
    this.factureAPayer = null;
    this.paiement = null;
    this.charger();
  }
}
