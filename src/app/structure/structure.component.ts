import { Component, ElementRef, inject, OnDestroy, OnInit, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';

interface Structure {
  version: number;
  nom: string;
  typeStructure?: string;
  logo?: string;
  cachet?: string;
  adresse: string;
  telephone: string;
  email: string;
  agrement: string;
  devise: string;
  fuseauHoraire: string;
  piedDePage: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="page-shell">
      <header class="page-header"><h1>Paramètres de la structure</h1></header>
      <p *ngIf="message" role="status">{{ message }}</p>
      <p *ngIf="erreur" role="alert">{{ erreur }}</p>
      <p *ngIf="chargement">Chargement des paramètres…</p>
      <section *ngIf="structure as s" class="ui-panel">
        <h2>{{ s.nom }}</h2>
        <p *ngIf="s.typeStructure">{{ s.typeStructure }}</p>
        <img *ngIf="logoUrl" [src]="logoUrl" alt="Logo de la structure" class="structure-image">
        <p>{{ s.adresse }} · {{ s.telephone }}</p>
        <p>Devise {{ s.devise }} · Fuseau horaire {{ s.fuseauHoraire }}</p>
        <button type="button" class="ui-button primary" (click)="ouvrir()">Modifier les coordonnées</button>
        <div class="image-fields">
          <label class="ui-field">Logo PNG<input type="file" accept="image/png" (change)="importer('logo', $event)"></label>
          <label class="ui-field">Cachet PNG<input type="file" accept="image/png" (change)="importer('cachet', $event)"></label>
          <span *ngIf="s.cachet">Cachet enregistré</span>
        </div>
      </section>
      <dialog #dialogue (cancel)="$event.preventDefault(); fermer()" aria-labelledby="titre-parametres">
        <form *ngIf="edition as s" #form="ngForm" (ngSubmit)="enregistrer()">
          <h2 id="titre-parametres">Coordonnées officielles</h2>
          <p *ngIf="erreur" role="alert">{{ erreur }}</p>
          <label class="ui-field">Nom officiel<input name="nom" [(ngModel)]="s.nom" required maxlength="180"></label>
          <label class="ui-field">Type de structure
            <select name="typeStructure" [(ngModel)]="s.typeStructure">
              <option value="Clinique">Clinique</option><option value="Hôpital">Hôpital</option>
              <option value="Centre de santé">Centre de santé</option><option value="Laboratoire">Laboratoire</option>
              <option value="Cabinet">Cabinet</option>
            </select>
          </label>
          <label class="ui-field">Adresse<input name="adresse" [(ngModel)]="s.adresse" maxlength="255"></label>
          <label class="ui-field">Téléphone<input name="telephone" [(ngModel)]="s.telephone" maxlength="255"></label>
          <label class="ui-field">Email<input name="email" type="email" email [(ngModel)]="s.email" maxlength="255"></label>
          <label class="ui-field">Numéro d’agrément<input name="agrement" [(ngModel)]="s.agrement" maxlength="255"></label>
          <label class="ui-field">Devise ISO<input name="devise" [(ngModel)]="s.devise" required pattern="[A-Z]{3}"></label>
          <label class="ui-field">Fuseau horaire<input name="fuseau" [(ngModel)]="s.fuseauHoraire" required maxlength="100"></label>
          <label class="ui-field">Pied de page des documents<textarea name="pied" [(ngModel)]="s.piedDePage" maxlength="1000"></textarea></label>
          <div class="table-actions">
            <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi">Annuler</button>
            <button type="submit" class="ui-button primary" [disabled]="form.invalid || envoi">{{ envoi ? 'Enregistrement…' : 'Enregistrer' }}</button>
          </div>
        </form>
      </dialog>
    </main>
  `,
  styles: [`dialog { position: fixed; inset: 5vh 0 auto; width: min(36rem, 90vw); max-height: 85vh; overflow: auto; border: 1px solid var(--line); border-radius: 12px; padding: 1.5rem; z-index: 1000; } form { display: grid; gap: .8rem; } .image-fields { display: flex; flex-wrap: wrap; gap: 1rem; margin-top: 1rem; } .structure-image { display:block; max-width: 8rem; max-height: 5rem; object-fit: contain; }`],
})
export class StructureComponent implements OnInit, OnDestroy {
  private readonly dialogue = viewChild<ElementRef<HTMLDialogElement>>('dialogue');
  private readonly http = inject(HttpClient);
  structure?: Structure;
  logoUrl?: string;
  edition: Structure | null = null;
  chargement = true;
  envoi = false;
  erreur = '';
  message = '';

  ngOnInit(): void {
    this.http.get<Structure>('/api/structure').pipe(finalize(() => this.chargement = false)).subscribe({
      next: structure => { this.structure = structure; this.chargerLogo(structure); },
      error: error => this.erreur = error.status === 409
        ? 'Ce compte doit être rattaché à une structure avant de configurer ses coordonnées.'
        : 'Impossible de charger les paramètres.',
    });
  }
  ouvrir(): void {
    if (!this.structure) return;
    this.erreur = '';
    this.edition = {...this.structure};
    this.dialogue()?.nativeElement.showModal();
  }
  fermer(): void {
    if (this.envoi) return;
    this.dialogue()?.nativeElement.close();
    this.edition = null;
  }
  enregistrer(): void {
    if (!this.edition || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.message = '';
    this.http.put<Structure>('/api/structure', this.edition).pipe(finalize(() => this.envoi = false)).subscribe({
      next: structure => {
        this.structure = structure;
        this.dialogue()?.nativeElement.close();
        this.edition = null;
        this.message = 'Coordonnées enregistrées.';
      },
      error: error => this.erreur = error.status === 409
        ? 'Les paramètres ont été modifiés. Fermez le formulaire et rechargez la page.'
        : 'Enregistrement impossible. Vérifiez les champs et votre connexion.',
    });
  }
  importer(type: 'logo' | 'cachet', event: Event): void {
    const fichier = (event.target as HTMLInputElement).files?.[0];
    if (!fichier) return;
    if (fichier.type !== 'image/png' || fichier.size > 2_000_000) {
      this.erreur = 'Choisissez une image PNG de 2 Mo maximum.';
      return;
    }
    const donnees = new FormData();
    donnees.append('fichier', fichier);
    this.envoi = true;
    this.http.post<Structure>(`/api/structure/${type}`, donnees).pipe(finalize(() => this.envoi = false)).subscribe({
      next: structure => {
        this.structure = structure;
        this.chargerLogo(structure);
        this.message = `${type === 'logo' ? 'Logo' : 'Cachet'} enregistré.`;
      },
      error: () => this.erreur = 'Impossible de charger cette image.',
    });
  }
  private chargerLogo(structure: Structure): void {
    if (!structure.logo) return;
    this.http.get('/api/structure/logo', {responseType: 'blob'}).subscribe({next: fichier => {
      if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
      this.logoUrl = URL.createObjectURL(fichier);
    }});
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
  }
}
