import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { VitrineComponent } from '../acces/vitrine.component';

interface TypeEtablissement { valeur: string; icone: string; }

/** Création de l'espace d'un établissement et de son compte administrateur. */
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, MatIconModule, VitrineComponent],
  template: `
    <div class="acces">
      <app-vitrine titre="Votre établissement en ligne en quelques minutes."
        texte="Créez votre espace, puis activez seulement les modules dont votre équipe a besoin." />

      <main class="volet">
        @if (!termine) {
          <section class="carte-acces large" aria-labelledby="titre-inscription">
            <header>
              <h1 id="titre-inscription">Créer l’espace de mon établissement</h1>
              <p>Vous avez déjà un compte ? <a class="lien-discret" routerLink="/login">Se connecter</a></p>
            </header>

            <form class="formulaire" #form="ngForm" (ngSubmit)="inscrire()" novalidate>
              <fieldset class="etape">
                <legend><span class="numero">1</span>Votre établissement</legend>
                <label class="champ">Nom officiel
                  <span class="saisie"><mat-icon aria-hidden="true">apartment</mat-icon>
                    <input name="nom" [(ngModel)]="nom" required maxlength="180" autocomplete="organization" placeholder="Ex. Clinique du Fleuve"></span>
                </label>
                <div class="champ" role="radiogroup" aria-label="Type d’établissement">Type d’établissement
                  <div class="types">
                    @for (t of types; track t.valeur) {
                      <label class="type" [class.choisi]="type === t.valeur">
                        <input type="radio" name="type" [value]="t.valeur" [(ngModel)]="type">
                        <mat-icon aria-hidden="true">{{ t.icone }}</mat-icon>{{ t.valeur }}
                      </label>
                    }
                  </div>
                </div>
                <div class="deux">
                  <label class="champ"><span>Téléphone <small>· facultatif</small></span>
                    <span class="saisie"><mat-icon aria-hidden="true">call</mat-icon>
                      <input name="telephone" type="tel" [(ngModel)]="telephone" maxlength="40" autocomplete="tel" placeholder="+223 70 00 00 00"></span>
                  </label>
                  <label class="champ"><span>Ville ou adresse <small>· facultatif</small></span>
                    <span class="saisie"><mat-icon aria-hidden="true">location_on</mat-icon>
                      <input name="adresse" [(ngModel)]="adresse" maxlength="255" autocomplete="address-level2" placeholder="Bamako, ACI 2000"></span>
                  </label>
                </div>
              </fieldset>

              <fieldset class="etape">
                <legend><span class="numero">2</span>Compte administrateur</legend>
                <label class="champ">Adresse e-mail
                  <span class="saisie"><mat-icon aria-hidden="true">mail</mat-icon>
                    <input name="email" type="email" email [(ngModel)]="email" required maxlength="255" autocomplete="username" placeholder="direction@etablissement.ml"></span>
                </label>
                <label class="champ"><span>Mot de passe <small>· 12 caractères minimum</small></span>
                  <span class="saisie"><mat-icon aria-hidden="true">lock</mat-icon>
                    <input name="password" [type]="voir ? 'text' : 'password'" [(ngModel)]="password" required minlength="12" maxlength="72" autocomplete="new-password">
                    <button type="button" class="voir" (click)="voir = !voir" [attr.aria-label]="voir ? 'Masquer les mots de passe' : 'Afficher les mots de passe'" [attr.aria-pressed]="voir">
                      <mat-icon aria-hidden="true">{{ voir ? 'visibility_off' : 'visibility' }}</mat-icon></button></span>
                  @if (password) {
                    <span class="force" [attr.data-niveau]="force.niveau" aria-live="polite">
                      <span class="jauge"><span></span><span></span><span></span></span>{{ force.libelle }}</span>
                  }
                </label>
                <label class="champ">Confirmez le mot de passe
                  <span class="saisie"><mat-icon aria-hidden="true">lock_reset</mat-icon>
                    <input name="confirmation" [type]="voir ? 'text' : 'password'" [(ngModel)]="confirmation" required autocomplete="new-password"></span>
                  @if (confirmation && password !== confirmation) { <small class="ko">Les deux mots de passe ne correspondent pas.</small> }
                </label>
              </fieldset>

              <p class="message info"><mat-icon aria-hidden="true">info</mat-icon>
                La création est gratuite. Vous choisirez ensuite vos modules dans « Mon abonnement » ; ils s’ouvrent dès le paiement.</p>
              @if (erreur) { <p class="message erreur" role="alert"><mat-icon aria-hidden="true">error</mat-icon>{{ erreur }}</p> }
              <button type="submit" class="bouton-principal" [disabled]="form.invalid || password !== confirmation || busy">
                {{ busy ? 'Création de votre espace…' : 'Créer mon espace' }}
                @if (!busy) { <mat-icon aria-hidden="true">arrow_forward</mat-icon> }
              </button>
            </form>
          </section>
        } @else {
          <section class="carte-acces succes" aria-labelledby="titre-succes" role="status">
            <span class="pastille"><mat-icon aria-hidden="true">check</mat-icon></span>
            <header>
              <h1 id="titre-succes">Votre espace est prêt</h1>
              <p>{{ nomCree }} est créé. Connectez-vous avec <strong>{{ email }}</strong> pour compléter votre profil et choisir vos modules.</p>
            </header>
            <ol class="suite">
              <li><mat-icon aria-hidden="true">login</mat-icon>Connectez-vous avec votre adresse e-mail.</li>
              <li><mat-icon aria-hidden="true">widgets</mat-icon>Choisissez vos modules dans « Mon abonnement ».</li>
              <li><mat-icon aria-hidden="true">group_add</mat-icon>Ajoutez les comptes de votre équipe.</li>
            </ol>
            <a class="bouton-principal" routerLink="/login">Se connecter<mat-icon aria-hidden="true">arrow_forward</mat-icon></a>
          </section>
        }
      </main>
    </div>`,
  styleUrls: ['../acces/acces.css'],
  styles: [`
    .etape { border: 0; margin: 0; padding: 1.2rem; display: grid; gap: 1rem; background: #fff; border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--panel-shadow); }
    .etape legend { float: left; width: 100%; display: flex; align-items: center; gap: .6rem; margin-bottom: .2rem; font-weight: 750; font-size: 1.02rem; color: var(--ink); }
    .numero { display: grid; place-items: center; width: 1.7rem; height: 1.7rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: .85rem; }
    .types { display: flex; flex-wrap: wrap; gap: .5rem; }
    .type { position: relative; display: inline-flex; align-items: center; gap: .4rem; padding: .5rem .8rem; border: 1px solid #c3d2cf; border-radius: 99px; background: #fff; font-weight: 650; font-size: .88rem; cursor: pointer; transition: all .15s; }
    .type mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; color: #5d7471; }
    .type input { position: absolute; opacity: 0; pointer-events: none; }
    .type:hover { border-color: var(--accent); }
    .type.choisi { background: var(--accent); border-color: var(--accent); color: #fff; }
    .type.choisi mat-icon { color: #fff; }
    .type:has(input:focus-visible) { outline: 3px solid #0b746d; outline-offset: 2px; }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    .force { display: flex; align-items: center; gap: .6rem; font-size: .8rem; font-weight: 650; color: var(--muted); }
    .jauge { display: flex; gap: 4px; }
    .jauge span { width: 2.2rem; height: .3rem; border-radius: 99px; background: #dfe7e5; }
    .force[data-niveau='1'] .jauge span:nth-child(-n+1) { background: #c2414f; }
    .force[data-niveau='2'] .jauge span:nth-child(-n+2) { background: #d08a17; }
    .force[data-niveau='3'] .jauge span { background: #18875f; }
    .ko { color: #a3303f !important; font-weight: 650 !important; }
    .succes { justify-items: start; }
    .pastille { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); box-shadow: 0 0 0 8px #e2f4ef80; }
    .pastille mat-icon { font-size: 1.9rem; width: 1.9rem; height: 1.9rem; }
    .suite { list-style: none; margin: 0; padding: 0; display: grid; gap: .7rem; width: 100%; }
    .suite li { display: flex; align-items: center; gap: .7rem; padding: .75rem .9rem; background: #fff; border: 1px solid var(--line); border-radius: 12px; font-weight: 600; }
    .suite mat-icon { color: var(--accent); }
    a.bouton-principal { text-decoration: none; }
    @media (max-width: 560px) { .deux { grid-template-columns: 1fr; } .etape { padding: 1rem; } }
  `],
})
export class InscriptionComponent {
  private readonly http = inject(HttpClient);
  readonly types: TypeEtablissement[] = [
    {valeur: 'Clinique', icone: 'local_hospital'}, {valeur: 'Hôpital', icone: 'emergency'},
    {valeur: 'Centre de santé', icone: 'health_and_safety'}, {valeur: 'Laboratoire', icone: 'biotech'},
    {valeur: 'Cabinet', icone: 'medical_services'},
  ];
  nom = ''; type = 'Clinique'; telephone = ''; adresse = '';
  email = ''; password = ''; confirmation = '';
  voir = false; busy = false; termine = false; erreur = ''; nomCree = '';

  get force(): {niveau: number; libelle: string} {
    const p = this.password;
    if (p.length < 12) return {niveau: 1, libelle: `Trop court (${p.length}/12)`};
    const familles = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length;
    return familles >= 3 || p.length >= 16 ? {niveau: 3, libelle: 'Solide'} : {niveau: 2, libelle: 'Correct'};
  }

  inscrire(): void {
    if (this.busy || this.password !== this.confirmation) return;
    this.busy = true;
    this.erreur = '';
    this.http.post<{message: string}>('/api/auth/inscription-structure', {
      nom: this.nom, email: this.email, password: this.password,
      typeStructure: this.type, telephone: this.telephone, adresse: this.adresse,
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: () => { this.nomCree = this.nom.trim(); this.termine = true; this.password = ''; this.confirmation = ''; },
      error: (e: HttpErrorResponse) => this.erreur = e.status === 409
        ? 'Cette adresse e-mail est déjà utilisée. Connectez-vous, ou choisissez une autre adresse.'
        : e.status === 0 ? 'Connexion au serveur impossible. Vérifiez le réseau et réessayez.'
        : 'Création impossible. Vérifiez les champs et réessayez.',
    });
  }
}
