import { libelleRole } from '../shared/libelle-role';
import { ConfirmationService } from '../shared/confirmation.service';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Utilisateurs } from '../interfaces/personnels.model';
import { UserService } from '../service/user.service';
import { messageErreur } from '../shared/message-erreur';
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
  readonly libelleRole = libelleRole;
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

  /** Départ ou suspension : la connexion est coupée tout de suite ; tickets, consultations et reçus gardent le nom. */
  changerAcces(profil: Utilisateurs): void {
    const actif = !!profil.compteDesactive, nom = `${profil.prenom} ${profil.nom}`;
    this.confirmations.confirmer(actif
      ? {titre: `Réactiver le compte de ${nom} ?`, texte: 'Cette personne pourra de nouveau se connecter, avec ses droits habituels.', bouton: 'Réactiver', icone: 'lock_open'}
      : {titre: `Désactiver le compte de ${nom} ?`, texte: 'La connexion est coupée tout de suite. Tout son travail reste enregistré à son nom, et vous pourrez réactiver le compte.',
          bouton: 'Désactiver', danger: true, icone: 'person_off'}).subscribe(ok => {
      if (!ok) return;
      this.erreur = '';
      this.users.changerAcces(profil.id, actif).subscribe({next: () => this.liste.charger(), error: e => this.erreur = messageErreur(e, 'Ce compte n’a pas pu être modifié.')});
    });
  }

  supprimer(profil: Utilisateurs): void {
    if (this.suppression) return;
    this.confirmations.confirmer({titre: `Supprimer le compte de ${profil.prenom} ${profil.nom} ?`,
      texte: 'Pour un compte créé par erreur. Si cette personne a déjà travaillé ici, utilisez plutôt « Désactiver ».', bouton: 'Supprimer le compte', danger: true})
      .subscribe(ok => {
        if (!ok) return;
        this.suppression = profil.id;
        this.erreur = '';
        this.users.deleteUser(profil.id).pipe(finalize(() => this.suppression = undefined)).subscribe({
          next: () => this.liste.charger(),
          error: e => this.erreur = messageErreur(e, 'Impossible de supprimer ce compte.'),
        });
      });
  }
}
