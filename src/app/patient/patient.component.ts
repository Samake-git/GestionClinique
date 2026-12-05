import { ConfirmationService } from '../shared/confirmation.service';
import { DemandePage, TablePagesComponent } from '../shared/table-pages.component';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../service/auth.service';
import { MatDialog, MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { Patient } from '../interfaces/patient.model';
import { PatientService } from '../service/patient.service';
import { AjouterPatientComponent } from './ajouter-patient/ajouter-patient.component';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatNativeDateModule, MatOption } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { debounceTime, distinctUntilChanged, finalize, Subject, Subscription } from 'rxjs';
import { GuideComponent } from '../shared/guide.component';

@Component({
  selector: 'app-patient',
  standalone: true,
  imports: [GuideComponent, TablePagesComponent, CommonModule, RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatSelect,
    MatDialogActions,
    MatDialogContent,
    MatOption,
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

  constructor(private dialog: MatDialog, private patientService: PatientService) {}

  ngOnInit(): void {
    this.saisies.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroy)).subscribe(terme => {
      this.recherche = terme;
      this.page = {...this.page, page: 0};
      this.loadPatients();
    });
    this.loadPatients();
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

  get peutVoirDossier(): boolean { return this.auth.hasPermission('DOSSIER.READ'); }

  /** « 8 mois » avant deux ans, sinon en années ; « ≈ » quand la date de naissance est approximative. */
  libelleAge(patient: Patient): string {
    if (!patient.dateNaissance) return patient.age ? `${patient.age} ans` : '—';
    const naissance = new Date(patient.dateNaissance), maintenant = new Date();
    let mois = (maintenant.getFullYear() - naissance.getFullYear()) * 12 + maintenant.getMonth() - naissance.getMonth();
    if (maintenant.getDate() < naissance.getDate()) mois--;
    const prefixe = patient.dateNaissanceEstimee ? '≈ ' : '';
    if (mois < 1) return 'Nouveau-né';
    return prefixe + (mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`);
  }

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
      if (saved) this.loadPatients();
    });
  }

  editPatient(patient: Patient): void {
    this.openDialog(patient); // Ouvrir le dialogue en mode édition
  }

  deletePatient(id: number): void {
    this.confirmations.confirmer({titre: 'Supprimer ce patient ?', texte: 'Le dossier du patient sera supprimé définitivement.', bouton: 'Supprimer', danger: true}).subscribe(ok => {
      if (!ok) return;
      this.patientService.deletePatient(id).subscribe(() => {
        this.loadPatients(); // Rechargez la liste après la suppression
      });
    });
  }


}
