import { ConfirmationService } from '../shared/confirmation.service';
import { TablePagesComponent } from '../shared/table-pages.component';
import { Component, inject } from '@angular/core';
import { AuthService } from '../service/auth.service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { RendezVous } from '../interfaces/rendez-vous.model';
import { RendezVousService } from '../service/rendez-vous.service';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar'; // Importer MatSnackBar

@Component({
  selector: 'app-rendez-vous',
  standalone: true,
  imports: [TablePagesComponent, MatIconModule, RouterLink],
  templateUrl: './rendez-vous.component.html',
  styleUrls: ['./rendez-vous.component.css'],
})
export class RendezVousComponent {
  private readonly confirmations = inject(ConfirmationService);
  readonly auth = inject(AuthService);
  rendezVousList: RendezVous[] = [];
  emploiDuTempsId!: number; // Valeur par défaut

  constructor(
    private route: ActivatedRoute,
    private rendezVousService: RendezVousService,
    private snackBar: MatSnackBar // Injecter MatSnackBar
  ) {}

  ngOnInit() {
    this.emploiDuTempsId = Number(this.route.snapshot.paramMap.get('id'));
    this.getRendezVous();
  }

  getRendezVous() {
    this.rendezVousService.obtenirRendezVousParEmploiDuTemps(this.emploiDuTempsId).subscribe(rendezVous => {
      this.rendezVousList = rendezVous;
    });
  }

  validerRendezVous(id: number) {
    this.rendezVousService.validerRendezVous(id).subscribe({
      next: () => {
        this.showSnackbar('Rendez-vous validé avec succès !', 'Fermer');
        this.getRendezVous(); // Rafraîchir la liste
      },
      error: (err) => {
        console.error('Erreur lors de la validation du rendez-vous', err);
        this.showSnackbar('Erreur lors de la validation du rendez-vous', 'Fermer');
      }
    });
  }

  annulerRendezVous(id: number) {
    this.confirmations.confirmer({titre: 'Annuler ce rendez-vous ?', texte: 'Le rendez-vous sera annulé.', bouton: 'Annuler le rendez-vous', danger: true})
      .subscribe(ok => {
        if (!ok) return;
        this.rendezVousService.annulerRendezVous(id).subscribe({
        next: () => {
          this.showSnackbar('Rendez-vous annulé avec succès !', 'Fermer');
          this.getRendezVous(); // Rafraîchir la liste
        },
        error: (err) => {
          console.error('Erreur lors de l\'annulation du rendez-vous', err);
          this.showSnackbar('Erreur lors de l\'annulation du rendez-vous', 'Fermer');
        }
      });
      });
  }

  // Méthode pour afficher le Snackbar
  private showSnackbar(message: string, action: string) {
    this.snackBar.open(message, action, {
      duration: 3000, // Durée d'affichage en millisecondes
    });
  }
}
