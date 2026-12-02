import { ConfirmationService } from '../shared/confirmation.service';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Utilisateurs } from '../interfaces/personnels.model';
import { UserService } from '../service/user.service';
import { TablePagesComponent } from '../shared/table-pages.component';
import { AjouterUtilisateurComponent } from './ajouter-utilisateurisateur/ajouter-utilisateur.component';

@Component({
  selector: 'app-utilisateurs',
  standalone: true,
  imports: [FormsModule, RouterLink, MatIconModule, TablePagesComponent],
  templateUrl: './utilisateurs.component.html',
})
export class UtilisateursComponent implements OnInit {
  private readonly confirmations = inject(ConfirmationService);
  private readonly dialog = inject(MatDialog);
  private readonly users = inject(UserService);
  utilisateurs: Utilisateurs[] = [];
  visibles: Utilisateurs[] = [];
  recherche = '';
  chargement = true;
  erreur = '';
  suppression?: number;

  ngOnInit(): void { this.charger(); }

  charger(): void {
    this.chargement = true;
    this.erreur = '';
    this.users.getUsers().pipe(finalize(() => this.chargement = false)).subscribe({
      next: utilisateurs => {
        this.utilisateurs = utilisateurs;
        this.filtrer(this.recherche);
      },
      error: () => this.erreur = 'Impossible de charger les comptes.',
    });
  }

  filtrer(valeur: string): void {
    this.recherche = valeur;
    const terme = valeur.trim().toLocaleLowerCase('fr');
    this.visibles = this.utilisateurs.filter(profil =>
      [profil.prenom, profil.nom, profil.email, profil.roleType?.nom, profil.departement?.nom]
        .join(' ').toLocaleLowerCase('fr').includes(terme));
  }

  openDialog(profil: Utilisateurs | null = null): void {
    const dialogue = this.dialog.open(AjouterUtilisateurComponent, {
      width: '860px', maxWidth: 'calc(100vw - 24px)', disableClose: true, data: profil,
    });
    dialogue.afterClosed().subscribe(saved => { if (saved) this.charger(); });
  }

  supprimer(profil: Utilisateurs): void {
    if (this.suppression) return;
    this.confirmations.confirmer({titre: `Supprimer le compte de ${profil.prenom} ${profil.nom} ?`,
      texte: 'Cette personne ne pourra plus se connecter. Cette action est définitive.', bouton: 'Supprimer le compte', danger: true})
      .subscribe(ok => {
      if (!ok) return;
    this.suppression = profil.id;
    this.erreur = '';
    this.users.deleteUser(profil.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
      next: () => this.charger(),
      error: () => this.erreur = 'Impossible de supprimer ce compte.',
    });
      });
}
}
