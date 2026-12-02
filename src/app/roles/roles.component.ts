import { Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { RoleType } from '../interfaces/user';
import { RoleTypeService } from '../service/roleType.service';

/**
 * Rôles du système, en lecture seule : le serveur refuse leur création, modification ou suppression.
 * Les permissions de chaque rôle se règlent dans « Droits d'accès ».
 */
@Component({
  selector: 'app-roles',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  templateUrl: './roles.component.html',
  styleUrl: './roles.component.css',
})
export class RolesComponent implements OnInit {
  private readonly roleTypeService = inject(RoleTypeService);
  roleTypes: RoleType[] = [];
  chargement = true;
  erreur = false;

  ngOnInit(): void { this.loadRoleTypes(); }

  loadRoleTypes(): void {
    this.chargement = true;
    this.erreur = false;
    this.roleTypeService.getAllRoleTypes().pipe(finalize(() => this.chargement = false)).subscribe({
      next: roles => this.roleTypes = roles,
      error: () => this.erreur = true,
    });
  }

  libelle(nom: string): string {
    const n = (nom || '').toLowerCase();
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
}
