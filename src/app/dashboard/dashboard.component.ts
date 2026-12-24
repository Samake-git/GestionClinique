import { EtatTicketComponent } from '../tickets/etat-ticket.component';
import { jetonWeb } from '../service/session-web';
import { BandeauAbonnementComponent } from '../abonnement/bandeau-abonnement.component';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink, UrlTree } from '@angular/router';
import { ChartData, ChartOptions } from 'chart.js';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { forkJoin, Observable } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { Ticket } from '../interfaces/ticket.model';
import { AnalyseService } from '../service/analyse.service';
import { AuthService } from '../service/auth.service';
import { EtapeAnalyse } from '../service/laboratoire.service';
import { TicketService } from '../service/ticket.service';
import { DemandePage, TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';
import { TableauLaboComponent } from '../laboratoire/tableau-labo.component';

interface Jour { date: string; montant: number; }
/** Carte « À traiter » calculée par le serveur selon les droits de la personne connectée. */
interface Carte { cle: string; titre: string; valeur: number; detail: string; lien: string; icone: string; ton: 'info' | 'attention' | 'urgent'; }
/** ouvrir : la page ouvre directement son formulaire de création. */
interface Raccourci { libelle: string; lien: string; icone: string; permission: Permission; ouvrir?: boolean; }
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
  imports: [TableauLaboComponent, EtatTicketComponent, GuideComponent, CommonModule, BaseChartDirective, MatIconModule, RouterLink, TablePagesComponent, BandeauAbonnementComponent],
  providers: [provideCharts(withDefaultRegisterables())],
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
  private readonly router = inject(Router);
  /** Ce que chaque rôle fait le plus souvent : seuls les raccourcis permis s'affichent. */
  readonly raccourcis: Raccourci[] = [
    {libelle: 'Nouveau ticket', lien: '/tickets', icone: 'confirmation_number', permission: 'ACCUEIL.CREATE', ouvrir: true},
    {libelle: 'Nouveau patient', lien: '/patient', icone: 'person_add', permission: 'PATIENTS.CREATE', ouvrir: true},
    {libelle: 'Encaisser', lien: '/caisse', icone: 'point_of_sale', permission: 'CAISSE.CREATE'},
    {libelle: 'Mes consultations', lien: '/consultation', icone: 'medical_services', permission: 'CONSULTATIONS.READ'},
    {libelle: 'Prélèvements', lien: '/laboratoire?etape=DEMANDEE', icone: 'colorize', permission: 'LABORATOIRE.UPDATE'},
    {libelle: 'Saisie des résultats', lien: '/laboratoire?file=saisie', icone: 'edit_note', permission: 'LABORATOIRE.UPDATE'},
    {libelle: 'Validation biologique', lien: '/laboratoire?etape=A_VALIDER', icone: 'fact_check', permission: 'LABORATOIRE.VALIDER'},
    {libelle: 'Délivrer une ordonnance', lien: '/pharmacie', icone: 'medication', permission: 'PHARMACIE.CREATE'},
    {libelle: 'Soins du service', lien: '/soins', icone: 'vaccines', permission: 'SOINS.CREATE'},
    {libelle: 'Suivi prénatal', lien: '/maternite', icone: 'pregnant_woman', permission: 'MATERNITE.CREATE'},
    {libelle: 'Hospitalisation', lien: '/hospitalisation', icone: 'hotel', permission: 'HOSPITALISATION.READ'},
    {libelle: 'Rééducation', lien: '/reeducation', icone: 'accessibility_new', permission: 'REEDUCATION.READ'},
    {libelle: 'Saisir une dépense', lien: '/depenses?action=nouvelle', icone: 'receipt_long', permission: 'DEPENSES.CREATE'},
  ];
  aTraiter?: Carte[];
  /** Personnel de paillasse (hors direction et médecins) : tableau de bord dédié au laboratoire. */
  get paillasse(): boolean {
    const role = this.auth.getUserRole()?.nom;
    return !this.auth.isUserAdmin() && role !== 'MEDECIN'
      && (this.auth.hasPermission('LABORATOIRE.UPDATE') || this.auth.hasPermission('LABORATOIRE.VALIDER'));
  }
  readonly etapesLabo: {etape: EtapeAnalyse; libelle: string; couleur: string}[] = [
    {etape: 'DEMANDEE', libelle: 'À prélever', couleur: '#328e82'},
    {etape: 'PRELEVEE', libelle: 'Prélevées', couleur: '#3b6f91'},
    {etape: 'A_VALIDER', libelle: 'À valider', couleur: '#ad711c'},
    {etape: 'VALIDEE', libelle: 'Validées', couleur: '#15866a'},
    {etape: 'ANNULEE', libelle: 'Annulées', couleur: '#819492'},
  ];
  readonly etatsTickets = [
    {label: 'En attente', couleur: '#b67522'},
    {label: 'Pris en charge / en consultation', couleur: '#3f748d'},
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
  /** Les derniers tickets arrivent page par page : une clinique ancienne en a des dizaines de milliers. */
  totalTickets = 0;
  pageTickets: DemandePage = {page: 0, taille: 10};
  readonly erreurs = new Set<string>();

  ngOnInit(): void {
    this.http.get<Carte[]>('/api/tableau-de-bord/a-traiter', this.optionsApi()).subscribe({
      next: cartes => this.aTraiter = [...cartes].sort((a, b) => this.poids(b) - this.poids(a)), error: () => { this.aTraiter = []; this.erreurs.add('à traiter'); },
    });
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

  /** Bouton du bandeau : la page où ce rôle travaille le plus (le médecin n'est pas envoyé à l'accueil). */
  get pagePrincipale(): {libelle: string; lien: string} | null {
    const pages: [boolean, string, string][] = [
      [this.auth.isUserAdmin(), 'Ouvrir l’accueil', '/tickets'],
      [this.auth.hasPermission('CONSULTATIONS.CREATE'), 'Mes consultations', '/consultation'],
      [this.auth.hasPermission('ACCUEIL.CREATE'), 'Ouvrir l’accueil', '/tickets'],
      [this.auth.hasPermission('CAISSE.CREATE'), 'Ouvrir la caisse', '/caisse'],
      [this.auth.hasPermission('MATERNITE.CREATE'), 'Ouvrir la maternité', '/maternite'],
      [this.auth.hasPermission('SOINS.CREATE'), 'Soins du jour', '/soins'],
      [this.auth.hasPermission('PHARMACIE.CREATE'), 'Ordonnances à servir', '/pharmacie'],
      [this.auth.hasPermission('LABORATOIRE.UPDATE'), 'Ouvrir le laboratoire', '/laboratoire'],
      [this.auth.hasPermission('REEDUCATION.CREATE'), 'Séances de rééducation', '/reeducation'],
      [this.auth.hasPermission('ACCUEIL.READ'), 'Ouvrir l’accueil', '/tickets'],
    ];
    const page = pages.find(p => p[0]);
    return page ? {libelle: page[1], lien: page[2]} : null;
  }

  get raccourcisVisibles(): Raccourci[] {
    const vus = new Set<string>();
    return this.raccourcis.filter(r => this.auth.hasPermission(r.permission) && !vus.has(r.lien) && vus.add(r.lien)).slice(0, 6);
  }

  /** Salutation selon le rôle : la page parle à la personne, pas à « la clinique ». */
  get accroche(): string {
    if (this.auth.isUserAdmin()) return 'Vue d’ensemble de la structure et de ce qui attend une décision.';
    if (this.auth.isUserMedecin()) return 'Vos patients, vos demandes au laboratoire et vos consultations.';
    if (this.auth.hasPermission('CAISSE.CREATE')) return 'Les patients qui attendent à la caisse et les encaissements du jour.';
    if (this.auth.hasPermission('LABORATOIRE.UPDATE')) return 'Les prélèvements, analyses et validations qui vous attendent.';
    if (this.auth.hasPermission('ACCUEIL.CREATE')) return 'L’accueil des patients et les tickets du jour.';
    return 'Ce qui vous concerne aujourd’hui.';
  }

  /** Chaque point signalé est nommé et cliquable : on n'a jamais à chercher ce que « 1 point » veut dire. */
  get pointsAttention(): Carte[] { return (this.aTraiter ?? []).filter(c => c.ton !== 'info' && c.valeur > 0); }

  /** Ce qui attend une action d'abord, les compteurs à zéro ensuite. */
  private poids(c: Carte): number { return c.valeur === 0 ? 0 : c.ton === 'urgent' ? 3 : c.ton === 'attention' ? 2 : 1; }

  url(lien: string): UrlTree { return this.router.parseUrl(lien); }

  get indicateursVisibles(): Indicateur[] {
    return this.indicateurs.filter(indicateur => this.auth.hasPermission(indicateur.permission));
  }

  get maximumDemandes(): number {
    return Math.max(1, ...Object.values(this.demandes ?? {}));
  }

  private optionsApi() {
    return {headers: {Authorization: `Bearer ${jetonWeb()}`}};
  }

  chargerTickets(demande = this.pageTickets): void {
    this.pageTickets = demande;
    this.ticketsApi.getTicketsPage('', demande.page, demande.taille).subscribe({
      next: ({contenu, total}) => {
        this.erreurs.delete('tickets');
        this.tickets = contenu;
        this.totalTickets = total;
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

  /** Après une prise en charge, une remise ou une clôture : la liste et les compteurs se mettent à jour. */
  ticketChange(): void {
    this.chargerTickets();
    this.chargerEtats();
  }

}
