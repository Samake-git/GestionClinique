import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogActions, MatDialogContent, MatDialogRef, MatDialogTitle } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { finalize, forkJoin } from 'rxjs';
import { RoleType } from '../../interfaces/user';
import { Department } from '../../interfaces/department.model';
import { Utilisateurs } from '../../interfaces/personnels.model';
import { Utilisateur } from '../../interfaces/Utilisateur';
import { Permission, permissionActionLabels, permissionServiceLabels } from '../../interfaces/permission.model';
import { UserService } from '../../service/user.service';

@Component({
  selector: 'app-ajouter-utilisateur',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogTitle, MatDialogContent, MatDialogActions, MatButtonModule, CommonModule],
  templateUrl: './ajouter-utilisateur.component.html',
  styleUrl: './ajouter-utilisateur.component.css'
})
export class AjouterUtilisateurComponent implements OnInit {
  readonly utilisateurForm;
  readonly selectedPermissions: Set<Permission>;
  roles: RoleType[] = [];
  departements: Department[] = [];
  permissionGroups: { label: string; actions: { code: Permission; label: string }[] }[] = [];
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
      motDePasse: ['', data ? Validators.minLength(7) : [Validators.required, Validators.minLength(7)]],
      email: [data?.email ?? '', [Validators.required, Validators.email]],
      phone: [data?.phone ?? '', Validators.required],
      sexe: [data?.sexe ?? '', Validators.required],
      adresse: [data?.adresse ?? '', Validators.required],
      specialite: [data?.specialite ?? ''],
      roleType: [data?.roleType?.id ?? 0, Validators.min(1)],
      department: [data?.departement?.id ?? 0, Validators.min(1)],
      permissionsPersonnalisees: [data?.permissionsPersonnalisees ?? !data],
    });
  }

  get isAdminRole(): boolean {
    const roleId = this.utilisateurForm.controls.roleType.value;
    return this.roles.some(role => role.id === roleId && role.nom === 'ADMIN');
  }

  ngOnInit(): void {
    this.loadOptions();
  }

  loadOptions(): void {
    this.isLoading = true;
    this.loadError = false;
    forkJoin({
      roles: this.utilisateurService.getRoles(),
      departements: this.utilisateurService.getDepartements(),
      permissions: this.utilisateurService.getPermissionCatalog(),
    }).pipe(finalize(() => this.isLoading = false)).subscribe({
      next: ({roles, departements, permissions}) => {
        this.roles = roles.filter(role => role.nom !== 'PATIENT');
        this.departements = departements;
        const groups = new Map<string, {code: Permission; label: string}[]>();
        for (const code of permissions) {
          const [service, action] = code.split('.');
          const actions = groups.get(service) ?? [];
          actions.push({code, label: permissionActionLabels[code] ?? permissionActionLabels[action] ?? action});
          groups.set(service, actions);
        }
        this.permissionGroups = Array.from(groups, ([service, actions]) => ({
          label: permissionServiceLabels[service] ?? service,
          actions,
        }));
      },
      error: () => this.loadError = true,
    });
  }

  setPermission(permission: Permission, event: Event): void {
    if ((event.target as HTMLInputElement).checked) {
      this.selectedPermissions.add(permission);
    } else {
      this.selectedPermissions.delete(permission);
    }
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
    const utilisateur: Utilisateur = {
      ...profile,
      id: this.data?.id,
      RoleType: {id: roleType},
      Department: {id: department},
      permissions: !this.isAdminRole && permissionsPersonnalisees ? Array.from(this.selectedPermissions) : null,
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
