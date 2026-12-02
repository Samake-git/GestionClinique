import { ConfirmationService } from '../shared/confirmation.service';
import { TablePagesComponent } from '../shared/table-pages.component';
// tickets.component.ts
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { AuthService } from '../service/auth.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogActions, MatDialogContent } from '@angular/material/dialog';
import { MatFormField, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { CommonModule } from '@angular/common';
import { MotifConsultationService } from '../service/motifconsultation.service';
import { TicketService } from '../service/ticket.service';
import { MotifConsultation } from '../interfaces/motifconsultation.model';
import { PatientAccueil, Ticket } from '../interfaces/ticket.model';
import { finalize } from 'rxjs';
import { MatNativeDateModule, MatOption } from '@angular/material/core';
import { MatSelect } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';


@Component({
  selector: 'app-tickets',
  standalone: true,
  imports: [TablePagesComponent,
    CommonModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatSelect,
    MatDialogActions,
    MatDialogContent,
    MatOption,
    ReactiveFormsModule,
    RouterLink,

  ],
  templateUrl: './tickets.component.html',
  styleUrls: ['./tickets.component.css']
})
export class TicketsComponent implements OnInit {
  private readonly confirmations = inject(ConfirmationService);
  readonly auth = inject(AuthService);
  motifConsultationForm: FormGroup;
  motifConsultation: MotifConsultation[] = [];
  ticketForm: FormGroup;
  tickets: Ticket[] = [];
  ticketsVisibles: Ticket[] = [];
  filtreTickets = '';
  formulaireOuvert = false;
  chargementTickets = true;
  erreurTickets = false;
  selectedTicket: Ticket | null = null;
  isEditMode = false;
  patientChoisi: PatientAccueil | null = null;
  patientsTrouves: PatientAccueil[] = [];
  recherchePatient = '';
  messageRecherche = '';
  rechercheEnCours = false;
  enregistrement = false;

  chercherPatient(): void {
    const recherche = this.recherchePatient.trim();
    if (recherche.length < 2 || this.rechercheEnCours) return;
    this.patientsTrouves = [];
    this.messageRecherche = '';
    this.rechercheEnCours = true;
    this.ticketService.rechercherPatients(recherche)
      .pipe(finalize(() => this.rechercheEnCours = false))
      .subscribe({
        next: patients => {
          if (this.recherchePatient.trim() !== recherche || this.patientChoisi) return;
          this.patientsTrouves = patients;
          this.messageRecherche = patients.length ? '' : 'Aucun patient trouvé. Vérifiez le nom ou créez sa fiche.';
        },
        error: () => this.messageRecherche = 'La recherche a échoué. Réessayez.',
      });
  }

  choisirPatient(patient: PatientAccueil): void {
    this.patientChoisi = patient;
    this.patientsTrouves = [];
    this.messageRecherche = '';
    if (patient.phone) this.ticketForm.patchValue({tel: patient.phone});
  }

  ouvrirConsultation(ticket: Ticket): void {
    void this.router.navigate(['/consultation'], {queryParams: {ticket: ticket.id}});
  }

  ouvrirTriage(ticket: Ticket): void {
    void this.router.navigate(['/triage', ticket.id]);
  }

  constructor(
    private fb: FormBuilder,
    private motifConsultationService: MotifConsultationService,
    private ticketService: TicketService,
    private snackBar: MatSnackBar,
    private cdr: ChangeDetectorRef,
    private router: Router
  ) {
    // Initialisation des formulaires
    this.motifConsultationForm = this.fb.group({
      nom: ['', Validators.required],
      description: [''],
      prix: ['', [Validators.required, Validators.min(0)]],
    });
      this.ticketForm = this.fb.group({
      description: ['', Validators.required],
      tel: ['', Validators.required],
      motifConsultationId: [null, Validators.required],
      });
  }

  ngOnInit(): void {
    if (this.auth.hasPermission('ACCUEIL.CREATE') || this.auth.hasPermission('ACCUEIL.UPDATE')) {
      this.loadMotifConsultations();
    }
    this.loadTickets();
  }


  loadMotifConsultations(): void {
    this.motifConsultationService.getAllmotifconsultations().subscribe(
      (data) => {
        this.motifConsultation = data;
      },
      (error) => {
        console.error('Erreur lors de la récupération des motifs de consultation', error);
      }
    );
  }

  loadTickets(): void {
    this.chargementTickets = true;
    this.erreurTickets = false;
    this.ticketService.getAllTickets().pipe(finalize(() => this.chargementTickets = false)).subscribe({
      next: data => {
        this.tickets = data;
        this.filtrerTickets(this.filtreTickets);
      },
      error: () => this.erreurTickets = true,
    });
  }

  filtrerTickets(saisie: string): void {
    this.filtreTickets = saisie;
    const terme = saisie.trim().toLocaleLowerCase('fr');
    this.ticketsVisibles = this.tickets.filter(ticket =>
      [ticket.id, ticket.patientAccueil?.prenom, ticket.patientAccueil?.nom, ticket.tel, ticket.description]
        .join(' ').toLocaleLowerCase('fr').includes(terme));
  }

  // Méthode pour ajouter ou modifier selon le mode
  onSubmitTicket(): void {
    if (this.enregistrement) return;
    if (!this.auth.hasPermission(this.isEditMode ? 'ACCUEIL.UPDATE' : 'ACCUEIL.CREATE')) return;
    if (!this.isEditMode && !this.patientChoisi) {
      this.snackBar.open('Sélectionnez un patient avant de créer le ticket.', 'Fermer', {duration: 3500});
      return;
    }
    if (this.ticketForm.valid) {
      if (this.isEditMode) {
        this.updateTicket();
      } else {
        this.createTicket();
      }
    } else {
      this.snackBar.open('Veuillez remplir tous les champs requis.', 'Fermer', {
        duration: 3000,
      });
    }
  }

  createTicket(): void {
    const selectedMotif = this.motifConsultation.find(m => m.id === this.ticketForm.value.motifConsultationId);
  
    const ticketData: Ticket = {
      id: 0,
      patientId: this.patientChoisi?.id,
      description: this.ticketForm.value.description,
      tel: this.ticketForm.value.tel,
      motifConsultation: {
        id: selectedMotif?.id || 0, // Assurez-vous d'utiliser l'ID valide
        prix: selectedMotif?.prix || 0, // Assurez-vous d'utiliser le prix valide
        description: selectedMotif?.description || '', // Assurez-vous d'utiliser la description valide
        nom: selectedMotif?.nom || '' // Assurez-vous d'utiliser le nom valide
      }
    };
  
    this.enregistrement = true;
    this.ticketService.createTicket(ticketData).pipe(finalize(() => this.enregistrement = false)).subscribe(
      () => {
        this.snackBar.open('Ticket ajouté avec succès', 'Fermer', {
          duration: 3000,
        });
        this.loadTickets();
        this.resetForm();
      },
      (error) => {
        this.snackBar.open(typeof error.error === 'string' ? error.error : 'Impossible de créer le ticket.', 'Fermer', {
          duration: 3000,
        });
      }
    );
  }

  editTicket(ticket: Ticket): void {
    this.resetForm();
    this.patientChoisi = ticket.patientAccueil ?? null;
    this.selectedTicket = ticket;
    this.isEditMode = true;  // Active bien le mode édition
    this.formulaireOuvert = true;

    // Remplir le formulaire avec les données du ticket sélectionné
    this.ticketForm.patchValue({
      description: ticket.description,
      tel: ticket.tel,
      motifConsultationId: ticket.motifConsultation.id
    });
  }


  updateTicket(): void {
    if (this.selectedTicket) {
      const selectedMotif = this.motifConsultation.find(m => m.id === this.ticketForm.value.motifConsultationId);
  
      const updatedTicket: Ticket = {
        id: this.selectedTicket.id,
        patientId: this.patientChoisi?.id,
        description: this.ticketForm.value.description,
        tel: this.ticketForm.value.tel,
        etat: this.selectedTicket.etat || 'Attente',  // Garder l'état actuel
        motifConsultation: {
          id: selectedMotif?.id || 0, // Assurez-vous d'utiliser l'ID valide
          prix: selectedMotif?.prix || 0, // Assurez-vous d'utiliser le prix valide
          description: selectedMotif?.description || '', // Assurez-vous d'utiliser la description valide
          nom: selectedMotif?.nom || '' // Assurez-vous d'utiliser le nom valide
        }
      };
  
      this.enregistrement = true;
      this.ticketService.updateTicket(updatedTicket).pipe(finalize(() => this.enregistrement = false)).subscribe(
        () => {
          this.snackBar.open('Ticket modifié avec succès', 'Fermer', {
            duration: 3000,
          });
          this.loadTickets();  // Recharger la liste des tickets
          this.resetForm();  // Réinitialiser le formulaire après soumission
        },
        (error) => {
          console.error('Erreur lors de la modification du ticket : ', error);
          this.snackBar.open(typeof error.error === 'string' ? error.error : 'Impossible de modifier le ticket.', 'Fermer', {
            duration: 3000,
          });
        }
      );
    }
  }



  deleteTicket(id: number): void {
    this.confirmations.confirmer({titre: 'Supprimer ce ticket ?', texte: 'Le ticket sera supprimé définitivement.', bouton: 'Supprimer', danger: true})
      .subscribe(ok => {
        if (!ok) return;
        this.ticketService.deleteTicket(id).subscribe(
        () => {
          this.snackBar.open('Ticket supprimé avec succès', 'Fermer', {
            duration: 3000,
          });
          this.loadTickets();
          this.cdr.detectChanges(); // Force la détection des changements ici
        },
        (error) => {
          this.snackBar.open(`Erreur lors de la suppression: ${error.message || error}`, 'Fermer', {
            duration: 3000,
          });
        }
      );
      });
  }

  resetForm(): void {
    this.patientChoisi = null;
    this.patientsTrouves = [];
    this.recherchePatient = '';
    this.messageRecherche = '';
    this.isEditMode = false; // Sort du mode édition
    this.formulaireOuvert = false;
    this.selectedTicket = null;
    this.ticketForm.reset(); // Réinitialise le formulaire
  }

  onMotifConsultationChange(event: any): void {
    this.ticketForm.get('motifConsultationId')?.setValue(event.value);
  }

  payerTicket(ticketId: number): void {
    // Rediriger vers le composant de paiement avec l'ID du ticket
    this.router.navigate(['/payer-ticket', ticketId]);
  }

  imprimerRecu(ticket: any) {
    // Remplacez 'recu' par le chemin vers votre route de reçu
    this.router.navigate(['/recu', ticket.id]); // Redirige vers le reçu du ticket
  }

}
