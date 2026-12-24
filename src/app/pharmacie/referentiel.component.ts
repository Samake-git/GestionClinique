import { messageErreur } from '../shared/message-erreur';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../service/auth.service';
import { FicheMedicament, Medicament, PharmacieService } from '../service/pharmacie.service';
import { ModaleComponent } from '../shared/modale.component';
import { ServerPagesComponent } from '../shared/server-pages.component';

/** Référentiel des médicaments : prix de vente, seuil d'alerte et stock utilisable. */
@Component({
  selector: 'app-referentiel-medicaments',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, ModaleComponent, ServerPagesComponent],
  templateUrl: './referentiel.component.html',
  styleUrl: './referentiel.component.css',
})
export class ReferentielComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly pharmacie = inject(PharmacieService);
  /** Prévient l'écran parent qu'une fiche a changé (alertes à recalculer). */
  @Output() modifie = new EventEmitter<void>();
  medicaments: Medicament[] = [];
  recherche = '';
  rechercheAppliquee = '';
  inactifs = false;
  page = 0;
  suite = false;
  chargement = false;
  erreur = '';
  confirmation = '';
  ouverte = false;
  envoi = false;
  erreurFiche = '';
  selection?: Medicament;
  fiche: FicheMedicament = this.vierge();

  get peutGerer(): boolean { return this.auth.hasPermission('PHARMACIE.STOCK'); }

  ngOnInit(): void { this.charger(0); }

  charger(page: number, recherche = this.rechercheAppliquee): void {
    this.chargement = true;
    this.erreur = '';
    this.pharmacie.medicaments(recherche, page, this.inactifs).subscribe({
      next: ({items, suite}) => {
        this.chargement = false;
        this.medicaments = items;
        this.suite = suite;
        this.page = page;
        this.rechercheAppliquee = recherche;
      },
      error: () => { this.chargement = false; this.erreur = 'Impossible de charger le référentiel.'; },
    });
  }

  ouvrir(medicament?: Medicament): void {
    this.selection = medicament;
    this.erreurFiche = '';
    this.confirmation = '';
    this.fiche = medicament
      ? {nom: medicament.nom, forme: medicament.forme, dosage: medicament.dosage, presentation: medicament.presentation,
        prixVente: medicament.prixVente, seuilAlerte: medicament.seuilAlerte, actif: medicament.actif}
      : this.vierge();
    this.ouverte = true;
  }

  fermer(): void { if (!this.envoi) this.ouverte = false; }

  enregistrer(): void {
    if (this.envoi || !this.fiche.nom.trim() || !this.entier(this.fiche.prixVente) || !this.entier(this.fiche.seuilAlerte ?? 0)) return;
    this.envoi = true;
    this.erreurFiche = '';
    const requete = this.selection
      ? this.pharmacie.modifierMedicament(this.selection.id, this.fiche)
      : this.pharmacie.creerMedicament(this.fiche);
    requete.subscribe({
      next: medicament => {
        this.envoi = false;
        this.ouverte = false;
        this.confirmation = this.selection ? `Fiche « ${medicament.nom} » mise à jour.` : `« ${medicament.nom} » ajouté au référentiel.`;
        this.modifie.emit();
        this.charger(this.selection ? this.page : 0, this.selection ? this.rechercheAppliquee : '');
      },
      error: erreur => {
        this.envoi = false;
        this.erreurFiche = erreur.status === 403 ? 'Votre compte ne permet pas de gérer le référentiel.'
          : messageErreur(erreur, erreur.status === 409 ? 'Ce médicament existe déjà ou son nom ne peut plus changer.'
          : 'Vérifiez le nom, le prix (entier en FCFA) et le seuil d’alerte.');
      },
    });
  }

  details(m: Medicament): string { return [m.forme, m.dosage].filter(Boolean).join(' · ') || '—'; }

  entier(valeur: number | null): boolean {
    return valeur !== null && Number.isSafeInteger(valeur) && valeur >= 0;
  }

  private vierge(): FicheMedicament {
    return {nom: '', forme: null, dosage: null, presentation: null, prixVente: null, seuilAlerte: 10, actif: true};
  }
}
