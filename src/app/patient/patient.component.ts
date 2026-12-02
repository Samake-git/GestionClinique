import { TablePagesComponent } from '../shared/table-pages.component';
import { Component, inject } from '@angular/core';
import { AuthService } from '../service/auth.service';
import { MatDialog, MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { Patient } from '../interfaces/patient.model';
import { PatientService } from '../service/patient.service';
import { AjouterPatientComponent } from './ajouter-patient/ajouter-patient.component';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatNativeDateModule, MatOption } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-patient',
  standalone: true,
  imports: [TablePagesComponent, CommonModule,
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
  readonly auth = inject(AuthService);
  patients: Patient[] = []; 
  visibles: Patient[] = [];
  recherche = '';
  chargement = true;
  erreur = '';

  constructor(private dialog: MatDialog, private patientService: PatientService) {}

  ngOnInit(): void {
    this.loadPatients();
  }

  loadPatients(): void {
    this.chargement = true;
    this.erreur = '';
    this.patientService.getPatients().pipe(finalize(() => this.chargement = false)).subscribe({
      next: data => {
        this.patients = data;
        this.filtrer(this.recherche);
      },
      error: () => this.erreur = 'Impossible de charger les patients.',
    });
  }

  filtrer(recherche: string): void {
    this.recherche = recherche;
    const terme = recherche.trim().toLocaleLowerCase('fr');
    this.visibles = this.patients.filter(patient => [patient.id, patient.prenom, patient.nom, patient.phone, patient.email]
      .join(' ').toLocaleLowerCase('fr').includes(terme));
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
    if (confirm('Êtes-vous sûr de vouloir supprimer ce patient ?')) {
      this.patientService.deletePatient(id).subscribe(() => {
        this.loadPatients(); // Rechargez la liste après la suppression
      });
    }
  }


}
