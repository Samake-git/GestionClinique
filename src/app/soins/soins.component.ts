import { ConsignesComponent } from './consignes.component';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { CommonModule } from '@angular/common';
import { Component, effect, inject, OnDestroy, OnInit, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { aujourdhui, decaler, heure, libellesEtats, LigneTableau, Prise, SoinsService } from '../service/soins.service';
import { GuideComponent } from '../shared/guide.component';

/** Tableau du service infirmier : tous les patients hospitalisés et leurs prises du jour. */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [ConsignesComponent, CalendrierComponent, GuideComponent, CommonModule, FormsModule, MatIconModule, RouterLink],
  templateUrl: './soins.component.html',
  styleUrl: './soins.component.css',
})
export class SoinsComponent implements OnInit, OnDestroy {
  private readonly service = inject(SoinsService);
  private readonly route = inject(ActivatedRoute);
  readonly etats = libellesEtats;
  readonly heure = heure;

  jour = aujourdhui();
  lignes: LigneTableau[] | null = null;
  erreur = '';
  filtre: 'tous' | 'retard' | 'afaire' = 'tous';
  recherche = '';
  private minuterie?: ReturnType<typeof setInterval>;

  get estAujourdhui(): boolean { return this.jour === aujourdhui(); }

  get visibles(): LigneTableau[] {
    const terme = this.recherche.trim().toLowerCase();
    return (this.lignes ?? []).filter(l => (!terme || `${l.patient} ${l.unite} ${l.chambre} ${l.lit}`.toLowerCase().includes(terme))
      && (this.filtre === 'tous' || (this.filtre === 'retard' ? this.compte(l, 'EN_RETARD') > 0 : this.compte(l, 'A_FAIRE') + this.compte(l, 'EN_RETARD') > 0)));
  }

  get total() {
    const prises = (this.lignes ?? []).flatMap(l => l.prises.filter(p => !p.siBesoin));
    return {
      patients: this.lignes?.length ?? 0,
      aFaire: prises.filter(p => p.etat === 'A_FAIRE').length,
      retard: prises.filter(p => p.etat === 'EN_RETARD').length,
      faites: prises.filter(p => p.etat === 'ADMINISTRE').length,
      prevues: prises.length,
    };
  }

  private readonly hl = inject(HorsLigneService);
  constructor() {
    // Saisies de la coupure envoyées : le tableau reprend les données du serveur.
    effect(() => { if (this.hl.derniereSynchro()) untracked(() => this.charger()); });
  }

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('filtre') === 'retard') this.filtre = 'retard';
    this.charger();
    // Les retards évoluent avec l'heure : actualisation toutes les deux minutes.
    this.minuterie = setInterval(() => { if (this.estAujourdhui) this.charger(); }, 120_000);
  }

  ngOnDestroy(): void { clearInterval(this.minuterie); }

  changerJour(decalage: number): void {
    this.jour = decaler(this.jour, decalage);
    this.lignes = null;
    this.charger();
  }

  choisirJour(j: string): void { if (!j || j === this.jour) return; this.jour = j; this.lignes = null; this.charger(); }

  revenirAujourdhui(): void { this.jour = aujourdhui(); this.lignes = null; this.charger(); }

  charger(): void {
    this.service.tableau(this.jour).subscribe({
      next: lignes => { this.lignes = lignes; this.erreur = ''; },
      error: e => this.erreur = e.status === 403 ? 'Votre compte ne permet pas de consulter les soins.' : 'Impossible de charger le tableau des soins.',
    });
  }

  compte(ligne: LigneTableau, etat: Prise['etat']): number { return ligne.prises.filter(p => p.etat === etat && !p.siBesoin).length; }

  prochaine(ligne: LigneTableau): Prise | undefined {
    return ligne.prises.find(p => p.etat === 'EN_RETARD') ?? ligne.prises.find(p => p.etat === 'A_FAIRE');
  }

  fievre(ligne: LigneTableau): boolean { return (ligne.derniereConstante?.temperature ?? 0) >= 38; }
}
