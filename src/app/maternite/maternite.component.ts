import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import {
  FicheGrossesse, FichePf, libellesModes, libellesRisques, libellesStatuts, MaterniteService, messageErreur, Referentiels, RendezVousPf,
  ResumeGrossesse, sa, TableauMaternite,
} from '../service/maternite.service';
import { ChoixPatientComponent, PatientChoisi } from '../shared/choix-patient.component';
import { ModaleComponent } from '../shared/modale.component';
import { ficheValide, ficheVide, FormulaireGrossesseComponent } from './formulaire-grossesse.component';
import { GuideComponent } from '../shared/guide.component';

type Filtre = 'toutes' | 'risque' | 'terme' | 'manque';

/** Tableau de la maternité : grossesses suivies, alertes, issues récentes et chiffres du mois. */
@Component({
  standalone: true,
  imports: [GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, ChoixPatientComponent, FormulaireGrossesseComponent],
  templateUrl: './maternite.component.html',
  styleUrl: './maternite.component.css',
})
export class MaterniteComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(MaterniteService);
  private readonly router = inject(Router);
  readonly sa = sa;
  readonly risques = libellesRisques;
  readonly modes = libellesModes;
  readonly statuts = libellesStatuts;

  tableau?: TableauMaternite;
  erreur = '';
  onglet: 'enCours' | 'recentes' | 'pf' = 'enCours';
  filtre: Filtre = 'toutes';
  recherche = '';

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

  get visibles(): ResumeGrossesse[] {
    const terme = this.recherche.trim().toLowerCase();
    const liste = this.onglet === 'enCours' ? this.tableau?.enCours ?? [] : this.tableau?.recentes ?? [];
    return liste.filter(g => (!terme || `${g.patiente} ${g.numeroDossier ?? ''} ${g.telephone ?? ''}`.toLowerCase().includes(terme))
      && (this.onglet === 'recentes' || this.filtre === 'toutes'
        || (this.filtre === 'risque' && g.alertes.some(a => a.niveau === 'DANGER'))
        || (this.filtre === 'terme' && this.joursAvantTerme(g) <= 14)
        || (this.filtre === 'manque' && !!g.prochainRendezVous && g.prochainRendezVous < (this.tableau?.jour ?? ''))));
  }

  get pfVisibles(): RendezVousPf[] {
    const terme = this.recherche.trim().toLowerCase();
    return (this.tableau?.pf ?? []).filter(r => !terme || `${r.patiente} ${r.numeroDossier ?? ''} ${r.telephone ?? ''}`.toLowerCase().includes(terme));
  }

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.service.tableau().subscribe({
      next: t => { this.tableau = t; this.erreur = ''; },
      error: e => this.erreur = e.status === 403 ? 'Votre compte ne permet pas de consulter la maternité.' : 'Impossible de charger la maternité.',
    });
  }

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
