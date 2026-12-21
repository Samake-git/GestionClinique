import { Component, Inject } from '@angular/core';
import { FormGroup, FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { PatientService } from '../../service/patient.service';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../service/auth.service';
import { Patient } from '../../interfaces/patient.model';
import { finalize } from 'rxjs';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { emailVisible } from '../../shared/identite';

/** Une date de naissance ne peut être ni future ni antérieure à 130 ans. */
function dateNonFuture(controle: AbstractControl): ValidationErrors | null {
  if (!controle.value) return null;
  const date = new Date(controle.value);
  const limite = new Date();
  limite.setFullYear(limite.getFullYear() - 130);
  return isNaN(date.getTime()) || date > new Date() || date < limite ? {dateNaissance: true} : null;
}

import { CalendrierComponent } from '../../shared/calendrier.component';
@Component({
  selector: 'app-ajouter-patient',
  standalone: true,
  imports: [CalendrierComponent, CommonModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatDatepickerModule,
    MatNativeDateModule,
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
  /** Fiche qui ressemble à un patient déjà enregistré : la création attend une confirmation. */
  doublon = false;
  private confirmerDoublon = false;
  erreur = '';
  readonly groupesSanguins = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  private readonly champsEtapes = [
    ['nom', 'prenom', 'sexe', 'dateNaissance', 'age'],
    ['phone', 'email', 'adresse', 'contactUrgenceTelephone'],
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
    // Création depuis l'accueil : ce qui a été tapé dans la recherche pré-remplit la fiche.
    if (!this.isEditMode && this.data?.prefill) this.patientForm.patchValue(this.data.prefill);

    if (this.isEditMode) {
      const patient = this.data as Patient;
      const estimee = !!patient.dateNaissanceEstimee || !patient.dateNaissance;
      this.patientForm.patchValue({
        ...patient, motDePasse: '',
        email: emailVisible(patient.email),
        username: /\.invalid$/i.test(patient.username ?? '') ? '' : patient.username,
        dateNaissanceEstimee: estimee,
        dateNaissance: estimee ? '' : patient.dateNaissance,
        age: estimee ? (patient.ageActuel ?? patient.age ?? null) : null,
      });
    }
    // Groupe sanguin et poids relèvent du dossier médical : en modification, seuls les soignants (ou la direction) les changent.
    if (this.isEditMode && this.donneesCliniquesVerrouillees) {
      this.patientForm.get('groupeSanguin')?.disable();
      this.patientForm.get('poids')?.disable();
    }
    this.appliquerModeNaissance();
    this.patientForm.get('dateNaissanceEstimee')?.valueChanges.subscribe(() => this.appliquerModeNaissance());
  }

  get donneesCliniquesVerrouillees(): boolean {
    return this.isEditMode && !this.auth.isUserAdmin() && !this.auth.hasPermission('DOSSIER.UPDATE');
  }

  get dateEstimee(): boolean {
    return !!this.patientForm.get('dateNaissanceEstimee')?.value;
  }

  get aujourdhui(): string {
    return new Date().toISOString().slice(0, 10);
  }

  /** Âge affiché à côté de la date saisie : « 8 mois », « 34 ans ». */
  get apercuAge(): string {
    const valeur = this.patientForm.get('dateNaissance')?.value;
    if (!valeur || this.dateEstimee) return '';
    const naissance = new Date(valeur), maintenant = new Date();
    if (isNaN(naissance.getTime()) || naissance > maintenant) return '';
    let mois = (maintenant.getFullYear() - naissance.getFullYear()) * 12 + maintenant.getMonth() - naissance.getMonth();
    if (maintenant.getDate() < naissance.getDate()) mois--;
    if (mois < 1) return 'Nouveau-né';
    return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
  }

  /** Date exacte, ou âge approximatif quand la date de naissance est inconnue. */
  private appliquerModeNaissance(): void {
    const date = this.patientForm.get('dateNaissance')!;
    const age = this.patientForm.get('age')!;
    if (this.dateEstimee) {
      date.clearValidators();
      age.setValidators([Validators.required, Validators.min(0), Validators.max(130)]);
    } else {
      date.setValidators([Validators.required, dateNonFuture]);
      age.clearValidators();
    }
    date.updateValueAndValidity({emitEvent: false});
    age.updateValueAndValidity({emitEvent: false});
  }

  initForm(): void {
    this.patientForm = this.fb.group({
      nom: ['', Validators.required],
      prenom: ['', Validators.required],
      username: ['', Validators.maxLength(100)],
      motDePasse: [''],
      email: ['', [Validators.email, Validators.maxLength(150)]],
      phone: ['', Validators.required],
      sexe: ['', Validators.required],
      adresse: ['', Validators.required],
      dateNaissance: [''],
      dateNaissanceEstimee: [false],
      age: [null as number | null],
      groupeSanguin: [''],
      profession: ['', Validators.maxLength(120)],
      contactUrgenceNom: ['', Validators.maxLength(120)],
      contactUrgenceTelephone: ['', Validators.maxLength(30)],
      contactUrgenceLien: ['', Validators.maxLength(60)],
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
    this.hautDeFenetre();
  }

  precedent(): void {
    this.erreur = '';
    this.etape = Math.max(this.etape - 1, 0);
    this.hautDeFenetre();
  }

  /** Nouvelle étape : la fenêtre remonte en haut, sinon on arrive au milieu des champs. */
  private hautDeFenetre(): void {
    setTimeout(() => document.querySelector('.mat-mdc-dialog-surface, .mat-mdc-dialog-content')?.scrollTo({top: 0}));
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
    if (patient.dateNaissanceEstimee) patient.dateNaissance = null;
    else patient.age = null as unknown as number;

      if (this.isEditMode) {
        patient.id = this.data.id; // Ajoutez l'ID pour la mise à jour
        this.patientService.updatePatient(patient, this.selectedFile).pipe(finalize(() => this.envoi = false)).subscribe(
          () => {
            this.dialogRef.close(true);
          },
          error => {
            this.erreur = this.message(error, 'Modification impossible. Vérifiez les données et la connexion.');
          }
        );
      } else {
        this.patientService.addPatient(patient, this.selectedFile, this.confirmerDoublon).pipe(finalize(() => this.envoi = false)).subscribe(
          cree => {
            // La fiche d'accès (identifiant + mot de passe provisoire) s'affiche sur la liste, prête à imprimer.
            this.dialogRef.close(cree ?? true);
          },
          error => {
            this.doublon = error?.status === 409 && typeof error?.error === 'string' && error.error.startsWith('DOUBLON|');
            this.erreur = this.message(error, 'Création impossible. Vérifiez les données et la connexion.');
          }
        );
      }
  }

  private message(error: any, defaut: string): string {
    if (typeof error?.error === 'string' && error.error && error.status < 500) return error.error.replace(/^DOUBLON\|/, '');
    return error?.status === 409 ? 'Cet e-mail ou cet identifiant est déjà utilisé.'
      : error?.status === 400 ? 'Vérifiez la date de naissance, l’âge et le groupe sanguin.' : defaut;
  }

  /** La personne confirme qu'il s'agit d'un autre patient (homonyme) : la fiche est créée. */
  creerQuandMeme(): void {
    this.confirmerDoublon = true;
    this.doublon = false;
    this.erreur = '';
    this.onSubmit();
  }

  onCancel(): void {
    this.dialogRef.close(); // Ferme la modale en cas d'annulation
  }

}
