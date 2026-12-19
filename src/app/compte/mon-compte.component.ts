import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { AuthService } from '../service/auth.service';
import { jetonWeb } from '../service/session-web';

interface MonCompte {
  prenom: string | null; nom: string | null; identifiant: string | null; email: string | null; telephone: string | null;
  role: string | null; structure: string | null; service: string | null; specialite: string | null;
}

const ROLES: Record<string, string> = {
  ADMIN: 'Direction', MEDECIN: 'Médecin', CAISSIER: 'Caissier', RECEPTIONNISTE: 'Réception', LABORANTIN: 'Laborantin',
  PHARMACIEN: 'Pharmacien', INFIRMIER: 'Infirmier', SAGE_FEMME: 'Sage-femme', KINESITHERAPEUTE: 'Kinésithérapeute', COMPTABLE: 'Comptable',
};

/**
 * Mon compte : qui je suis dans la structure, et la sécurité de mon accès (changer mon mot de passe).
 * Le mot de passe actuel est exigé ; une fois changé, les sessions ouvertes sur les autres appareils sont fermées.
 */
@Component({
  selector: 'app-mon-compte',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  template: `
<section class="ui-page compte">
  <header class="ui-heading">
    <div>
      <h1>Mon compte</h1>
      <p>Vos informations et la sécurité de votre accès.</p>
    </div>
  </header>

  <div class="grille">
    <article class="ui-panel identite">
      @if (compte(); as c) {
        <div class="avatar" aria-hidden="true">{{ initiales() }}</div>
        <h2>{{ nomComplet() }}</h2>
        <p class="role"><span class="ui-tag">{{ libelleRole(c.role) }}</span>@if (c.specialite) { <span class="ui-tag neutral">{{ c.specialite }}</span> }</p>
        <dl>
          @if (c.structure) { <div><dt><mat-icon aria-hidden="true">business</mat-icon>Structure</dt><dd>{{ c.structure }}</dd></div> }
          @if (c.service) { <div><dt><mat-icon aria-hidden="true">account_tree</mat-icon>Service</dt><dd>{{ c.service }}</dd></div> }
          @if (c.identifiant && c.identifiant !== c.email) { <div><dt><mat-icon aria-hidden="true">badge</mat-icon>Identifiant</dt><dd>{{ c.identifiant }}</dd></div> }
          @if (c.email) { <div><dt><mat-icon aria-hidden="true">mail</mat-icon>E-mail</dt><dd>{{ c.email }}</dd></div> }
          @if (c.telephone) { <div><dt><mat-icon aria-hidden="true">call</mat-icon>Téléphone</dt><dd>{{ c.telephone }}</dd></div> }
        </dl>
        <p class="aide"><mat-icon aria-hidden="true">info</mat-icon>Une information est fausse ? Demandez à la direction de la corriger.</p>
      } @else if (erreurCompte()) {
        <p class="alerte" role="alert">{{ erreurCompte() }}</p>
      } @else {
        <p role="status" class="muted">Chargement…</p>
      }
    </article>

    <article class="ui-panel securite">
      <div class="titre-bloc">
        <span class="pastille"><mat-icon aria-hidden="true">lock</mat-icon></span>
        <div>
          <h2>Changer mon mot de passe</h2>
          <p class="muted">Choisissez un mot de passe que vous seul connaissez. Ne le notez pas sur un papier visible.</p>
        </div>
      </div>

      @if (succes()) {
        <div class="bravo" role="status">
          <mat-icon aria-hidden="true">verified_user</mat-icon>
          <div><strong>Mot de passe changé.</strong>
            <p>Vous restez connecté ici. Les sessions ouvertes sur vos autres appareils ont été fermées : reconnectez-vous-y avec le nouveau mot de passe.</p></div>
        </div>
      }

      <form (ngSubmit)="valider()" autocomplete="on" novalidate>
        <input type="text" name="username" autocomplete="username" [value]="compte()?.identifiant ?? ''" hidden>
        <label class="ui-field">Mot de passe actuel
          <span class="champ">
            <input [type]="voirAncien() ? 'text' : 'password'" name="ancien" [(ngModel)]="ancien" autocomplete="current-password" required>
            <button type="button" class="oeil" (click)="voirAncien.set(!voirAncien())" [attr.aria-label]="voirAncien() ? 'Masquer' : 'Afficher'">
              <mat-icon>{{ voirAncien() ? 'visibility_off' : 'visibility' }}</mat-icon></button>
          </span>
        </label>

        <label class="ui-field">Nouveau mot de passe
          <span class="champ">
            <input [type]="voirNouveau() ? 'text' : 'password'" name="nouveau" [ngModel]="nouveau()" (ngModelChange)="nouveau.set($event)"
                   autocomplete="new-password" required maxlength="72" aria-describedby="force-mdp">
            <button type="button" class="oeil" (click)="voirNouveau.set(!voirNouveau())" [attr.aria-label]="voirNouveau() ? 'Masquer' : 'Afficher'">
              <mat-icon>{{ voirNouveau() ? 'visibility_off' : 'visibility' }}</mat-icon></button>
          </span>
        </label>
        <div class="force" id="force-mdp" aria-live="polite">
          <div class="barres" [attr.data-niveau]="force().niveau">@for (i of [1,2,3,4]; track i) { <span [class.plein]="force().niveau >= i"></span> }</div>
          <span class="libelle-force">{{ nouveau() ? force().libelle : 'Force du mot de passe' }}</span>
        </div>
        <ul class="criteres">
          @for (c of criteres(); track c.texte) {
            <li [class.ok]="c.ok"><mat-icon aria-hidden="true">{{ c.ok ? 'check_circle' : 'radio_button_unchecked' }}</mat-icon>{{ c.texte }}</li>
          }
        </ul>

        <label class="ui-field">Retapez le nouveau mot de passe
          <input [type]="voirNouveau() ? 'text' : 'password'" name="confirmation" [ngModel]="confirmation()" (ngModelChange)="confirmation.set($event)"
                 autocomplete="new-password" required maxlength="72">
        </label>
        @if (confirmation() && confirmation() !== nouveau()) { <p class="petit erreur">Les deux saisies ne sont pas identiques.</p> }
        @else if (confirmation() && confirmation() === nouveau()) { <p class="petit ok"><mat-icon aria-hidden="true">check</mat-icon>Les deux saisies sont identiques.</p> }

        @if (erreur()) { <p class="alerte" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }
        <div class="actions">
          <button class="ui-button primary" type="submit" [disabled]="envoi()">
            <mat-icon aria-hidden="true">{{ envoi() ? 'hourglass_top' : 'lock_reset' }}</mat-icon>{{ envoi() ? 'Enregistrement…' : 'Changer le mot de passe' }}</button>
        </div>
      </form>

      <ul class="conseils">
        <li><mat-icon aria-hidden="true">tips_and_updates</mat-icon>Une phrase facile à retenir fait un bon mot de passe : « Mon fils joue au foot le samedi ! »</li>
        <li><mat-icon aria-hidden="true">shield</mat-icon>Personne de Keneyaso ni de la direction ne vous demandera jamais votre mot de passe.</li>
      </ul>
    </article>
  </div>
</section>`,
  styles: [`
    .compte { max-width: 1100px; }
    .grille { display: grid; grid-template-columns: minmax(16rem, 22rem) 1fr; gap: 1.2rem; align-items: start; }
    @media (max-width: 860px) { .grille { grid-template-columns: 1fr; } }
    .identite { text-align: center; }
    .avatar { width: 5.2rem; height: 5.2rem; margin: .4rem auto .8rem; border-radius: 50%; display: grid; place-items: center;
      background: linear-gradient(135deg, #0d9488, #09665c); color: #fff; font: 700 1.8rem var(--title-font); box-shadow: 0 6px 18px #09665c40; }
    .identite h2 { margin: 0 0 .4rem; font-size: 1.3rem; }
    .role { display: flex; justify-content: center; gap: .35rem; flex-wrap: wrap; margin: 0 0 1rem; }
    dl { margin: 0; text-align: left; display: grid; gap: .1rem; border-top: 1px solid var(--line); padding-top: .7rem; }
    dl div { display: flex; justify-content: space-between; gap: .8rem; padding: .45rem 0; border-bottom: 1px dashed var(--line); }
    dt { display: flex; align-items: center; gap: .4rem; color: var(--muted); font-size: .88rem; }
    dt mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    dd { margin: 0; font-weight: 600; text-align: right; overflow-wrap: anywhere; }
    .aide { display: flex; gap: .4rem; align-items: flex-start; text-align: left; font-size: .85rem; color: var(--muted); margin: .9rem 0 0; }
    .aide mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; flex: none; }
    .titre-bloc { display: flex; gap: .8rem; align-items: flex-start; margin-bottom: 1rem; }
    .titre-bloc h2 { margin: 0 0 .2rem; }
    .titre-bloc p { margin: 0; }
    .pastille { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 12px; background: var(--accent-soft); color: var(--accent); flex: none; }
    form { display: grid; gap: .8rem; max-width: 30rem; }
    .champ { position: relative; display: block; }
    .champ input { width: 100%; padding-right: 2.8rem; }
    .oeil { position: absolute; right: .25rem; top: 50%; transform: translateY(-50%); border: 0; background: none; cursor: pointer; color: var(--muted); padding: .35rem; display: grid; }
    input[type=password], input[type=text] { min-height: 44px; padding: .5rem .7rem; border: 1px solid var(--control-line); border-radius: 8px; font: inherit; }
    .force { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .7rem; margin-top: -.3rem; }
    .libelle-force { white-space: nowrap; }
    .barres { display: flex; gap: .25rem; }
    .barres span { width: 2.6rem; height: .38rem; border-radius: 4px; background: #e3e9e8; transition: background .2s; }
    .barres[data-niveau="1"] span.plein { background: #dc2626; }
    .barres[data-niveau="2"] span.plein { background: #f59e0b; }
    .barres[data-niveau="3"] span.plein { background: #16a34a; }
    .barres[data-niveau="4"] span.plein { background: #0f766e; }
    .libelle-force { font-size: .85rem; font-weight: 600; color: var(--muted); }
    .criteres { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: .25rem .8rem; font-size: .85rem; color: var(--muted); }
    .criteres li { display: flex; align-items: center; gap: .35rem; }
    .criteres mat-icon { font-size: 1.05rem; width: 1.05rem; height: 1.05rem; }
    .criteres li.ok { color: #146c43; }
    .petit { margin: -.4rem 0 0; font-size: .85rem; display: flex; align-items: center; gap: .3rem; }
    .petit mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .petit.erreur { color: #9b1c2e; }
    .petit.ok { color: #146c43; }
    .alerte { display: flex; gap: .45rem; align-items: center; color: #8f1d2c; background: #fde9ec; border-radius: 10px; padding: .6rem .8rem; margin: 0; }
    .actions { display: flex; gap: .6rem; }
    .bravo { display: flex; gap: .7rem; padding: .85rem 1rem; border-radius: 12px; background: #e7f7ee; border: 1px solid #b6e3c8; color: #14532d; margin-bottom: 1rem; }
    .bravo mat-icon { color: #16a34a; flex: none; }
    .bravo p { margin: .2rem 0 0; }
    .conseils { list-style: none; padding: 0; margin: 1.3rem 0 0; display: grid; gap: .45rem; font-size: .86rem; color: var(--muted); border-top: 1px solid var(--line); padding-top: .9rem; }
    .conseils li { display: flex; gap: .45rem; align-items: flex-start; }
    .conseils mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; color: var(--accent); flex: none; }
  `],
})
export class MonCompteComponent {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly compte = signal<MonCompte | null>(null);
  readonly erreurCompte = signal('');
  ancien = '';
  readonly nouveau = signal('');
  readonly confirmation = signal('');
  readonly voirAncien = signal(false);
  readonly voirNouveau = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly succes = signal(false);

  readonly criteres = computed(() => {
    const m = this.nouveau();
    const ident = (this.compte()?.identifiant ?? '').toLowerCase();
    return [
      {texte: '12 caractères au moins', ok: m.length >= 12},
      {texte: 'Une majuscule et une minuscule', ok: /[a-zà-ÿ]/.test(m) && /[A-ZÀ-Ý]/.test(m)},
      {texte: 'Un chiffre', ok: /\d/.test(m)},
      {texte: 'Un symbole ou un espace', ok: /[^\p{L}\p{N}]/u.test(m)},
      {texte: 'Différent de votre identifiant', ok: m.length > 0 && (!ident || !m.toLowerCase().includes(ident))},
    ];
  });

  readonly force = computed(() => {
    const m = this.nouveau();
    if (!m) return {niveau: 0, libelle: ''};
    const points = this.criteres().filter(c => c.ok).length + (m.length >= 16 ? 1 : 0);
    if (m.length < 12) return {niveau: 1, libelle: 'Trop court'};
    if (points <= 3) return {niveau: 2, libelle: 'Moyen'};
    if (points <= 5) return {niveau: 3, libelle: 'Solide'};
    return {niveau: 4, libelle: 'Très solide'};
  });

  constructor() {
    this.http.get<MonCompte>('/api/auth/moi', {headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({
      next: c => this.compte.set(c),
      error: () => this.erreurCompte.set('Impossible de charger vos informations.'),
    });
  }

  nomComplet(): string {
    const c = this.compte();
    return [c?.prenom, c?.nom].filter(Boolean).join(' ') || c?.identifiant || 'Mon compte';
  }
  initiales(): string {
    return this.nomComplet().split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]?.toUpperCase()).join('');
  }
  libelleRole(role: string | null): string { return role ? (ROLES[role] ?? role.charAt(0) + role.slice(1).toLowerCase()) : 'Personnel'; }

  valider(): void {
    if (this.envoi()) return;
    this.succes.set(false);
    const nouveau = this.nouveau();
    if (!this.ancien) { this.erreur.set('Saisissez votre mot de passe actuel.'); return; }
    if (nouveau.length < 12) { this.erreur.set('Le nouveau mot de passe doit faire au moins 12 caractères.'); return; }
    if (new TextEncoder().encode(nouveau).length > 72) { this.erreur.set('Le nouveau mot de passe est trop long.'); return; }
    if (nouveau !== this.confirmation()) { this.erreur.set('Les deux nouveaux mots de passe ne sont pas identiques.'); return; }
    if (nouveau === this.ancien) { this.erreur.set('Choisissez un mot de passe différent de l’actuel.'); return; }
    if (!this.criteres()[4].ok) { this.erreur.set('Le mot de passe ne doit pas contenir votre identifiant.'); return; }
    this.erreur.set('');
    this.envoi.set(true);
    this.auth.changerMotDePasse(this.ancien, nouveau).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: () => {
        this.ancien = '';
        this.nouveau.set('');
        this.confirmation.set('');
        this.voirAncien.set(false);
        this.voirNouveau.set(false);
        this.succes.set(true);
        setTimeout(() => document.querySelector('app-mon-compte .bravo')?.scrollIntoView({block: 'center', behavior: 'smooth'}));
      },
      error: e => this.erreur.set((typeof e.error === 'object' && e.error?.detail) ? String(e.error.detail)
        : e.status === 429 ? 'Trop d’essais. Patientez quelques minutes.' : 'Le changement a échoué. Réessayez.'),
    });
  }
}
