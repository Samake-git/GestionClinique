import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';

@Component({
  standalone: true, imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="page-shell" style="max-width:38rem;margin:auto">
      <h1>Créer votre espace de santé</h1>
      <p>Renseignez votre établissement et le compte de son administrateur.</p>
      <p *ngIf="message" role="status">{{ message }}</p>
      <form *ngIf="!termine" class="ui-panel" #form="ngForm" (ngSubmit)="inscrire()">
        <label class="ui-field">Nom officiel de l’établissement<input name="nom" [(ngModel)]="nom" required maxlength="180" autocomplete="organization"></label>
        <label class="ui-field">Email de l’administrateur<input name="email" type="email" email [(ngModel)]="email" required maxlength="255" autocomplete="username"></label>
        <label class="ui-field">Mot de passe, 12 caractères minimum<input name="password" type="password" [(ngModel)]="password" required minlength="12" maxlength="72" autocomplete="new-password"></label>
        <label class="ui-field">Confirmez le mot de passe<input name="confirmation" type="password" [(ngModel)]="confirmation" required autocomplete="new-password"></label>
        <p>Les modules souscrits seront activés après validation de votre abonnement.</p>
        <button class="ui-button primary" [disabled]="form.invalid || password !== confirmation || busy">{{ busy ? 'Création…' : 'Créer mon espace' }}</button>
      </form>
      <a routerLink="/login">Se connecter</a>
    </main>`,
  styles: ['form { display:grid; gap:1rem; margin-bottom:1rem; }'],
})
export class InscriptionComponent {
  private readonly http = inject(HttpClient);
  nom = ''; email = ''; password = ''; confirmation = ''; message = ''; busy = false; termine = false;
  inscrire(): void {
    if (this.busy || this.password !== this.confirmation) return;
    this.busy = true;
    this.http.post<{message: string}>('/api/auth/inscription-structure', {nom: this.nom, email: this.email, password: this.password})
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: result => { this.termine = true; this.password = ''; this.confirmation = ''; this.message = result.message; },
        error: () => this.message = 'Création impossible. Vérifiez les champs ou connectez-vous si vous possédez déjà un compte.',
      });
  }
}
