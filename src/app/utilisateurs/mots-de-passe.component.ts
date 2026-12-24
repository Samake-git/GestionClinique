import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { jetonWeb } from '../service/session-web';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ModaleComponent } from '../shared/modale.component';
import { ROLES_JOURNAL } from '../shared/historique.component';

interface Demande { id: number; utilisateurId: number; nom: string; role: string | null; identifiant: string; telephone: string | null;
  demandeLe: string; courrielEnvoye: boolean; }
interface Compte { id: number; nom: string; prenom: string; email: string | null; username: string | null; roleType?: {nom: string} | null; }
interface Cible { id: number; nom: string; role: string | null; identifiant: string; }

/**
 * Direction : mots de passe oubliés. On vérifie l'identité en personne, puis on remet un mot de passe provisoire,
 * montré une seule fois, que la personne change dès sa connexion. Chaque remise est tracée dans le journal.
 */
@Component({
  selector: 'app-mots-de-passe',
  standalone: true,
  imports: [MatIconModule, DatePipe, FormsModule, ModaleComponent],
  template: `
<main class="ui-page">
  <header class="ui-heading">
    <div><h1>Mots de passe oubliés</h1>
      <p>Vérifiez l’identité de la personne (pièce d’identité, en face à face), puis remettez-lui un mot de passe provisoire.
        Il ne sert qu’à se connecter une fois : elle en choisit aussitôt un nouveau, qui ouvre aussi les dossiers médicaux.</p></div>
  </header>

  <section class="ui-panel" aria-labelledby="titre-demandes">
    <h2 id="titre-demandes">Demandes en attente</h2>
    @if (demandes() === undefined) { <p role="status">Chargement…</p> }
    @else if (!demandes()!.length) { <p class="vide"><mat-icon aria-hidden="true">check_circle</mat-icon> Aucune demande en attente.</p> }
    @else {
      <div class="data-table-scroll"><table>
        <thead><tr><th>Personne</th><th>Identifiant</th><th>Demandé le</th><th>E-mail</th><th></th></tr></thead>
        <tbody>
          @for (d of demandes(); track d.id) {
            <tr>
              <td><b>{{ d.nom }}</b> <span class="role">{{ role(d.role) }}</span>@if (d.telephone) { <br><small>{{ d.telephone }}</small> }</td>
              <td>{{ d.identifiant }}</td>
              <td>{{ d.demandeLe | date:'dd/MM/yyyy HH:mm' }}</td>
              <td>{{ d.courrielEnvoye ? 'Lien envoyé' : '—' }}</td>
              <td><button type="button" class="ui-button primary" (click)="choisir({id: d.utilisateurId, nom: d.nom, role: d.role, identifiant: d.identifiant})">
                <mat-icon aria-hidden="true">lock_reset</mat-icon> Remettre un mot de passe</button></td>
            </tr>
          }
        </tbody>
      </table></div>
    }
  </section>

  <section class="ui-panel" aria-labelledby="titre-autre">
    <h2 id="titre-autre">Autre membre du personnel</h2>
    <p class="muted">La personne n’a pas fait de demande en ligne (pas d’accès à un poste, par exemple).
      Pour un patient, utilisez la clé dans la liste des patients.</p>
    <div class="ligne">
      <select [(ngModel)]="compteChoisi" aria-label="Compte du personnel">
        <option [ngValue]="null">Choisir un compte…</option>
        @for (c of comptes(); track c.id) { <option [ngValue]="c">{{ c.prenom }} {{ c.nom }} · {{ role(c.roleType?.nom ?? null) }}</option> }
      </select>
      <button type="button" class="ui-button" [disabled]="!compteChoisi" (click)="choisirCompte()">
        <mat-icon aria-hidden="true">lock_reset</mat-icon> Remettre un mot de passe</button>
    </div>
  </section>
</main>

<app-modale [ouverte]="!!cible" [titre]="resultat ? 'Mot de passe provisoire' : 'Remettre un mot de passe provisoire'"
            [sousTitre]="cible ? cible.nom + ' · ' + cible.identifiant : ''" icone="lock_reset" [occupee]="envoi" (fermee)="fermer()">
  @if (!resultat) {
    <label class="verif"><input type="checkbox" [(ngModel)]="identiteVerifiee">
      J’ai vérifié l’identité de cette personne (pièce d’identité, en face à face).</label>
    <p class="muted">Son mot de passe actuel cesse de fonctionner et ses sessions ouvertes sont fermées. L’action est inscrite au journal à votre nom.</p>
    @if (erreur) { <p class="erreur" role="alert">{{ erreur }}</p> }
  } @else {
    <p>Remettez ce mot de passe à <b>{{ cible?.nom }}</b>, de la main à la main. Il ne sera plus affiché ensuite.</p>
    <div class="secret"><span>Identifiant</span><b>{{ resultat.identifiant }}</b><span>Mot de passe provisoire</span><b class="mdp">{{ resultat.motDePasse }}</b></div>
    <p class="muted">À la connexion, la personne devra en choisir un nouveau (12 caractères au moins), que personne d’autre ne connaît.</p>
  }
  <ng-container actions>
    @if (!resultat) {
      <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi">Annuler</button>
      <button type="button" class="ui-button primary" (click)="remettre()" [disabled]="!identiteVerifiee || envoi">
        <mat-icon aria-hidden="true">key</mat-icon> Générer le mot de passe</button>
    } @else {
      <button type="button" class="ui-button" (click)="copier()"><mat-icon aria-hidden="true">content_copy</mat-icon> {{ copie ? 'Copié' : 'Copier' }}</button>
      <button type="button" class="ui-button primary" (click)="fermer()">C’est remis</button>
    }
  </ng-container>
</app-modale>`,
  styles: [`
    .ui-panel { display: grid; gap: .7rem; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: .6rem .5rem; border-bottom: 1px solid var(--line, #e3ebe8); vertical-align: middle; }
    th { font-size: .82rem; color: var(--muted, #5d6f6b); text-transform: uppercase; letter-spacing: .03em; }
    h2 { margin: 0; font-size: 1.1rem; }
    .vide { display: flex; gap: .4rem; align-items: center; color: #14532d; margin: 0; }
    .role { padding: 0 .45rem; border-radius: 999px; background: var(--accent-soft, #e2f4ef); font-size: .78rem; font-weight: 600; }
    .ligne { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; }
    select { min-height: 42px; min-width: min(18rem, 100%); max-width: 100%; padding: .4rem .6rem; border: 1px solid var(--control-line, #b9c8c4); border-radius: 8px; font: inherit; }
    .verif { display: flex; gap: .55rem; align-items: flex-start; font-weight: 600; }
    .verif input { margin-top: .25rem; width: 1.1rem; height: 1.1rem; }
    .secret { display: grid; grid-template-columns: auto 1fr; gap: .4rem 1rem; padding: .9rem 1rem; border-radius: 12px; background: #f3f7f6; border: 1px dashed #0f766e; }
    .secret span { color: var(--muted, #5d6f6b); }
    .mdp { font: 700 1.25rem/1.2 ui-monospace, Consolas, monospace; letter-spacing: .06em; }
    .erreur { color: #9b1c2e; margin: 0; }
    .muted { color: var(--muted, #5d6f6b); margin: 0; }
  `],
})
export class MotsDePasseComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly demandes = signal<Demande[] | undefined>(undefined);
  readonly comptes = signal<Compte[]>([]);
  compteChoisi: Compte | null = null;
  cible: Cible | null = null;
  identiteVerifiee = false;
  resultat: {identifiant: string; motDePasse: string} | null = null;
  envoi = false;
  erreur = '';
  copie = false;

  ngOnInit(): void {
    this.charger();
    this.http.get<Compte[]>('/api/admin/utilisateurs/AfficherTous', {headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({
      next: c => this.comptes.set([...c].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`))),
    });
  }

  private charger(): void {
    this.http.get<Demande[]>('/api/admin/mots-de-passe/demandes', {headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({next: d => this.demandes.set(d), error: () => this.demandes.set([])});
  }

  role(code: string | null): string { return code ? (ROLES_JOURNAL[code] ?? code) : ''; }

  choisir(cible: Cible): void {
    this.cible = cible;
    this.identiteVerifiee = false;
    this.resultat = null;
    this.erreur = '';
    this.copie = false;
  }

  choisirCompte(): void {
    const c = this.compteChoisi;
    if (c) this.choisir({id: c.id, nom: `${c.prenom} ${c.nom}`, role: c.roleType?.nom ?? null, identifiant: c.email || c.username || ''});
  }

  remettre(): void {
    if (!this.cible || !this.identiteVerifiee || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.http.post<{identifiant: string; motDePasse: string}>(`/api/admin/utilisateurs/${this.cible.id}/mot-de-passe-provisoire`,
      {identiteVerifiee: true}, {headers: {Authorization: `Bearer ${jetonWeb()}`}}).subscribe({
      next: r => { this.resultat = r; this.envoi = false; this.charger(); },
      error: e => { this.envoi = false; this.erreur = (typeof e.error === 'object' && e.error?.detail) ? String(e.error.detail) : 'Remise impossible. Réessayez.'; },
    });
  }

  copier(): void {
    if (!this.resultat) return;
    void navigator.clipboard?.writeText(this.resultat.motDePasse).then(() => this.copie = true);
  }

  fermer(): void {
    if (this.envoi) return;
    this.cible = null;
    this.resultat = null;
    this.compteChoisi = null;
  }
}
