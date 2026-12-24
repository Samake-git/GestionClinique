import { libelleRole } from '../../shared/libelle-role';
import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { finalize, forkJoin, of } from 'rxjs';
import { RoleType } from '../../interfaces/user';
import { Department } from '../../interfaces/department.model';
import { Utilisateurs } from '../../interfaces/personnels.model';
import { Utilisateur } from '../../interfaces/Utilisateur';
import { Permission } from '../../interfaces/permission.model';
import { PermissionPickerComponent } from '../../shared/permission-picker.component';
import { UserService } from '../../service/user.service';

@Component({
  selector: 'app-ajouter-utilisateur',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatButtonModule, CommonModule, PermissionPickerComponent],
  templateUrl: './ajouter-utilisateur.component.html',
  styleUrl: './ajouter-utilisateur.component.css'
})
export class AjouterUtilisateurComponent implements OnInit {
  readonly libelleRole = libelleRole;
  readonly utilisateurForm;
  readonly selectedPermissions: Set<Permission>;
  roles: RoleType[] = [];
  departements: Department[] = [];
  permissionCatalog: Permission[] = [];
  isLoading = true;
  loadError = false;
  isSaving = false;
  errorMessage = '';
  private selectedFile?: File;

  constructor(
    fb: FormBuilder,
    private utilisateurService: UserService,
    private dialogRef: MatDialogRef<AjouterUtilisateurComponent>,
    @Inject(MAT_DIALOG_DATA) readonly data: Utilisateurs | null
  ) {
    this.selectedPermissions = new Set(data?.permissions ?? []);
    this.utilisateurForm = fb.nonNullable.group({
      nom: [data?.nom ?? '', Validators.required],
      prenom: [data?.prenom ?? '', Validators.required],
      username: [data?.username ?? '', Validators.required],
      motDePasse: ['', data ? Validators.minLength(12) : [Validators.required, Validators.minLength(12)]],
      email: [data?.email ?? '', [Validators.required, Validators.email]],
      phone: [data?.phone ?? '', Validators.required],
      sexe: [data?.sexe ?? '', Validators.required],
      adresse: [data?.adresse ?? '', Validators.required],
      specialite: [data?.specialite ?? ''],
      numeroOrdre: [data?.numeroOrdre ?? '', Validators.maxLength(40)],
      roleType: [data?.roleType?.id ?? 0, Validators.min(1)],
      department: [data?.departement?.id ?? 0, Validators.min(1)],
      // Par défaut, le compte reçoit les droits de son rôle : un choix « à la main » vide ne donnait aucun droit.
      permissionsPersonnalisees: [data?.permissionsPersonnalisees ?? false],
    });
  }

  get isAdminRole(): boolean {
    const roleId = this.utilisateurForm.controls.roleType.value;
    return this.roles.some(role => role.id === roleId && role.nom === 'ADMIN');
  }

  /** Un réceptionniste ne peut pas recevoir le droit d'annuler un encaissement. */
  get interdites(): Permission[] {
    const roleId = Number(this.utilisateurForm.controls.roleType.value);
    return this.roles.some(role => role.id === roleId && role.nom === 'RECEPTIONNISTE') ? ['CAISSE.UPDATE'] : [];
  }

  ngOnInit(): void {
    this.loadOptions();
    // Choix des droits à la main : on part des droits du rôle, à ajuster, plutôt que d'une liste vide.
    const c = this.utilisateurForm.controls;
    c.permissionsPersonnalisees.valueChanges.subscribe(perso => { if (perso) this.partirDuRole(); });
    c.roleType.valueChanges.subscribe(() => { if (c.permissionsPersonnalisees.value) this.partirDuRole(); });
  }

  private partirDuRole(): void {
    const role = this.roles.find(r => r.id === Number(this.utilisateurForm.controls.roleType.value));
    if (!role || role.nom === 'ADMIN') return;
    this.utilisateurService.getRoleDefaults(role.nom).subscribe(codes => {
      this.selectedPermissions.clear();
      codes.forEach(code => this.selectedPermissions.add(code));
    });
  }

  loadOptions(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin({
      roles: this.utilisateurService.getRoles(),
      departements: this.utilisateurService.getDepartements(),
      permissions: this.data ? of([]) : this.utilisateurService.getPermissionCatalog(),
    }).pipe(finalize(() => this.isLoading = false)).subscribe({
      next: ({roles, departements, permissions}) => {
        this.roles = roles.filter(role => role.nom !== 'PATIENT');
        this.departements = departements;
        this.permissionCatalog = permissions;
      },
      error: () => this.loadError = true,
    });
  }

  onFileSelected(event: Event): void {
    this.selectedFile = (event.target as HTMLInputElement).files?.[0];
  }

  onSubmit(): void {
    if (this.utilisateurForm.invalid || this.isLoading || this.loadError || this.isSaving) {
      this.utilisateurForm.markAllAsTouched();
      return;
    }

    const {roleType, department, permissionsPersonnalisees, ...profile} = this.utilisateurForm.getRawValue();
    if (!this.data && !this.isAdminRole && permissionsPersonnalisees && this.selectedPermissions.size === 0) {
      this.errorMessage = 'Ce compte n’aurait aucun droit : cochez au moins une action, ou choisissez « Utiliser les droits du rôle ».';
      return;
    }
    const utilisateur: Utilisateur = {
      ...profile,
      id: this.data?.id,
      RoleType: {id: roleType},
      Department: {id: department},
      permissions: this.data ? undefined : !this.isAdminRole && permissionsPersonnalisees ? Array.from(this.selectedPermissions) : null,
    };

    this.errorMessage = '';
    this.isSaving = true;
    const request = this.data
      ? this.utilisateurService.updateUser(utilisateur, this.selectedFile)
      : this.utilisateurService.ajouterUtilisateur(utilisateur, this.selectedFile);
    request.pipe(finalize(() => this.isSaving = false)).subscribe({
      next: () => this.dialogRef.close(true),
      error: (error: HttpErrorResponse) => {
        this.errorMessage = error.status === 409
          ? 'Impossible d’enregistrer ce compte. Vérifiez si l’adresse e-mail ou l’identifiant est déjà utilisé.'
          : 'Enregistrement impossible. Vérifiez les informations saisies puis réessayez.';
      },
    });
  }

  onCancel(): void {
    this.dialogRef.close();
  }
}
