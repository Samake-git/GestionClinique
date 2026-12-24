import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Analyse } from '../interfaces/analyse.model';
import { AnalyseService } from '../service/analyse.service';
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
  selector: 'app-recu-analyse',
  standalone: true,
  imports: [EnteteDocumentComponent, RouterLink, CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,],
  templateUrl: './recu-analyse.component.html',
  styleUrl: './recu-analyse.component.css'
})
export class RecuAnalyseComponent implements OnInit {
  private readonly impression = inject(ImpressionLocaleService);
  analyse: Analyse | null = null;

  constructor(
    private route: ActivatedRoute,
    private analyseService: AnalyseService
  ) {}

  ngOnInit(): void {
    const analyseId = this.route.snapshot.paramMap.get('id');
    if (analyseId) {
      this.analyseService.getAnalyseById(+analyseId).subscribe(
        analyse => {
          this.analyse = analyse;
        },
        error => {
          console.error('Erreur lors de la récupération de l\'analyse:', error);
        }
      );
    }
  }
  imprimerRecu(): void {
    const a = this.analyse;
    if (!a?.estPaye) return;
    const prix = a.typeAnalyse.prix;
    void this.impression.documentCaisse({
      titre: 'Reçu d’analyse', numero: String(a.id), date: String(a.dateAnalyse ?? new Date().toISOString()), signature: 'La caisse',
      infos: [['Patient', `${a.patient.prenom} ${a.patient.nom}`], ['Nº de dossier', a.patient.numeroDossier]],
      lignes: [{libelle: a.typeAnalyse.nom, montant: prix}], totaux: [['Total payé', prix]], enLettres: prix,
    });
  }
}
