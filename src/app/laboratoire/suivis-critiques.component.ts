import { CommonModule } from '@angular/common';
import { afterNextRender, Component, ElementRef, inject, Injector, OnInit, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ModaleComponent } from '../shared/modale.component';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { CanalContact, IssueContact, LaboratoireService, SuiviCritique, TentativeContact } from '../service/laboratoire.service';
import { ServerPagesComponent } from '../shared/server-pages.component';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule, ServerPagesComponent, ModaleComponent],
  templateUrl: './suivis-critiques.component.html',
  styleUrl: './suivis-critiques.component.css',
})
export class SuivisCritiquesComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly labo = inject(LaboratoireService);
  private readonly injector = inject(Injector);
  private readonly titre = viewChild<ElementRef<HTMLElement>>('titre');
  readonly canaux: Record<CanalContact, string> = {
    TELEPHONE: 'Téléphone', EN_PERSONNE: 'En personne', MESSAGERIE_SECURISEE: 'Messagerie sécurisée',
  };
  readonly issues: Record<IssueContact, string> = {
    SANS_REPONSE: 'Sans réponse', TRANSMIS_SANS_CONFIRMATION: 'Transmis, réception non confirmée',
    RECEPTION_CONFIRMEE: 'Réception confirmée',
  };
  suivis: SuiviCritique[] = [];
  selection?: SuiviCritique;
  contact: TentativeContact = this.contactVide();
  historique = false;
  page = 0;
  suite = false;
  chargement = false;
  envoi = false;
  erreur = '';
  erreurContact = '';
  message = '';
  contactOuvert = false;

  ouvrirContact(): void {
    this.contact = this.contactVide();
    this.erreurContact = '';
    this.message = '';
    this.contactOuvert = true;
  }

  fermerContact(): void { if (!this.envoi) this.contactOuvert = false; }
  private envoiPrecedent?: {contenu: string; reference: string};

  ngOnInit(): void { this.charger(); }

  charger(page = this.page): void {
    if (this.chargement || this.envoi) return;
    this.chargement = true;
    this.erreur = '';
    this.labo.suivisCritiques(page, this.historique).pipe(finalize(() => this.chargement = false)).subscribe({
      next: ({items, suite}) => {
        this.suivis = items;
        this.suite = suite;
        this.page = page;
        const actuelle = items.find(suivi => suivi.id === this.selection?.id);
        if (actuelle) this.selection = actuelle;
      },
      error: () => this.erreur = 'Impossible de charger les suivis. Réessayez.',
    });
  }

  changerVue(historique: boolean): void {
    this.historique = historique;
    this.suivis = [];
    this.page = 0;
    this.suite = false;
    this.charger(0);
  }

  choisir(suivi: SuiviCritique): void {
    if (this.selection?.id === suivi.id || this.envoi) return;
    this.selection = suivi;
    this.contact = this.contactVide();
    this.message = '';
    this.erreurContact = '';
    this.envoiPrecedent = undefined;
    afterNextRender(() => this.titre()?.nativeElement.focus(), {injector: this.injector});
  }

  enregistrer(): void {
    if (!this.selection?.versionActive || this.selection.confirmeLe || !this.contact.destinataire.trim() || this.envoi) return;
    const contenu = JSON.stringify(this.contact);
    if (this.envoiPrecedent?.contenu !== contenu) this.envoiPrecedent = {contenu, reference: crypto.randomUUID()};
    this.envoi = true;
    this.erreurContact = '';
    this.message = '';
    this.labo.enregistrerContact(this.selection.id, this.contact, this.envoiPrecedent.reference)
      .pipe(finalize(() => { this.envoi = false; this.charger(); })).subscribe({
        next: suivi => {
          this.selection = suivi;
          this.contact = this.contactVide();
          this.envoiPrecedent = undefined;
          this.contactOuvert = false;
          this.message = suivi.confirmeLe ? 'Réception confirmée. Le suivi est clôturé.' : 'Tentative enregistrée. Le suivi reste ouvert.';
        },
        error: erreur => this.erreurContact = erreur.error?.detail || 'Impossible d’enregistrer la tentative. Réessayez.',
      });
  }

  private contactVide(): TentativeContact {
    return {destinataire: '', canal: 'TELEPHONE', issue: 'SANS_REPONSE', note: ''};
  }
}
