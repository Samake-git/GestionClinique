import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Ticket } from '../interfaces/ticket.model';
import { TicketService } from '../service/ticket.service';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { ImpressionLocaleService } from '../hors-ligne/impression-locale';
import { EnteteDocumentComponent } from '../shared/document-imprime.component';

@Component({
  selector: 'app-recupayement',
  standalone: true,
  imports: [EnteteDocumentComponent, RouterLink,
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
  ],
  templateUrl: './recupayement.component.html',
  styleUrls: ['./recupayement.component.css']
})
export class RecupayementComponent implements OnInit {
  private readonly impression = inject(ImpressionLocaleService);
  ticket: Ticket | null = null;

  constructor(private route: ActivatedRoute, private ticketService: TicketService) {}

  ngOnInit(): void {
    const ticketId = this.route.snapshot.paramMap.get('id');
    if (ticketId) {
      this.ticketService.getTicketById(+ticketId).subscribe(ticket => {
        this.ticket = ticket;
      });
    }
  }
  imprimerRecu(): void {
    const t = this.ticket;
    if (!t?.estPaye) return;
    const prix = t.motifConsultation.prix, p = t.patientAccueil;
    void this.impression.documentCaisse({
      titre: 'Reçu de paiement', numero: String(t.id), date: String(t.dateCreation ?? new Date().toISOString()), signature: 'La caisse',
      infos: [['Patient', p ? `${p.prenom} ${p.nom}` : null], ['Visite', `nº ${t.numero ?? t.id}`], ['Téléphone', t.tel ? String(t.tel) : null]],
      lignes: [{libelle: t.motifConsultation.nom, precision: t.description ?? undefined, montant: prix}], totaux: [['Total payé', prix]], enLettres: prix,
    });
  }
}
