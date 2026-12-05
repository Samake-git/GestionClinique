import { ConfirmationService } from '../shared/confirmation.service';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Utilisateurs } from '../interfaces/personnels.model';
import { UserService } from '../service/user.service';
import { ListePaginee } from '../shared/liste-paginee';
import { TablePagesComponent } from '../shared/table-pages.component';
import { AjouterUtilisateurComponent } from './ajouter-utilisateurisateur/ajouter-utilisateur.component';
import { GuideComponent } from '../shared/guide.component';

@Component({
  selector: 'app-utilisateurs',
  standalone: true,
  imports: [GuideComponent, RouterLink, MatIconModule, TablePagesComponent],
  templateUrl: './utilisateurs.component.html',
})
export class UtilisateursComponent implements OnInit {
  private readonly confirmations = inject(ConfirmationService);
  private readonly dialog = inject(MatDialog);
  private readonly users = inject(UserService);
  readonly liste = new ListePaginee<Utilisateurs>((q, page, taille) => this.users.getUsersPage(q, page, taille), inject(DestroyRef));
  erreur = '';
  suppression?: number;

  ngOnInit(): void { this.liste.charger(); }

  openDialog(profil: Utilisateurs | null = null): void {
    const dialogue = this.dialog.open(AjouterUtilisateurComponent, {
      width: '860px', maxWidth: 'calc(100vw - 24px)', disableClose: true, data: profil,
    });
    dialogue.afterClosed().subscribe(saved => { if (saved) this.liste.charger(); });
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
          next: () => this.liste.charger(),
          error: () => this.erreur = 'Impossible de supprimer ce compte.',
        });
      });
  }
}
