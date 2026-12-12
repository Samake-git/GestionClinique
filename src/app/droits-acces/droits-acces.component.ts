import { ConfirmationService } from '../shared/confirmation.service';
import { afterNextRender, Component, ElementRef, inject, Injector, OnInit, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { Permission } from '../interfaces/permission.model';
import { Utilisateurs } from '../interfaces/personnels.model';
import { UserService } from '../service/user.service';
import { PermissionPickerComponent } from '../shared/permission-picker.component';
import { TablePagesComponent } from '../shared/table-pages.component';
import { GuideComponent } from '../shared/guide.component';

const libellesRoles: Record<string, string> = {
  ADMIN: 'Administration',
  RECEPTIONNISTE: 'Réception',
  MEDECIN: 'Médecin',
  LABORANTIN: 'Laborantin',
  INFIRMIER: 'Infirmier',
  SAGE_FEMME: 'Sage-femme',
  KINESITHERAPEUTE: 'Kinésithérapeute',
  CAISSIER: 'Caissier',
  PHARMACIEN: 'Pharmacien',
  COMPTABLE: 'Comptable',
};

const ROLES_SANS_CAISSE = ['MEDECIN', 'INFIRMIER', 'SAGE_FEMME', 'KINESITHERAPEUTE', 'LABORANTIN', 'PHARMACIEN'];

@Component({
  standalone: true,
  imports: [GuideComponent, FormsModule, MatIconModule, RouterLink, PermissionPickerComponent, TablePagesComponent],
  templateUrl: './droits-acces.component.html',
  styleUrl: './droits-acces.component.css',
})
export class DroitsAccesComponent implements OnInit {
  private readonly confirmations = inject(ConfirmationService);
  private readonly users = inject(UserService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly titreProfil = viewChild<ElementRef<HTMLElement>>('titreProfil');
  private readonly recherche = viewChild<ElementRef<HTMLInputElement>>('recherche');
  comptes: Utilisateurs[] = [];
  visibles: Utilisateurs[] = [];
  catalogue: Permission[] = [];
  compte?: Utilisateurs;
  filtre = '';
  personnaliser = false;
  droits = new Set<Permission>();
  chargement = true;
  envoi = false;
  erreur = '';
  message = '';
  chargementEchoue = false;

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement = true;
    this.chargementEchoue = false;
    forkJoin({comptes: this.users.getUsers(), catalogue: this.users.getPermissionCatalog()})
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: ({comptes, catalogue}) => {
          this.comptes = comptes.slice().sort((a, b) =>
            `${a.prenom ?? ''} ${a.nom ?? ''}`.localeCompare(`${b.prenom ?? ''} ${b.nom ?? ''}`, 'fr'));
          this.catalogue = catalogue;
          this.rechercher(this.filtre);
          const id = Number(this.route.snapshot.queryParamMap.get('compte'));
          const compte = comptes.find(personne => personne.id === id);
          if (compte) this.choisir(compte);
        },
        error: () => this.chargementEchoue = true,
      });
  }

  rechercher(valeur: string): void {
    this.filtre = valeur;
    const terme = this.normaliser(valeur.trim());
    this.visibles = this.comptes.filter(compte =>
      this.normaliser([compte.prenom, compte.nom, compte.email, compte.roleType?.nom,
        this.roleLisible(compte), compte.departement?.nom].join(' ')).includes(terme));
  }

  private normaliser(texte: string): string {
    return texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');
  }

  roleLisible(profil: Utilisateurs): string {
    const role = profil.roleType?.nom;
    return role ? libellesRoles[role] ?? role : 'Rôle à définir';
  }

  choisir(compte: Utilisateurs, focus = false): void {
    if (this.envoi || this.compte === compte) return;
    if (this.modifie) {
      this.abandonnerModifications(() => { this.modifie && this.reinitialiser(); this.compte = undefined; this.choisir(compte, focus); });
      return;
    }
    this.compte = compte;
    this.reinitialiser();
    if (focus) {
      afterNextRender(() => {
        const titre = this.titreProfil()?.nativeElement;
        titre?.focus({preventScroll: true});
        titre?.scrollIntoView({block: 'nearest'});
      }, {injector: this.injector});
    }
  }

  revenirAuxComptes(): void {
    if (this.envoi) return;
    if (this.modifie) {
      this.abandonnerModifications(() => { this.reinitialiser(); this.revenirAuxComptes(); });
      return;
    }
    this.compte = undefined;
    this.reinitialiser();
    afterNextRender(() => this.recherche()?.nativeElement.focus(), {injector: this.injector});
  }

  private abandonnerModifications(suite: () => void): void {
    this.confirmations.confirmer({titre: 'Abandonner les modifications ?', icone: 'edit_off', bouton: 'Abandonner', danger: true,
      texte: 'Les changements de droits non enregistrés seront perdus.'}).subscribe(ok => { if (ok) suite(); });
  }

  initiales(profil: Utilisateurs): string {
    return `${profil.prenom?.trim().charAt(0) ?? ''}${profil.nom?.trim().charAt(0) ?? ''}`.toLocaleUpperCase('fr');
  }

  /** Même règle que le serveur : le réceptionniste n'annule pas un encaissement ; les rôles de soins ne manient pas l'argent. */
  interditesPour(role?: string | null): Permission[] {
    if (role === 'RECEPTIONNISTE') return ['CAISSE.UPDATE'];
    return role && ROLES_SANS_CAISSE.includes(role) ? ['CAISSE.CREATE', 'CAISSE.UPDATE', 'CAISSE.FACTURER', 'DEPENSES.PAYER'] : [];
  }

  get modifiable(): boolean {
    const role = this.compte?.roleType?.nom;
    return !!role && role !== 'ADMIN' && role !== 'PATIENT';
  }

  get modifie(): boolean {
    const compte = this.compte;
    if (!compte || !this.modifiable) return false;
    if (compte.permissionsPersonnalisees !== this.personnaliser) return true;
    return this.personnaliser && (this.droits.size !== compte.permissions.length ||
      compte.permissions.some(code => !this.droits.has(code)));
  }

  reinitialiser(): void {
    this.personnaliser = this.compte?.permissionsPersonnalisees ?? false;
    this.droits = new Set(this.compte?.permissions ?? []);
    this.erreur = '';
    this.message = '';
  }

  enregistrer(): void {
    if (!this.compte || !this.modifie || this.envoi) return;
    const compte = this.compte;
    this.envoi = true;
    this.erreur = '';
    this.message = '';
    this.users.updatePermissions(compte.id, this.personnaliser ? Array.from(this.droits) : null)
      .pipe(finalize(() => this.envoi = false)).subscribe({
        next: droits => {
          Object.assign(compte, droits);
          this.reinitialiser();
          this.message = 'Droits d’accès enregistrés.';
        },
        error: () => this.erreur = 'Les droits n’ont pas pu être enregistrés. Réessayez.',
      });
  }
}
