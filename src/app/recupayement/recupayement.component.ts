import { Component, inject, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Ticket } from '../interfaces/ticket.model';
import { TicketService } from '../service/ticket.service';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { StructureOfficielle, StructureService } from '../service/structure.service';

@Component({
  selector: 'app-recupayement',
  standalone: true,
  imports: [RouterLink,  
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatOption,
  ],
  templateUrl: './recupayement.component.html',
  styleUrls: ['./recupayement.component.css']
})
export class RecupayementComponent implements OnDestroy {
  private readonly structures = inject(StructureService);
  structure?: StructureOfficielle;
  logoUrl?: string;
  cachetUrl?: string;
  ticket: Ticket | null = null;

  constructor(private route: ActivatedRoute, private ticketService: TicketService) {}

  ngOnInit(): void {
    this.structures.lire().subscribe({next: structure => {
      this.structure = structure;
      if (structure.logo) this.structures.image('logo').subscribe({next: image => this.logoUrl = URL.createObjectURL(image)});
      if (structure.cachet) this.structures.image('cachet').subscribe({next: image => this.cachetUrl = URL.createObjectURL(image)});
    }});
    const ticketId = this.route.snapshot.paramMap.get('id');
    if (ticketId) {
      this.ticketService.getTicketById(+ticketId).subscribe(ticket => {
        this.ticket = ticket;
      });
    }
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }

  async imprimerRecu(): Promise<void> {
    if (!this.ticket?.estPaye || !this.structure) return;
    const popup = window.open('', '_blank', 'width=600,height=600');
    if (!popup) return;
    popup.opener = null;
    popup.document.title = `Reçu ${this.ticket.id}`;
    popup.document.body.style.cssText = 'font:16px Arial,sans-serif;line-height:1.5;margin:32px;color:#243044';
    const heading = popup.document.createElement('h1');
    heading.textContent = this.structure.nom;
    popup.document.body.append(heading);
    const details = popup.document.createElement('p');
    details.textContent = [this.structure.adresse, this.structure.telephone, this.structure.email,
      this.structure.agrement ? `Agrément ${this.structure.agrement}` : ''].filter(Boolean).join(' · ');
    popup.document.body.append(details);
    const recu = popup.document.createElement('pre');
    recu.style.cssText = 'font:16px Arial,sans-serif;white-space:pre-wrap;border-top:1px solid #ccc;padding-top:20px';
    recu.textContent = `REÇU DE PAIEMENT Nº ${this.ticket.id}\nTicket nº ${this.ticket.id}\n${this.ticket.description}\nMontant payé : ${this.ticket.motifConsultation.prix} FCFA\n\n${this.structure.piedDePage ?? ''}`;
    popup.document.body.append(recu);
    const images: HTMLImageElement[] = [];
    for (const [url, alt] of [[this.logoUrl, 'Logo de la structure'], [this.cachetUrl, 'Cachet de la structure']] as const) {
      if (!url) continue;
      const image = popup.document.createElement('img');
      image.src = url; image.alt = alt;
      image.style.cssText = 'display:block;max-width:110px;max-height:80px;margin:12px 0';
      if (alt.startsWith('Logo')) popup.document.body.insertBefore(image, heading);
      else popup.document.body.append(image);
      images.push(image);
    }
    await Promise.all(images.map(image => image.decode().catch(() => undefined)));
    popup.print();
  }
}
