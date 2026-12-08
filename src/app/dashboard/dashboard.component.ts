import { BandeauAbonnementComponent } from '../abonnement/bandeau-abonnement.component';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { ChartData, ChartOptions } from 'chart.js';
import { ChartModule } from 'primeng/chart';
import { forkJoin, Observable } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { Ticket } from '../interfaces/ticket.model';
import { AnalyseService } from '../service/analyse.service';
import { AuthService } from '../service/auth.service';
import { EtapeAnalyse } from '../service/laboratoire.service';
import { TicketService } from '../service/ticket.service';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';

interface Jour { date: string; montant: number; }
interface Indicateur {
  titre: string;
  route: string;
  icone: string;
  permission: Permission;
  valeur?: number | null;
  unite?: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [GuideComponent, CommonModule, ChartModule, MatIconModule, RouterLink, TablePagesComponent, BandeauAbonnementComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly ticketsApi = inject(TicketService);
  private readonly analyses = inject(AnalyseService);
  private readonly snackBar = inject(MatSnackBar);
  readonly dateBamako = new Intl.DateTimeFormat('fr-ML', {dateStyle: 'long', timeZone: 'Africa/Bamako'}).format(new Date());
  private readonly jourCourt = new Intl.DateTimeFormat('fr-ML', {day: 'numeric', month: 'short', timeZone: 'Africa/Bamako'});

  readonly indicateurs: Indicateur[] = [
    {titre: 'Patients', route: '/patient', icone: 'people_outline', permission: 'PATIENTS.READ'},
    {titre: 'Tickets', route: '/tickets', icone: 'confirmation_number', permission: 'ACCUEIL.READ'},
    {titre: 'Analyses', route: '/laboratoire', icone: 'biotech', permission: 'LABORATOIRE.READ'},
    {titre: 'Total des encaissements', route: '/caisse', icone: 'payments', permission: 'CAISSE.READ', unite: 'FCFA'},
  ];
  readonly etapesLabo: {etape: EtapeAnalyse; libelle: string; couleur: string}[] = [
    {etape: 'DEMANDEE', libelle: 'À prélever', couleur: '#328e82'},
    {etape: 'PRELEVEE', libelle: 'Prélevées', couleur: '#3b6f91'},
    {etape: 'A_VALIDER', libelle: 'À valider', couleur: '#ad711c'},
    {etape: 'VALIDEE', libelle: 'Validées', couleur: '#15866a'},
    {etape: 'ANNULEE', libelle: 'Annulées', couleur: '#819492'},
  ];
  readonly etatsTickets = [
    {label: 'En attente', couleur: '#b67522'},
    {label: 'En cours', couleur: '#3f748d'},
    {label: 'Traités', couleur: '#0d806b'},
  ];
  private readonly sansLegende = {legend: {display: false}};
  readonly optionsEtats: ChartOptions<'doughnut'> = {maintainAspectRatio: false, cutout: '72%', plugins: this.sansLegende};
  readonly optionsTickets: ChartOptions<'line'> = {
    maintainAspectRatio: false, plugins: this.sansLegende,
    scales: {x: {grid: {display: false}}, y: {beginAtZero: true, ticks: {precision: 0}}},
  };
  readonly optionsCaisse: ChartOptions<'bar'> = {
    maintainAspectRatio: false, plugins: this.sansLegende,
    scales: {x: {grid: {display: false}}, y: {beginAtZero: true, title: {display: true, text: 'FCFA'}}},
  };
  demandes?: Record<EtapeAnalyse, number>;
  joursCaisse?: Jour[];
  joursTickets?: [string, number][];
  totauxEtats?: number[];
  caisseGraphique?: ChartData<'bar'>;
  ticketsGraphique?: ChartData<'line'>;
  etatsGraphique?: ChartData<'doughnut'>;
  tickets?: Ticket[];
  readonly erreurs = new Set<string>();

  ngOnInit(): void {
    const lectures: Record<string, () => Observable<number>> = {
      'PATIENTS.READ': () => this.ticketsApi.getTotalPatients(),
      'ACCUEIL.READ': () => this.ticketsApi.getTotalTickets(),
      'LABORATOIRE.READ': () => this.analyses.getTotalAnalyses(),
      'CAISSE.READ': () => this.ticketsApi.getTotalArgent(),
    };
    for (const indicateur of this.indicateursVisibles) {
      lectures[indicateur.permission]().subscribe({
        next: total => indicateur.valeur = total, error: () => indicateur.valeur = null,
      });
    }
    if (this.auth.hasPermission('ACCUEIL.READ')) {
      this.chargerTickets();
      this.chargerEtats();
      this.ticketsApi.getTicketsByCreationDate().subscribe({
        next: data => {
          const maintenant = Date.now();
          this.joursTickets = Array.from({length: 14}, (_, index) => {
            const date = new Date(maintenant - (13 - index) * 86_400_000).toISOString().slice(0, 10);
            return [date, data[date] ?? 0];
          });
          this.ticketsGraphique = this.joursTickets.some(([, total]) => total > 0) ? {
            labels: this.joursTickets.map(([date]) => this.jourCourt.format(new Date(date))),
            datasets: [{label: 'Tickets', data: this.joursTickets.map(([, total]) => total),
              borderColor: '#09665c', backgroundColor: '#09665c20', fill: true, tension: .25}],
          } : undefined;
        },
        error: () => this.erreurs.add('activité'),
      });
    }
    if (this.auth.hasPermission('LABORATOIRE.READ')) {
      this.http.get<Record<EtapeAnalyse, number>>('/api/tableau-de-bord/laboratoire', this.optionsApi()).subscribe({
        next: demandes => this.demandes = demandes, error: () => this.erreurs.add('laboratoire'),
      });
    }
    if (this.auth.hasPermission('CAISSE.READ')) {
      this.http.get<Jour[]>('/api/tableau-de-bord/caisse', this.optionsApi()).subscribe({
        next: jours => {
          this.joursCaisse = jours;
          if (jours.some(jour => jour.montant !== 0)) {
            this.caisseGraphique = {
              labels: jours.map(jour => this.jourCourt.format(new Date(jour.date))),
              datasets: [{label: 'FCFA encaissés', data: jours.map(jour => jour.montant),
                backgroundColor: '#16846f', borderRadius: 5}],
            };
          }
        },
        error: () => this.erreurs.add('caisse'),
      });
    }
  }

  get indicateursVisibles(): Indicateur[] {
    return this.indicateurs.filter(indicateur => this.auth.hasPermission(indicateur.permission));
  }

  get maximumDemandes(): number {
    return Math.max(1, ...Object.values(this.demandes ?? {}));
  }

  private optionsApi() {
    return {headers: {Authorization: `Bearer ${localStorage.getItem('jwt')}`}};
  }

  private chargerTickets(): void {
    this.ticketsApi.getAllTickets().subscribe({
      next: tickets => {
        this.erreurs.delete('tickets');
        this.tickets = tickets.slice().sort((a, b) => b.id - a.id);
      },
      error: () => this.erreurs.add('tickets'),
    });
  }

  private chargerEtats(): void {
    forkJoin([this.ticketsApi.getTicketsEnAttente(), this.ticketsApi.getTicketsEnCours(), this.ticketsApi.getTicketsTraites()])
      .subscribe({
        next: totaux => {
          this.totauxEtats = totaux;
          this.etatsGraphique = totaux.some(total => total > 0) ? {
            labels: this.etatsTickets.map(etat => etat.label),
            datasets: [{data: totaux, backgroundColor: this.etatsTickets.map(etat => etat.couleur), borderWidth: 0}],
          } : undefined;
        },
        error: () => this.erreurs.add('états'),
      });
  }

  modifierTicket(ticket: Ticket, traiter = false): void {
    if (!this.auth.hasPermission('ACCUEIL.UPDATE')) return;
    const requete = traiter ? this.ticketsApi.traiter(ticket.id) : this.ticketsApi.prendreEnCharge(ticket.id);
    requete.subscribe({
      next: () => {
        this.chargerTickets();
        this.chargerEtats();
        this.snackBar.open(traiter ? 'Ticket traité.' : 'Ticket pris en charge.', 'Fermer', {duration: 3000});
      },
      error: () => this.snackBar.open('Impossible de mettre à jour le ticket.', 'Fermer', {duration: 4000}),
    });
  }
}
