import { libelleRole } from '../shared/libelle-role';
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

  readonly libelle = libelleRole;

  /** Ce que fait chaque métier dans l'application, plutôt qu'un numéro qui ne dit rien. */
  private static readonly AIDES: Record<string, string> = {
    ADMIN: 'Gère toute la structure', MEDECIN: 'Consulte, prescrit, suit ses patients', RECEPTIONNISTE: 'Accueille, crée les tickets et les fiches',
    CAISSIER: 'Encaisse et clôture la caisse', LABORANTIN: 'Prélève, analyse, rend les résultats', PHARMACIEN: 'Délivre et suit le stock',
    INFIRMIER: 'Fait les soins et la surveillance', SAGE_FEMME: 'Suit les grossesses et les accouchements', KINESITHERAPEUTE: 'Fait les bilans et les séances',
    COMPTABLE: 'Consulte la caisse et les dépenses', PATIENT: 'Voit ses résultats dans l’application mobile',
  };
  aide(nom: string): string { return RolesComponent.AIDES[nom] ?? ''; }
}
