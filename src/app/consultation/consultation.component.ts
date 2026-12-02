import { ConfirmationService } from '../shared/confirmation.service';
import { TablePagesComponent } from '../shared/table-pages.component';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { Consultation } from '../interfaces/consultation.model';
import { ConsultationService } from '../service/consultation.service';
import { Patient } from '../interfaces/patient.model';
import { Ticket } from '../interfaces/ticket.model';
import { TicketService } from '../service/ticket.service';
import { TriageComponent } from '../triage/triage.component';




@Component({
  selector: 'app-consultation',
  standalone: true,
  imports: [TablePagesComponent, CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    RouterLink,
    TriageComponent,
   ],
  templateUrl: './consultation.component.html',
  styleUrl: './consultation.component.css'
})
export class ConsultationComponent {
  private readonly confirmations = inject(ConfirmationService);
  readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tickets = inject(TicketService);
  ticket: Ticket | null = null;
  ticketEnCours = false;
  enregistrement = false;
  message = '';

  consultationForm: FormGroup;
  patients: Patient[] = []; 
  consultations: Consultation[] = []; 
  displayedColumns: string[] = ['description', 'note', 'actions'];
  selectedConsultation: Consultation | null = null; 

  get canEditConsultations(): boolean {
    if (this.selectedConsultation) return this.auth.hasPermission('CONSULTATIONS.UPDATE');
    return (this.ticket?.patientAccueil != null || this.auth.hasPermission('PATIENTS.READ'))
      && this.auth.hasPermission('CONSULTATIONS.CREATE');
  }

  constructor(
    private fb: FormBuilder,
    private consultationService: ConsultationService,

  ) {
    this.consultationForm = this.fb.group({
      description: ['', Validators.required],
      note: ['', Validators.required],
      patientId: ['', Validators.required]
    });
  }

  ngOnInit() {
    const ticketId = Number(this.route.snapshot.queryParamMap.get('ticket'));
    if (Number.isSafeInteger(ticketId) && ticketId > 0
      && this.auth.hasPermission('ACCUEIL.READ') && this.auth.hasPermission('CONSULTATIONS.CREATE')) {
      this.ticketEnCours = true;
      this.tickets.getTicketById(ticketId).pipe(finalize(() => this.ticketEnCours = false)).subscribe({
        next: ticket => {
          if (!ticket.patientAccueil || ticket.etat === 'Traiter') {
            this.message = 'Ce ticket doit être associé à un patient et encore ouvert.';
            return;
          }
          this.ticket = ticket;
          this.consultationForm.patchValue({patientId: ticket.patientAccueil.id});
        },
        error: () => this.message = 'Impossible d’ouvrir ce ticket.',
      });
    }
    if (this.auth.hasPermission('PATIENTS.READ')
      && (this.auth.hasPermission('CONSULTATIONS.CREATE') || this.auth.hasPermission('CONSULTATIONS.UPDATE'))) {
      this.loadPatients();
    }
    this.loadConsultations();
    
  }

  loadPatients() {
    this.consultationService.getAllPatients().subscribe({
      next: (data) => {
        this.patients = data;
      },
      error: (error) => {
        console.error('Erreur lors du chargement des patients:', error);
      }
    });
  }


  loadConsultations() {
    this.consultationService.getAllConsultations().subscribe({
      next: (data) => {
        this.consultations = data;
      },
      error: (error) => {
        console.error('Erreur lors du chargement des consultations:', error);
      }
    });
  }



onSubmit() {
  if (!this.enregistrement && !this.ticketEnCours && this.canEditConsultations && this.consultationForm.valid) {
      this.message = '';
      this.enregistrement = true;
      const consultationRequest: Consultation = {
          id: this.selectedConsultation ? this.selectedConsultation.id : 0, // Utilisez l'ID de la sélection
          ticketId: this.ticket?.id,
          patient: { id: this.consultationForm.value.patientId, nom: '', prenom: '' }, // Remplacez par les valeurs appropriées
          description: this.consultationForm.value.description,
          note: this.consultationForm.value.note,
          dateCreation: new Date().toISOString() // ou toute autre valeur par défaut
          // Assurez-vous d'ajouter d'autres propriétés requises ici
      };

      if (this.selectedConsultation) {
          this.consultationService
              .modifierConsultation(this.selectedConsultation.id, consultationRequest)
              .pipe(finalize(() => this.enregistrement = false))
              .subscribe({
                  next: () => {
                      alert('Consultation modifiée avec succès!');
                      this.resetForm();
                      this.loadConsultations();
                  },
                  error: () => {
                      alert('Erreur lors de la modification de la consultation.');
                  }
              });
      } else {
          this.consultationService
              .ajouterConsultation(consultationRequest)
              .pipe(finalize(() => this.enregistrement = false))
              .subscribe({
                  next: () => {
                      alert('Consultation ajoutée avec succès!');
                      this.resetForm();
                      this.loadConsultations();
                  },
                  error: error => {
                      this.message = error.status === 409
                        ? 'Le ticket a changé ou a déjà été traité. Vérifiez la file d’accueil.'
                        : 'Impossible d’enregistrer la consultation.';
                  }
              });
      }
  }
}

resetForm() {
  this.consultationForm.reset();
  if (this.ticket || this.route.snapshot.queryParamMap.has('ticket')) {
    this.ticket = null;
    void this.router.navigate([], {queryParams: {ticket: null}, queryParamsHandling: 'merge', replaceUrl: true});
  }
  this.selectedConsultation = null; // Réinitialiser l'ID
}


editConsultation(consultation: Consultation) {
  this.resetForm();
  this.selectedConsultation = consultation; 
  this.consultationForm.patchValue({
      description: consultation.description,
      note: consultation.note,
      patientId: consultation.patient?.id ?? 0
  });
}

deleteConsultation(id: number) {
  console.log('Suppression de la consultation avec ID:', id);
  this.confirmations.confirmer({titre: 'Supprimer cette consultation ?', texte: 'La consultation et ses informations seront supprimées définitivement.', bouton: 'Supprimer', danger: true}).subscribe(ok => {
      if (!ok) return;
      this.consultationService.supprimerConsultation(id).subscribe({
          next: () => {
              // Mettre à jour la liste localement
              this.loadConsultations();
          },
          error: (error) => {
              console.error('Erreur lors de la suppression de la consultation:', error);
              alert('Erreur lors de la suppression de la consultation.');
          }
      });
  });
}


}
