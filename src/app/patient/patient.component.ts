import { FusionPatientsComponent } from './fusion/fusion-patients.component';
import { messageErreur } from '../shared/message-erreur';
import { ConfirmationService } from '../shared/confirmation.service';
import { DemandePage, TablePagesComponent } from '../shared/table-pages.component';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../service/auth.service';
import { MatDialog } from '@angular/material/dialog';
import { Patient } from '../interfaces/patient.model';
import { PatientService } from '../service/patient.service';
import { AjouterPatientComponent } from './ajouter-patient/ajouter-patient.component';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { debounceTime, distinctUntilChanged, finalize, Subject, Subscription } from 'rxjs';
import { GuideComponent } from '../shared/guide.component';
import { AccesPortail, AccesPortailComponent, TitulaireAcces } from '../shared/acces-portail.component';
import { HistoriqueComponent } from '../shared/historique.component';
import { FicheIdentiteComponent } from '../shared/fiche-identite.component';
import { emailVisible, libelleAge, libelleSexe } from '../shared/identite';
import { MatSnackBar } from '@angular/material/snack-bar';

@Component({
  selector: 'app-patient',
  standalone: true,
  imports: [FusionPatientsComponent, HistoriqueComponent, GuideComponent, AccesPortailComponent, FicheIdentiteComponent, TablePagesComponent, CommonModule, RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatDatepickerModule,
    MatNativeDateModule,
    ReactiveFormsModule,],
  templateUrl: './patient.component.html',
  styleUrl: './patient.component.css'
})
export class PatientComponent {
  private readonly confirmations = inject(ConfirmationService);
  readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private readonly saisies = new Subject<string>();
  private requete?: Subscription;
  /** Page courante seulement : la recherche et la pagination sont faites par le serveur. */
  visibles: Patient[] = [];
  total = 0;
  recherche = '';
  page: DemandePage = {page: 0, taille: 25};
  premierChargement = true;
  chargement = true;
  erreur = '';
  /** Fiche d'accès à remettre au patient (création ou nouvel accès). */
  acces: AccesPortail | null = null;
  /** Patient dont on affiche l'historique (qui a créé, modifié, quand). */
  historique: Patient | null = null;
  titulaire: TitulaireAcces | null = null;
  reinitialisation?: number;
  readonly sexe = libelleSexe;
  readonly email = emailVisible;
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  /** Patient tout juste créé : l'étape suivante (créer son ticket) est proposée. */
  nouveauPatient: Patient | null = null;

  constructor(private dialog: MatDialog, private patientService: PatientService) {}

  ngOnInit(): void {
    this.saisies.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroy)).subscribe(terme => {
      this.recherche = terme;
      this.page = {...this.page, page: 0};
      this.loadPatients();
    });
    this.loadPatients();
    // Raccourci « Nouveau patient » du tableau de bord : le formulaire s'ouvre tout de suite.
    if (typeof history !== 'undefined' && history.state?.ouvrirCreation && this.auth.hasPermission('PATIENTS.CREATE')) {
      history.replaceState({...history.state, ouvrirCreation: null}, '');
      setTimeout(() => this.openDialog());
    }
  }

  loadPatients(): void {
    this.chargement = true;
    this.erreur = '';
    this.requete?.unsubscribe();
    this.requete = this.patientService.getPatientsPage(this.recherche.trim(), this.page.page, this.page.taille)
      .pipe(finalize(() => { this.chargement = false; this.premierChargement = false; })).subscribe({
        next: resultat => { this.visibles = resultat.contenu; this.total = resultat.total; },
        error: () => this.erreur = 'Impossible de charger les patients.',
      });
  }

  filtrer(recherche: string): void { this.saisies.next(recherche); }

  get peutVoirDossier(): boolean { return this.auth.peutOuvrirDossier(); }

  /** « 8 mois » avant deux ans, sinon en années ; « ≈ » quand l'âge est approximatif. */
  libelleAge(patient: Patient): string { return libelleAge(patient) || '—'; }

  changerPage(demande: DemandePage): void {
    this.page = demande;
    this.loadPatients();
  }

  openDialog(patient?: Patient): void {
    const dialogRef = this.dialog.open(AjouterPatientComponent, {
      width: '720px',
      maxWidth: '95vw',
      data: patient // Passer les données du patient à modifier, si nécessaire
    });

    dialogRef.afterClosed().subscribe(saved => {
      if (!saved) return;
      this.loadPatients();
      const cree = typeof saved === 'object' ? saved as Patient : null;
      if (!cree) return;
      this.nouveauPatient = cree;
      if (cree.accesPortail) this.montrerAcces(cree, cree.accesPortail);
      else this.proposerTicket();
    });
  }

  /** Patient qui a perdu son mot de passe : nouvel accès provisoire, à changer à la prochaine connexion. */
  reinitialiserAcces(patient: Patient): void {
    if (this.reinitialisation) return;
    this.confirmations.confirmer({titre: `Nouvel accès au portail pour ${patient.prenom} ${patient.nom} ?`, bouton: 'Créer un mot de passe provisoire',
      texte: 'L’ancien mot de passe ne fonctionnera plus. Le patient devra choisir le sien à sa prochaine connexion.'}).subscribe(ok => {
      if (!ok) return;
      this.reinitialisation = patient.id;
      this.patientService.reinitialiserAcces(patient.id).pipe(finalize(() => this.reinitialisation = undefined)).subscribe({
        next: acces => this.montrerAcces(patient, acces),
        error: e => this.snackBar.open(messageErreur(e, 'Impossible de créer un nouvel accès.'), 'Fermer', {duration: 5000}),
      });
    });
  }

  private montrerAcces(patient: Patient, acces: AccesPortail): void {
    this.titulaire = {prenom: patient.prenom, nom: patient.nom, numeroDossier: patient.numeroDossier};
    this.acces = acces;
  }

  fermerAcces(): void {
    this.acces = null;
    this.titulaire = null;
    this.proposerTicket();
  }

  /** Après la création d'une fiche : « Étape suivante : créer son ticket » (accueil → caisse → triage → consultation). */
  private proposerTicket(): void {
    const p = this.nouveauPatient;
    this.nouveauPatient = null;
    if (!p || !this.auth.hasPermission('ACCUEIL.CREATE')) return;
    this.snackBar.open(`Fiche de ${p.prenom} ${p.nom} créée. Étape suivante : son ticket d’accueil.`, 'Créer le ticket', {duration: 10000})
      .onAction().subscribe(() => void this.router.navigate(['/tickets'], {state: {nouveauTicketPour: {
        id: p.id, nom: p.nom, prenom: p.prenom, phone: p.phone, numeroDossier: p.numeroDossier, sexe: p.sexe,
        age: p.ageActuel ?? p.age, dateNaissance: p.dateNaissance, dateNaissanceEstimee: p.dateNaissanceEstimee}}}));
  }

  editPatient(patient: Patient): void {
    this.openDialog(patient); // Ouvrir le dialogue en mode édition
  }

  /** Fiche en double dont la fusion est en cours de préparation. */
  fusion: Patient | null = null;

  apresFusion(message: string): void {
    this.fusion = null;
    this.snackBar.open(message, 'OK', {duration: 8000});
    this.loadPatients();
  }

  deletePatient(id: number): void {
    this.confirmations.confirmer({titre: 'Supprimer ce patient ?', texte: 'Le dossier du patient sera supprimé définitivement.', bouton: 'Supprimer', danger: true}).subscribe(ok => {
      if (!ok) return;
      this.patientService.deletePatient(id).subscribe({
        next: () => { this.loadPatients(); this.snackBar.open('Fiche supprimée.', 'OK', {duration: 4000}); },
        error: e => this.snackBar.open(messageErreur(e, e?.status === 409 || e?.status === 500
          ? 'Ce patient a déjà des visites ou des factures : sa fiche ne peut pas être supprimée. Pour un doublon, utilisez la fusion.'
          : 'La fiche n’a pas pu être supprimée.'), 'OK', {duration: 9000}),
      });
    });
  }


}
