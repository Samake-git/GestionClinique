import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import {
  CategorieChambre, ChambrePlan, EtatLit, HospitalisationService, libellesCategories, libellesEtats, libellesSorties,
  LitPlan, PlanLits, ResumeSejour, UnitePlan,
} from '../service/hospitalisation.service';
import { ChoixMedecinComponent } from '../shared/choix-medecin.component';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { ServerPagesComponent } from '../shared/server-pages.component';
import { GuideComponent } from '../shared/guide.component';

interface LitLibre { id: number; libelle: string; tarif: number; }

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, ServerPagesComponent, ChoixPatientComponent, ChoixMedecinComponent],
  templateUrl: './hospitalisation.component.html',
  styleUrl: './hospitalisation.component.css',
})
export class HospitalisationComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(HospitalisationService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly router = inject(Router);
  readonly etats = libellesEtats;
  readonly etatsListe = Object.entries(libellesEtats) as [EtatLit, string][];
  readonly categories = libellesCategories;
  readonly sorties = libellesSorties;
  readonly categoriesListe = Object.entries(libellesCategories) as [CategorieChambre, string][];

  onglet: 'plan' | 'sejours' | 'configuration' = 'plan';
  plan?: PlanLits;
  filtreUnite: number | null = null;
  occupe = false;
  erreur = '';
  confirmation = '';

  // Séjours
  enCours = true;
  recherche = '';
  rechercheAppliquee = '';
  sejours: ResumeSejour[] = [];
  page = 0;
  suite = false;
  chargementSejours = false;

  // Admission
  admissionOuverte = false;
  patient: PatientChoisi | null = null;
  litAdmission: number | null = null;
  motif = '';
  medecinId: number | null = null;
  sortiePrevue = '';
  aujourdhui = new Date().toISOString().slice(0, 10);

  // Configuration
  modaleUnite = false;
  uniteEditee?: UnitePlan;
  ficheUnite = {nom: '', description: '', actif: true};
  modaleChambre = false;
  chambreEditee?: ChambrePlan;
  uniteChambre?: UnitePlan;
  ficheChambre = {numero: '', categorie: 'COMMUNE' as CategorieChambre, tarifNuitee: null as number | null, nombreLits: 2, actif: true};

  get peutAdmettre(): boolean { return this.auth.hasPermission('HOSPITALISATION.CREATE'); }
  get peutModifier(): boolean { return this.auth.hasPermission('HOSPITALISATION.UPDATE'); }
  get peutGerer(): boolean { return this.auth.hasPermission('HOSPITALISATION.GERER'); }

  get unitesVisibles(): UnitePlan[] {
    return (this.plan?.unites ?? []).filter(u => u.actif && (this.filtreUnite === null || u.id === this.filtreUnite));
  }

  /** Lits libres des chambres en service, proposés à l'admission. */
  get litsLibres(): LitLibre[] {
    return (this.plan?.unites ?? []).filter(u => u.actif).flatMap(u => u.chambres.filter(c => c.actif).flatMap(c =>
      c.lits.filter(l => l.etat === 'LIBRE').map(l => ({id: l.id, libelle: `${u.nom} · chambre ${c.numero} · lit ${l.numero}`,
        tarif: c.tarifNuitee}))));
  }

  get litChoisi(): LitLibre | undefined { return this.litsLibres.find(l => l.id === this.litAdmission); }

  ngOnInit(): void { this.charger(); }

  changerOnglet(onglet: typeof this.onglet): void {
    this.onglet = onglet;
    this.erreur = '';
    this.confirmation = '';
    if (onglet === 'sejours') this.chargerSejours(0);
  }

  charger(): void {
    this.executer(this.service.plan(), plan => this.plan = plan, 'Impossible de charger le plan des lits.');
  }

  litsActifs(chambre: ChambrePlan): number { return chambre.lits.filter(l => l.etat !== 'HORS_SERVICE').length; }
  litsOccupes(unite: UnitePlan): number { return unite.chambres.reduce((n, c) => n + c.lits.filter(l => l.etat === 'OCCUPE').length, 0); }
  litsTotal(unite: UnitePlan): number { return unite.chambres.filter(c => c.actif).reduce((n, c) => n + c.lits.length, 0); }

  initiales(nom: string): string {
    return nom.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]).join('').toUpperCase();
  }

  /** Durée d'hospitalisation en jours entamés. */
  jours(depuis: string): number {
    return Math.max(1, Math.ceil((Date.now() - new Date(depuis).getTime()) / 86_400_000));
  }

  ouvrirLit(lit: LitPlan, chambre: ChambrePlan): void {
    this.confirmation = '';
    if (lit.occupant) {
      this.router.navigate(['/hospitalisation/sejours', lit.occupant.sejourId]);
    } else if (lit.etat === 'LIBRE' && chambre.actif && this.peutAdmettre) {
      this.ouvrirAdmission(lit.id);
    } else if (lit.etat === 'NETTOYAGE' && this.peutModifier) {
      this.changerEtat(lit, 'LIBRE', 'Lit nettoyé et prêt ?', `Le lit ${lit.numero} redevient disponible pour une admission.`);
    } else if (lit.etat === 'HORS_SERVICE' && this.peutModifier) {
      this.changerEtat(lit, 'LIBRE', 'Remettre ce lit en service ?', `Le lit ${lit.numero} redevient disponible pour une admission.`);
    }
  }

  mettreHorsService(lit: LitPlan, evenement: Event): void {
    evenement.stopPropagation();
    this.changerEtat(lit, 'HORS_SERVICE', 'Mettre ce lit hors service ?',
      `Le lit ${lit.numero} ne sera plus proposé aux admissions jusqu’à sa remise en service.`);
  }

  private changerEtat(lit: LitPlan, etat: EtatLit, titre: string, texte: string): void {
    this.confirmations.confirmer({titre, texte, bouton: 'Confirmer', icone: etat === 'HORS_SERVICE' ? 'build' : 'cleaning_services'})
      .subscribe(ok => {
        if (!ok) return;
        this.executer(this.service.changerEtat(lit.id, etat), plan => {
          this.plan = plan;
          this.confirmation = `Lit ${lit.numero} : ${this.etats[etat].toLowerCase()}.`;
        }, 'Impossible de changer l’état de ce lit.');
      });
  }

  ouvrirAdmission(litId: number | null = null): void {
    this.erreur = '';
    this.confirmation = '';
    this.patient = null;
    this.litAdmission = litId;
    this.motif = '';
    this.medecinId = null;
    this.sortiePrevue = '';
    this.admissionOuverte = true;
  }

  fermerAdmission(): void { if (!this.occupe) this.admissionOuverte = false; }

  admettre(): void {
    if (!this.patient || !this.litAdmission || !this.motif.trim()) return;
    const admission = {patientId: this.patient.id, litId: this.litAdmission, motif: this.motif.trim(),
      medecinReferent: null, medecinId: this.medecinId, sortiePrevue: this.sortiePrevue || null};
    this.executer(this.service.admettre(admission), sejour => {
      this.admissionOuverte = false;
      this.router.navigate(['/hospitalisation/sejours', sejour.id]);
    }, 'Vérifiez le patient, le lit et le motif d’admission.');
  }

  chargerSejours(page: number, recherche = this.rechercheAppliquee): void {
    this.chargementSejours = true;
    this.service.sejours(this.enCours, recherche, page).subscribe({
      next: ({items, suite}) => {
        this.chargementSejours = false;
        this.sejours = items;
        this.suite = suite;
        this.page = page;
        this.rechercheAppliquee = recherche;
      },
      error: () => { this.chargementSejours = false; this.erreur = 'Impossible de charger les séjours.'; },
    });
  }

  basculer(enCours: boolean): void {
    this.enCours = enCours;
    this.chargerSejours(0);
  }

  ouvrirUnite(unite?: UnitePlan): void {
    this.erreur = '';
    this.uniteEditee = unite;
    this.ficheUnite = {nom: unite?.nom ?? '', description: unite?.description ?? '', actif: unite?.actif ?? true};
    this.modaleUnite = true;
  }

  enregistrerUnite(): void {
    const fiche = {nom: this.ficheUnite.nom.trim(), description: this.ficheUnite.description.trim() || null, actif: this.ficheUnite.actif};
    const requete = this.uniteEditee ? this.service.modifierUnite(this.uniteEditee.id, fiche) : this.service.creerUnite(fiche);
    this.executer(requete, plan => {
      this.plan = plan;
      this.modaleUnite = false;
      this.confirmation = this.uniteEditee ? 'Service modifié.' : 'Service créé. Ajoutez maintenant ses chambres.';
    }, 'Vérifiez le nom du service.');
  }

  ouvrirChambre(unite: UnitePlan, chambre?: ChambrePlan): void {
    this.erreur = '';
    this.uniteChambre = unite;
    this.chambreEditee = chambre;
    this.ficheChambre = {numero: chambre?.numero ?? '', categorie: chambre?.categorie ?? 'COMMUNE',
      tarifNuitee: chambre?.tarifNuitee ?? null, nombreLits: 2, actif: chambre?.actif ?? true};
    this.modaleChambre = true;
  }

  enregistrerChambre(): void {
    const unite = this.uniteChambre;
    if (!unite) return;
    const fiche = {uniteId: unite.id, numero: this.ficheChambre.numero.trim(), categorie: this.ficheChambre.categorie,
      tarifNuitee: this.ficheChambre.tarifNuitee, nombreLits: this.ficheChambre.nombreLits, actif: this.ficheChambre.actif};
    const requete = this.chambreEditee ? this.service.modifierChambre(this.chambreEditee.id, fiche) : this.service.creerChambre(fiche);
    this.executer(requete, plan => {
      this.plan = plan;
      this.modaleChambre = false;
      this.confirmation = this.chambreEditee ? 'Chambre modifiée. Le nouveau tarif vaut pour les prochains placements.'
        : 'Chambre créée avec ses lits.';
    }, 'Vérifiez le numéro de la chambre et son tarif (montant entier en FCFA).');
  }

  ajouterLit(chambre: ChambrePlan): void {
    const suivant = String(chambre.lits.reduce((max, l) => Math.max(max, Number(l.numero) || 0), 0) + 1);
    this.executer(this.service.creerLit(chambre.id, suivant), plan => {
      this.plan = plan;
      this.confirmation = `Lit ${suivant} ajouté à la chambre ${chambre.numero}.`;
    }, 'Impossible d’ajouter ce lit.');
  }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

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
