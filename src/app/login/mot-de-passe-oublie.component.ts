import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

/**
 * Mot de passe oublié, hors connexion. Deux cas :
 * - demande : la direction est prévenue (et un lien part par e-mail si le compte en a un) ; la réponse ne dit jamais
 *   si le compte existe ;
 * - lien reçu par e-mail (#jeton=…) : choix du nouveau mot de passe. Le jeton est dans le fragment, jamais envoyé
 *   au serveur dans l'adresse, et retiré de la barre d'adresse dès la lecture.
 */
@Component({
  selector: 'app-mot-de-passe-oublie',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule, RouterLink],
  template: `
<main class="page">
  @if (jeton) {
    <form class="carte" [formGroup]="nouveau" (ngSubmit)="reinitialiser()">
      <mat-icon aria-hidden="true" class="icone">lock_reset</mat-icon>
      <h1>Choisir un nouveau mot de passe</h1>
      @if (!termine) {
        <label for="mdp">Nouveau mot de passe <small>(12 caractères au moins)</small></label>
        <input id="mdp" [type]="voir ? 'text' : 'password'" formControlName="mdp" autocomplete="new-password">
        <label for="mdp2">Retapez-le</label>
        <input id="mdp2" [type]="voir ? 'text' : 'password'" formControlName="mdp2" autocomplete="new-password">
        <label class="voir"><input type="checkbox" (change)="voir = !voir"> Afficher</label>
        @if (erreur) { <p class="erreur" role="alert">{{ erreur }}</p> }
        <button class="ui-button primary" type="submit" [disabled]="envoi"><mat-icon aria-hidden="true">check</mat-icon> Enregistrer</button>
      } @else {
        <p class="ok" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon> Mot de passe changé. Les autres sessions ouvertes avec l’ancien sont fermées.</p>
        <a class="ui-button primary" routerLink="/login">Se connecter</a>
      }
    </form>
  } @else {
    <form class="carte" [formGroup]="demande" (ngSubmit)="demander()">
      <mat-icon aria-hidden="true" class="icone">help</mat-icon>
      <h1>Mot de passe oublié</h1>
      @if (!message) {
        <p>Indiquez votre e-mail ou votre identifiant (le téléphone pour un patient). Ce mot de passe sert aussi à ouvrir les dossiers médicaux : un seul à retrouver.</p>
        <label for="identifiant">E-mail ou identifiant</label>
        <input id="identifiant" formControlName="identifiant" autocomplete="username" autocapitalize="none" spellcheck="false">
        @if (erreur) { <p class="erreur" role="alert">{{ erreur }}</p> }
        <button class="ui-button primary" type="submit" [disabled]="envoi"><mat-icon aria-hidden="true">send</mat-icon> Envoyer la demande</button>
      } @else {
        <p class="ok" role="status"><mat-icon aria-hidden="true">mark_email_read</mat-icon> {{ message }}</p>
        <ul class="etapes">
          <li><b>Personnel :</b> la direction vérifie votre identité et vous remet un mot de passe provisoire, à changer dès la connexion.</li>
          <li><b>Patient :</b> l’accueil vous remet un nouvel accès au portail, sur présentation d’une pièce d’identité.</li>
          <li>Personne ne vous demandera jamais votre mot de passe, ni par téléphone ni par message.</li>
        </ul>
      }
    </form>
  }
  <a class="retour" routerLink="/login"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour à la connexion</a>
</main>`,
  styles: [`
    .page { min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 1rem; padding: 1rem; background: #f3f7f6; }
    .carte { width: min(28rem, 100%); display: grid; gap: .5rem; padding: 1.6rem; border-radius: 14px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f; }
    .icone { font-size: 2.4rem; width: 2.4rem; height: 2.4rem; color: #0f766e; justify-self: center; }
    h1 { margin: 0 0 .3rem; text-align: center; font-size: 1.35rem; }
    p { margin: 0 0 .4rem; color: #4d625e; }
    label { font-weight: 600; margin-top: .3rem; }
    label small { font-weight: 400; color: #5d6f6b; }
    input:not([type=checkbox]) { min-height: 44px; padding: .5rem .7rem; border: 1px solid var(--control-line, #b9c8c4); border-radius: 8px; font: inherit; }
    .voir { display: flex; gap: .4rem; align-items: center; font-weight: 400; }
    .erreur { color: #9b1c2e; margin: 0; }
    .ok { display: flex; gap: .5rem; align-items: flex-start; color: #14532d; }
    .ok mat-icon { flex: none; color: #15803d; }
    .etapes { margin: 0; padding-left: 1.1rem; display: grid; gap: .35rem; color: #33463f; }
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: #0f766e; font-weight: 600; }
  `],
})
export class MotDePasseOublieComponent {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly jeton = MotDePasseOublieComponent.lireJeton();
  readonly demande = this.fb.group({identifiant: ['', [Validators.required, Validators.maxLength(254)]]});
  readonly nouveau = this.fb.group({mdp: ['', [Validators.required, Validators.minLength(12)]], mdp2: ['', Validators.required]});
  message = '';
  erreur = '';
  envoi = false;
  voir = false;
  termine = false;

  /** Lit le jeton du fragment puis l'efface de l'adresse (historique, captures d'écran). */
  private static lireJeton(): string | null {
    if (typeof window === 'undefined') return null;
    const jeton = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('jeton');
    if (jeton) history.replaceState(null, '', window.location.pathname);
    return jeton;
  }

  demander(): void {
    if (this.envoi) return;
    if (this.demande.invalid) { this.erreur = 'Indiquez votre e-mail ou votre identifiant.'; return; }
    this.envoi = true;
    this.erreur = '';
    this.http.post<{message: string}>('/api/auth/mot-de-passe-oublie', {identifiant: this.demande.getRawValue().identifiant.trim()})
      .pipe(finalize(() => this.envoi = false))
      .subscribe({
        next: r => this.message = r.message,
        error: e => this.erreur = e.status === 429 ? 'Trop de demandes. Réessayez dans quelques minutes.' : 'Demande impossible pour le moment. Réessayez.',
      });
  }

  reinitialiser(): void {
    if (this.envoi || !this.jeton) return;
    const {mdp, mdp2} = this.nouveau.getRawValue();
    if (this.nouveau.invalid) { this.erreur = 'Le mot de passe doit faire au moins 12 caractères.'; return; }
    if (mdp !== mdp2) { this.erreur = 'Les deux mots de passe ne sont pas identiques.'; return; }
    this.envoi = true;
    this.erreur = '';
    this.http.post('/api/auth/reinitialiser-mot-de-passe', {jeton: this.jeton, nouveauMotDePasse: mdp})
      .pipe(finalize(() => this.envoi = false))
      .subscribe({
        next: () => this.termine = true,
        error: e => this.erreur = (typeof e.error === 'object' && e.error?.detail) ? String(e.error.detail)
          : e.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.' : 'Ce lien n’est plus valable. Refaites une demande.',
      });
  }
}
