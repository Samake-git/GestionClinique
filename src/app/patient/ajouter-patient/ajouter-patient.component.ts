import { Component, Inject } from '@angular/core';
import { FormGroup, FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { PatientService } from '../../service/patient.service';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatNativeDateModule, MatOption } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../service/auth.service';
import { Patient } from '../../interfaces/patient.model';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-ajouter-patient',
  standalone: true,
  imports: [CommonModule,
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
  templateUrl: './ajouter-patient.component.html',
  styleUrl: './ajouter-patient.component.css'
})
export class AjouterPatientComponent {

  patientForm!: FormGroup;
  selectedFile?: File;
  isEditMode: boolean = false;
  etape = 0;
  envoi = false;
  erreur = '';
  private readonly champsEtapes = [
    ['nom', 'prenom', 'sexe', 'age'],
    ['phone', 'email', 'adresse'],
    ['username', 'motDePasse'],
  ];

  constructor(
    private fb: FormBuilder,
    private patientService: PatientService,
    private dialogRef: MatDialogRef<AjouterPatientComponent>,
    readonly auth: AuthService,
    @Inject(MAT_DIALOG_DATA) public data: any // Pour passer des données si nécessaire
  ) {}

  ngOnInit(): void {
    this.isEditMode = Boolean(this.data?.id);
    this.initForm();

    if (this.isEditMode) {
      this.patientForm.patchValue({ ...this.data, motDePasse: '' });
      if (!this.auth.isUserAdmin()) this.patientForm.get('motDePasse')?.disable();
    }
  }

  initForm(): void {
    this.patientForm = this.fb.group({
      nom: ['', Validators.required],
      prenom: ['', Validators.required],
      username: ['', Validators.required],
      motDePasse: ['', this.isEditMode ? Validators.minLength(7) : [Validators.required, Validators.minLength(7)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', Validators.required],
      sexe: ['', Validators.required],
      adresse: ['', Validators.required],
      age: [null, [Validators.required, Validators.min(0), Validators.max(130)]],
      poids: [''],
      ethenie: [''],
      photos: [null]
    });
  }

  onFileSelected(event: Event): void {
    const fichier = (event.target as HTMLInputElement).files?.[0];
    if (fichier && (!['image/png', 'image/jpeg'].includes(fichier.type) || fichier.size > 2_000_000)) {
      this.erreur = 'La photo doit être au format PNG ou JPEG et peser moins de 2 Mo.';
      (event.target as HTMLInputElement).value = '';
      return;
    }
    this.selectedFile = fichier;
    this.erreur = '';
    this.patientForm.patchValue({ photos: this.selectedFile });
  }

  suivant(): void {
    const invalides = this.champsEtapes[this.etape].filter(nom => {
      const champ = this.patientForm.get(nom);
      champ?.markAsTouched();
      return champ?.invalid;
    });
    if (invalides.length) {
      this.erreur = 'Complétez les champs requis de cette étape avant de continuer.';
      return;
    }
    this.erreur = '';
    this.etape = Math.min(this.etape + 1, 2);
  }

  precedent(): void {
    this.erreur = '';
    this.etape = Math.max(this.etape - 1, 0);
  }

  onSubmit(): void {
    if (this.etape !== 2 || this.envoi) return;
    if (this.patientForm.invalid) {
      this.patientForm.markAllAsTouched();
      this.erreur = 'Vérifiez les informations saisies avant d’enregistrer.';
      return;
    }
    this.envoi = true;
    this.erreur = '';
    const patient = this.patientForm.value as Patient;

      if (this.isEditMode) {
        patient.id = this.data.id; // Ajoutez l'ID pour la mise à jour
        this.patientService.updatePatient(patient, this.selectedFile).pipe(finalize(() => this.envoi = false)).subscribe(
          () => {
            this.dialogRef.close(true);
          },
          error => {
            this.erreur = error.status === 409 ? 'Cet email ou cet identifiant est déjà utilisé.' : 'Modification impossible. Vérifiez les données et la connexion.';
          }
        );
      } else {
        this.patientService.addPatient(patient, this.selectedFile).pipe(finalize(() => this.envoi = false)).subscribe(
          () => {
            this.dialogRef.close(true);
          },
          error => {
            this.erreur = error.status === 409 ? 'Cet email ou cet identifiant est déjà utilisé.' : 'Création impossible. Vérifiez les données et la connexion.';
          }
        );
      }
  }

  onCancel(): void {
    this.dialogRef.close(); // Ferme la modale en cas d'annulation
  }

}
