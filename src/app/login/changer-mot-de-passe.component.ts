import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { memoriserPourCoupure } from '../hors-ligne/deverrouillage';
import { utilisateurDuJeton } from '../hors-ligne/hors-ligne.service';
import { AuthService } from '../service/auth.service';
import { jetonWeb } from '../service/session-web';

/**
 * Première connexion d'un compte créé avec un mot de passe provisoire (par l'assistant ou l'administration) :
 * la personne choisit son propre mot de passe, puis arrive sur la page de son rôle.
 */
@Component({
  selector: 'app-changer-mot-de-passe',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
<main class="page">
  <form class="carte" [formGroup]="form" (ngSubmit)="valider()">
    <mat-icon aria-hidden="true" class="icone">key</mat-icon>
    <h1>{{ provisoire ? 'Choisissez votre mot de passe' : 'Changer mon mot de passe' }}</h1>
    @if (provisoire) {
      <p>Votre compte a été créé avec un mot de passe provisoire. Choisissez-en un que vous seul connaissez pour continuer.</p>
    }
    <label for="ancien">{{ provisoire ? 'Mot de passe provisoire' : 'Mot de passe actuel' }}</label>
    <input id="ancien" type="password" formControlName="ancien" autocomplete="current-password">
    <label for="nouveau">Nouveau mot de passe <small>(12 caractères au moins)</small></label>
    <input id="nouveau" [type]="voir ? 'text' : 'password'" formControlName="nouveau" autocomplete="new-password">
    <label for="confirmation">Retapez le nouveau mot de passe</label>
    <input id="confirmation" [type]="voir ? 'text' : 'password'" formControlName="confirmation" autocomplete="new-password">
    <label class="voir"><input type="checkbox" (change)="voir = !voir"> Afficher les mots de passe</label>
    @if (erreur) { <p class="erreur" role="alert">{{ erreur }}</p> }
    <button class="ui-button primary" type="submit" [disabled]="envoi">
      <mat-icon aria-hidden="true">check</mat-icon> Enregistrer et continuer</button>
    <button class="ui-button" type="button" (click)="deconnecter()">Se déconnecter</button>
  </form>
</main>`,
  styles: [`
    .page { min-height: 100vh; display: grid; place-items: center; padding: 1rem; background: #f3f7f6; }
    .carte { width: min(26rem, 100%); display: grid; gap: .5rem; padding: 1.6rem; border-radius: 14px; background: #fff; box-shadow: 0 10px 40px #0f2b2a1f; }
    .icone { font-size: 2.4rem; width: 2.4rem; height: 2.4rem; color: #0f766e; justify-self: center; }
    h1 { margin: 0 0 .3rem; text-align: center; font-size: 1.35rem; }
    p { margin: 0 0 .4rem; color: #4d625e; }
    label { font-weight: 600; margin-top: .3rem; }
    label small { font-weight: 400; color: #5d6f6b; }
    input[type=password], input[type=text] { min-height: 44px; padding: .5rem .7rem; border: 1px solid var(--control-line, #b9c8c4); border-radius: 8px; font: inherit; }
    .voir { display: flex; gap: .4rem; align-items: center; font-weight: 400; }
    .erreur { color: #9b1c2e; margin: 0; }
  `],
})
export class ChangerMotDePasseComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly provisoire = this.auth.doitChangerMotDePasse();
  readonly form = inject(FormBuilder).nonNullable.group({
    ancien: ['', Validators.required],
    nouveau: ['', [Validators.required, Validators.minLength(12)]],
    confirmation: ['', Validators.required],
  });
  voir = false;
  envoi = false;
  erreur = '';

  valider(): void {
    if (this.envoi) return;
    const {ancien, nouveau, confirmation} = this.form.getRawValue();
    if (this.form.invalid) { this.erreur = 'Remplissez les trois champs. Le nouveau mot de passe doit faire au moins 12 caractères.'; return; }
    if (nouveau !== confirmation) { this.erreur = 'Les deux nouveaux mots de passe ne sont pas identiques.'; return; }
    if (nouveau === ancien) { this.erreur = 'Choisissez un mot de passe différent de l’ancien.'; return; }
    this.envoi = true;
    this.erreur = '';
    this.auth.changerMotDePasse(ancien, nouveau).pipe(
      switchMap(() => this.auth.refreshPermissions()),
      finalize(() => this.envoi = false),
    ).subscribe({
      next: verifie => {
        if (verifie) {
          this.garderPourCoupure(nouveau);
          void this.router.navigate([this.auth.accueil()]);
        } else this.erreur = 'Mot de passe changé. Reconnectez-vous si la session ne reprend pas.';
      },
      error: e => this.erreur = (typeof e.error === 'object' && e.error?.detail) ? String(e.error.detail) : 'Changement impossible. Réessayez.',
    });
  }

  /** Dès le premier jour, la personne peut rouvrir sa session sur ce poste pendant une coupure, avec son nouveau mot de passe. */
  private garderPourCoupure(motDePasse: string): void {
    const profil = this.auth.profilCourant(), compte = utilisateurDuJeton(), jeton = jetonWeb();
    if (profil && !profil.plateforme && compte && jeton) void memoriserPourCoupure(compte, compte, motDePasse, {jeton, profil});
  }

  deconnecter(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
