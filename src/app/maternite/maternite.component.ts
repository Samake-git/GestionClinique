import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import {
  FicheGrossesse, FichePf, libellesModes, libellesRisques, libellesStatuts, MaterniteService, messageErreur, Referentiels, RendezVousPf,
  ResumeGrossesse, sa, TableauMaternite,
} from '../service/maternite.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ModaleComponent } from '../shared/modale.component';
import { ficheValide, ficheVide, FormulaireGrossesseComponent } from './formulaire-grossesse.component';
import { GuideComponent } from '../shared/guide.component';
import { debounceTime, distinctUntilChanged, Subject, switchMap } from 'rxjs';
import { DossierObstetricalService, PageGrossesses } from './dossier-obstetrical.service';

type Filtre = 'toutes' | 'risque' | 'terme' | 'manque';

/** Tableau de la maternité : grossesses suivies, alertes, issues récentes et chiffres du mois. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, ChoixPatientComponent, FormulaireGrossesseComponent],
  templateUrl: './maternite.component.html',
  styleUrl: './maternite.component.css',
})
export class MaterniteComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(MaterniteService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly sa = sa;
  readonly risques = libellesRisques;
  readonly modes = libellesModes;
  readonly statuts = libellesStatuts;

  tableau?: TableauMaternite;
  erreur = '';
  onglet: 'enCours' | 'recentes' | 'pf' = 'enCours';
  filtre: Filtre = 'toutes';
  recherche = '';
  /** Grossesses en cours et issues récentes : paginées par le serveur (la structure peut en suivre des dizaines de milliers). */
  liste?: PageGrossesses;
  page = 0;
  chargementListe = false;
  private readonly dossiers = inject(DossierObstetricalService);
  private readonly demandes = new Subject<void>();
  private readonly frappes = new Subject<string>();

  ouverture = false;
  occupe = false;
  erreurModale = '';
  patiente: PatientChoisi | null = null;
  fiche: FicheGrossesse = ficheVide();
  readonly referentiels = toSignal(this.service.referentiels());
  readonly aujourdhui = new Date().toISOString().slice(0, 10);
  ouverturePf = false;
  pf: FichePf = this.pfVide();

  get peutCreer(): boolean { return this.auth.hasPermission('MATERNITE.CREATE'); }
  get ficheValide(): boolean { return !!this.patiente && ficheValide(this.fiche); }

  get visibles(): ResumeGrossesse[] { return this.liste?.lignes ?? []; }

  get pfVisibles(): RendezVousPf[] {
    const terme = this.recherche.trim().toLowerCase();
    return (this.tableau?.pf ?? []).filter(r => !terme || `${r.patiente} ${r.numeroDossier ?? ''} ${r.telephone ?? ''}`.toLowerCase().includes(terme));
  }

  ngOnInit(): void {
    this.charger();
    this.demandes.pipe(switchMap(() => {
      this.chargementListe = true;
      return this.dossiers.liste(this.onglet === 'recentes' ? 'RECENTES' : 'EN_COURS', this.filtre.toUpperCase(), this.recherche.trim(), this.page);
    }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: p => { this.liste = p; this.chargementListe = false; },
      error: () => { this.chargementListe = false; this.erreur = 'Impossible de charger la liste des grossesses.'; },
    });
    this.frappes.pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { this.page = 0; this.chargerListe(); });
    // Le sous-menu « Maternité » choisit la liste (?onglet=, ?filtre=) ou ouvre une nouvelle grossesse (?action=nouvelle).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(parametres => {
      const onglet = parametres.get('onglet');
      const filtre = parametres.get('filtre');
      this.onglet = onglet === 'recentes' || onglet === 'pf' ? onglet : 'enCours';
      this.filtre = filtre === 'risque' || filtre === 'terme' || filtre === 'manque' ? filtre : 'toutes';
      this.page = 0;
      if (this.onglet !== 'pf') this.chargerListe();
      if (parametres.get('action') === 'nouvelle') {
        if (this.peutCreer) this.ouvrir();
        void this.router.navigate([], {relativeTo: this.route, queryParams: {}, replaceUrl: true});
      }
    });
  }

  /** Onglets et filtres passent par l’adresse : le sous-menu reste synchronisé et la vue peut être mise en favori. */
  afficher(onglet: 'enCours' | 'recentes' | 'pf', filtre: Filtre = 'toutes'): void {
    const queryParams: Record<string, string> = {};
    if (onglet !== 'enCours') queryParams['onglet'] = onglet;
    else if (filtre !== 'toutes') queryParams['filtre'] = filtre;
    void this.router.navigate([], {relativeTo: this.route, queryParams, replaceUrl: true});
  }

  charger(): void {
    this.service.tableau().subscribe({
      next: t => { this.tableau = t; this.erreur = ''; },
      error: e => this.erreur = e.status === 403 ? 'Votre compte ne permet pas de consulter la maternité.' : 'Impossible de charger la maternité.',
    });
  }

  chargerListe(): void { this.demandes.next(); }
  rechercher(texte: string): void { this.recherche = texte; this.frappes.next(texte.trim()); }
  allerPage(page: number): void { this.page = page; this.chargerListe(); }

  /** Position sur la frise 0–42 SA, en pourcentage. */
  progression(g: ResumeGrossesse): number { return Math.min(100, Math.max(0, g.ageGestationnel / (42 * 7) * 100)); }

  joursAvantTerme(g: ResumeGrossesse): number {
    return Math.round((Date.parse(`${g.termePrevu}T12:00:00Z`) - Date.parse(`${this.tableau?.jour}T12:00:00Z`)) / 86_400_000);
  }

  trimestre(g: ResumeGrossesse): string {
    const s = g.ageGestationnel / 7;
    return s < 14 ? '1er trimestre' : s < 28 ? '2e trimestre' : s < 37 ? '3e trimestre' : 'À terme';
  }

  pire(g: ResumeGrossesse): string | null { return g.alertes[0]?.niveau ?? null; }

  ouvrir(): void {
    this.patiente = null;
    this.fiche = ficheVide();
    this.erreurModale = '';
    this.ouverture = true;
  }

  fermer(): void { if (!this.occupe) this.ouverture = false; }

  enregistrer(): void {
    if (!this.ficheValide || this.occupe) return;
    this.occupe = true;
    this.erreurModale = '';
    this.service.ouvrir({...this.fiche, patientId: this.patiente!.id, antecedents: this.fiche.antecedents?.trim() || null}).subscribe({
      next: d => { this.occupe = false; this.ouverture = false; this.router.navigate(['/maternite/grossesses', d.id]); },
      error: e => {
        this.occupe = false;
        this.erreurModale = e.status === 403 ? 'Votre compte ne permet pas d’ouvrir un suivi de grossesse.'
          : typeof e.error?.detail === 'string' ? e.error.detail : 'L’ouverture du suivi a échoué.';
      },
    });
  }

  // ------------------------------------------------------------ Planification familiale

  pfVide(): FichePf {
    return {grossesseId: null, faiteLe: new Date().toISOString().slice(0, 10), type: 'PREMIERE', methode: 'INJECTABLE_3_MOIS', quantite: null,
      poids: null, tensionSystolique: null, tensionDiastolique: null, prochainRendezVous: null, retraitPrevu: null, effetsSecondaires: null,
      observations: null};
  }

  methodePf(ref: Referentiels) { return ref.methodesPf.find(m => m.code === this.pf.methode); }

  /** Nouvelle consultation PF ; depuis la liste des rendez-vous, la patiente et sa méthode sont reprises. */
  ouvrirPf(r?: RendezVousPf): void {
    this.pf = this.pfVide();
    this.patiente = null;
    if (r) {
      this.patiente = {id: r.patientId, nom: r.patiente, prenom: '', phone: r.telephone};
      this.pf.type = 'RENOUVELLEMENT';
      this.pf.methode = r.methode;
    }
    this.erreurModale = '';
    this.ouverturePf = true;
  }

  fermerPf(): void { if (!this.occupe) this.ouverturePf = false; }

  enregistrerPf(): void {
    if (!this.patiente || this.occupe) return;
    this.occupe = true;
    this.erreurModale = '';
    const p = this.pf;
    this.service.consultationPf(this.patiente.id, {...p, effetsSecondaires: p.effetsSecondaires?.trim() || null,
      observations: p.observations?.trim() || null}).subscribe({
      next: () => { this.occupe = false; this.ouverturePf = false; this.onglet = 'pf'; this.charger(); },
      error: e => { this.occupe = false; this.erreurModale = messageErreur(e, 'La consultation PF n’a pas pu être enregistrée.'); },
    });
  }
}
