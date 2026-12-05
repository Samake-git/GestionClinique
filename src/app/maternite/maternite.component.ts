import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import {
  FicheGrossesse, libellesModes, libellesRisques, libellesStatuts, MaterniteService, ResumeGrossesse, sa, TableauMaternite,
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
  onglet: 'enCours' | 'recentes' = 'enCours';
  filtre: Filtre = 'toutes';
  recherche = '';

  ouverture = false;
  occupe = false;
  erreurModale = '';
  patiente: PatientChoisi | null = null;
  fiche: FicheGrossesse = ficheVide();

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
}
