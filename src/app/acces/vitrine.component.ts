import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Panneau de présentation affiché à gauche des écrans de connexion et de création d'espace. */
@Component({
  selector: 'app-vitrine',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <aside class="vitrine">
    <span class="marque"><img src="assets/logo-leger.webp" alt="">Keneyaso</span>
    <div class="accroche">
      <h2>{{ titre() }}</h2>
      <p>{{ texte() }}</p>
      <ul class="atouts">
        <li><mat-icon aria-hidden="true">shield</mat-icon>
          <div><strong>Vos données vous appartiennent</strong><span>Chaque établissement a son espace, séparé et protégé.</span></div></li>
        <li><mat-icon aria-hidden="true">tune</mat-icon>
          <div><strong>Vous ne payez que ce que vous utilisez</strong><span>Activez les modules utiles, au mois, sans engagement.</span></div></li>
        <li><mat-icon aria-hidden="true">diversity_1</mat-icon>
          <div><strong>Toute l’équipe au même endroit</strong><span>Accueil, consultations, laboratoire, pharmacie et caisse.</span></div></li>
      </ul>
    </div>
    <p class="pied-vitrine">Keneyaso · Gestion des établissements de santé</p>
    </aside>
  `,
  styleUrls: ['./acces.css'],
  styles: [':host { display: contents; }'],
})
export class VitrineComponent {
  readonly titre = input('La gestion de votre établissement de santé, simplement.');
  readonly texte = input('Patients, soins, examens et facturation réunis dans un seul outil, pensé pour les équipes au Mali.');
}
