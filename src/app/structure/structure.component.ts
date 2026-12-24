import { messageErreur } from '../shared/message-erreur';
import { jetonWeb } from '../service/session-web';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ModaleComponent } from '../shared/modale.component';
import { PapierService } from '../shared/papier.service';
import { GuideComponent } from '../shared/guide.component';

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
  nif?: string;
  rccm?: string;
  compteBancaire?: string;
  responsable?: string;
  devise: string;
  fuseauHoraire: string;
  piedDePage: string;
}

/** Identité officielle de la structure : elle figure en tête des ordonnances, reçus et comptes rendus. */
@Component({
  standalone: true,
  imports: [GuideComponent, FormsModule, MatIconModule, RouterLink, ModaleComponent],
  template: `
    <main class="ui-page">
      <header class="ui-heading">
        <div><h1>Paramètres de la structure</h1>
          <p>Ces informations s’impriment en tête des ordonnances, reçus et comptes rendus.</p></div>
        @if (structure) {
          <button type="button" class="ui-button primary" (click)="ouvrir()"><mat-icon aria-hidden="true">edit</mat-icon> Modifier les coordonnées</button>
        }
        <app-guide cle="structure" />
      </header>

      @if (message) { <p class="ui-info" role="status">{{ message }}</p> }
      @if (erreur && !edition) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
      @if (chargement) { <p role="status">Chargement des paramètres…</p> }

      @if (manquants().length) {
        <p class="ui-alerte incomplet" role="note"><strong>À compléter pour des documents en règle :</strong> {{ manquants().join(', ') }}.
          <button type="button" class="ui-button" (click)="ouvrir()">Compléter</button></p>
      }
      @if (structure; as s) {
        <div class="grille">
          <section class="ui-panel identite" aria-label="Identité officielle">
            <div class="carte">
              <div class="logo">
                @if (logoUrl) { <img [src]="logoUrl" alt="Logo de la structure"> }
                @else { <mat-icon aria-hidden="true">local_hospital</mat-icon> }
              </div>
              <div><h2>{{ s.nom }}</h2>
                @if (s.typeStructure) { <span class="ui-tag">{{ s.typeStructure }}</span> }</div>
            </div>
            <dl>
              <div><dt>Adresse</dt><dd>{{ s.adresse || 'Non renseignée' }}</dd></div>
              <div><dt>Téléphone</dt><dd>{{ s.telephone || 'Non renseigné' }}</dd></div>
              <div><dt>E-mail</dt><dd>{{ s.email || 'Non renseigné' }}</dd></div>
              <div><dt>Nº d’agrément</dt><dd>{{ s.agrement || 'Non renseigné' }}</dd></div>
              <div><dt>NIF</dt><dd>{{ s.nif || 'Non renseigné' }}</dd></div>
              <div><dt>RCCM</dt><dd>{{ s.rccm || 'Non renseigné' }}</dd></div>
              <div><dt>Compte bancaire</dt><dd>{{ s.compteBancaire || 'Non renseigné' }}</dd></div>
              <div><dt>Signataire des documents</dt><dd>{{ s.responsable || 'Non renseigné' }}</dd></div>
              <div><dt>Devise</dt><dd>{{ s.devise }}</dd></div>
              <div><dt>Fuseau horaire</dt><dd>{{ s.fuseauHoraire }}</dd></div>
              <div class="large"><dt>Pied de page des documents</dt><dd>{{ s.piedDePage || 'Aucun' }}</dd></div>
            </dl>
          </section>

          <section class="ui-panel images" aria-label="Logo et cachet">
            <h2>Logo et cachet</h2>
            <p class="aide">Images PNG de 2 Mo maximum. Le cachet est apposé sous la signature des ordonnances.</p>
            @for (type of types; track type.cle) {
              <div class="image">
                <div class="apercu">
                  @if (type.cle === 'logo' ? logoUrl : cachetUrl; as url) { <img [src]="url" [alt]="type.libelle"> }
                  @else { <mat-icon aria-hidden="true">{{ type.icone }}</mat-icon> }
                </div>
                <div class="texte"><strong>{{ type.libelle }}</strong>
                  <small>{{ (type.cle === 'logo' ? s.logo : s.cachet) ? 'Enregistré' : 'Pas encore ajouté' }}</small></div>
                <label class="ui-button televerser">
                  <mat-icon aria-hidden="true">upload</mat-icon> {{ (type.cle === 'logo' ? s.logo : s.cachet) ? 'Remplacer' : 'Ajouter' }}
                  <input type="file" accept="image/png" (change)="importer(type.cle, $event)" [disabled]="envoi">
                </label>
              </div>
            }
          </section>

          <aside class="ui-panel modules" aria-label="Gestion des modules">
            <mat-icon aria-hidden="true">workspace_premium</mat-icon>
            <div><strong>Modules et abonnements</strong>
              <p>Activez ou résiliez les modules de votre structure, et réglez leurs factures, depuis
                <a class="lien-texte" routerLink="/abonnement">Mon abonnement</a>. L’espace Plateforme est réservé à l’équipe Keneyaso.</p></div>
          </aside>
        </div>
      }
    </main>

    <app-modale [ouverte]="!!edition" titre="Coordonnées officielles" sousTitre="Visibles sur tous les documents imprimés"
      icone="apartment" largeur="44rem" [occupee]="envoi" (fermee)="fermer()">
      @if (edition; as s) {
        <form id="form-structure" class="ui-grille" #form="ngForm" (ngSubmit)="enregistrer()">
          <label class="ui-field large">Nom officiel<input name="nom" [(ngModel)]="s.nom" required maxlength="180"></label>
          <label class="ui-field">Type de structure
            <select name="typeStructure" [(ngModel)]="s.typeStructure">
              @for (t of typesStructure; track t) { <option [value]="t">{{ t }}</option> }
            </select>
          </label>
          <label class="ui-field">Numéro d’agrément<input name="agrement" [(ngModel)]="s.agrement" maxlength="255"></label>
          <label class="ui-field">NIF <small>numéro d’identification fiscale</small><input name="nif" [(ngModel)]="s.nif" maxlength="60"></label>
          <label class="ui-field">RCCM <small>registre du commerce</small><input name="rccm" [(ngModel)]="s.rccm" maxlength="80"></label>
          <label class="ui-field large">Compte bancaire <small>banque et numéro, imprimés sur les bordereaux des assurances</small>
            <input name="compteBancaire" [(ngModel)]="s.compteBancaire" maxlength="255" placeholder="Ex. nom de la banque, puis le numéro de compte"></label>
          <label class="ui-field large">Signataire des documents <small>nom et fonction</small>
            <input name="responsable" [(ngModel)]="s.responsable" maxlength="160" placeholder="Ex. Dr Awa Traoré, directrice"></label>
          <label class="ui-field large">Adresse<input name="adresse" [(ngModel)]="s.adresse" maxlength="255"></label>
          <label class="ui-field">Téléphone<input name="telephone" [(ngModel)]="s.telephone" maxlength="255"></label>
          <label class="ui-field">E-mail<input name="email" type="email" email [(ngModel)]="s.email" maxlength="255"></label>
          <label class="ui-field">Devise ISO<input name="devise" [(ngModel)]="s.devise" required pattern="[A-Z]{3}"></label>
          <label class="ui-field">Fuseau horaire<input name="fuseau" [(ngModel)]="s.fuseauHoraire" required maxlength="100"></label>
          <label class="ui-field large">Pied de page des documents<textarea name="pied" [(ngModel)]="s.piedDePage" maxlength="1000"></textarea></label>
        </form>
      }
      @if (erreur && edition) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
      <ng-container actions>
        <button type="button" class="ui-button" (click)="fermer()" [disabled]="envoi">Annuler</button>
        <button type="submit" form="form-structure" class="ui-button primary" [disabled]="envoi">{{ envoi ? 'Enregistrement…' : 'Enregistrer' }}</button>
      </ng-container>
    </app-modale>
  `,
  styles: [`
    .incomplet { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .6rem; margin-bottom: 1rem; border-color: #f1d39a; background: #fff7e8; color: #6b4a00; }
    .grille { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 1rem; align-items: start; }
    .identite { display: grid; gap: 1.1rem; }
    .carte { display: flex; align-items: center; gap: 1rem; }
    .logo { display: grid; place-items: center; flex: none; width: 4.5rem; height: 4.5rem; border-radius: 16px; background: var(--accent-soft); color: var(--accent); overflow: hidden; }
    .logo img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .carte h2 { margin: 0 0 .3rem; font-size: 1.35rem; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .8rem 1.2rem; margin: 0; }
    dl .large { grid-column: 1 / -1; }
    dt { color: var(--muted); font-size: .78rem; font-weight: 600; text-transform: uppercase; letter-spacing: .03em; }
    dd { margin: .15rem 0 0; font-weight: 500; }
    .images { display: grid; gap: .8rem; }
    .images h2 { margin: 0; font-size: 1.05rem; }
    .aide { margin: 0; color: var(--muted); font-size: .88rem; }
    .image { display: flex; align-items: center; gap: .8rem; padding: .7rem; border: 1px solid var(--line); border-radius: 14px; }
    .apercu { display: grid; place-items: center; flex: none; width: 3.6rem; height: 3.6rem; border-radius: 12px; background: var(--surface-muted); color: var(--muted); overflow: hidden; }
    .apercu img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .texte { flex: 1; display: grid; }
    .texte small { color: var(--muted); }
    .televerser { position: relative; cursor: pointer; }
    .televerser input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .televerser:focus-within { outline: 3px solid #0b746d; outline-offset: 3px; }
    .modules { grid-column: 1 / -1; display: flex; gap: .8rem; align-items: flex-start; }
    .modules mat-icon { color: var(--accent); }
    .modules p { margin: .2rem 0 0; color: var(--muted); }
    @media (max-width: 900px) { .grille { grid-template-columns: 1fr; } }
  `],
})
export class StructureComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly papier = inject(PapierService);
  readonly types = [
    {cle: 'logo' as const, libelle: 'Logo', icone: 'image'},
    {cle: 'cachet' as const, libelle: 'Cachet', icone: 'approval'},
  ];
  readonly typesStructure = ['Clinique', 'Hôpital', 'Centre de santé', 'Laboratoire', 'Cabinet'];
  structure?: Structure;
  logoUrl?: string;
  cachetUrl?: string;
  edition: Structure | null = null;
  chargement = true;
  envoi = false;
  erreur = '';
  message = '';

  ngOnInit(): void {
    this.http.get<Structure>('/api/structure', {headers: this.entetes()}).pipe(finalize(() => this.chargement = false)).subscribe({
      next: structure => { this.structure = structure; this.chargerImages(structure); },
      error: error => this.erreur = error.status === 409
        ? 'Ce compte doit être rattaché à une structure avant de configurer ses coordonnées.'
        : error.status === 401 ? 'Votre session a expiré. Reconnectez-vous.' : 'Impossible de charger les paramètres.',
    });
  }
  /** Ce qui manque encore sur les reçus, factures et bordereaux imprimés. */
  manquants(): string[] {
    const s = this.structure;
    if (!s) return [];
    return ([['adresse', s.adresse], ['téléphone', s.telephone], ['e-mail', s.email], ['numéro d’agrément', s.agrement], ['NIF', s.nif], ['RCCM', s.rccm],
      ['compte bancaire', s.compteBancaire], ['signataire', s.responsable], ['logo', s.logo], ['cachet', s.cachet]] as const).filter(([, v]) => !v?.trim()).map(([nom]) => nom);
  }
  /** Pas d’intercepteur HTTP dans l’application : chaque appel porte lui-même le jeton de connexion. */
  private entetes(): Record<string, string> {
    const jeton = jetonWeb();
    return jeton ? {Authorization: `Bearer ${jeton}`} : {};
  }
  ouvrir(): void {
    if (!this.structure) return;
    this.erreur = '';
    this.message = '';
    this.edition = {...this.structure};
  }
  fermer(): void {
    if (this.envoi) return;
    this.edition = null;
    this.erreur = '';
  }
  enregistrer(): void {
    if (!this.edition || this.envoi) return;
    this.envoi = true;
    this.erreur = '';
    this.message = '';
    this.http.put<Structure>('/api/structure', this.edition, {headers: this.entetes()}).pipe(finalize(() => this.envoi = false)).subscribe({
      next: structure => {
        this.structure = structure;
        this.papier.oublier();
        this.edition = null;
        this.message = 'Coordonnées enregistrées.';
      },
      error: error => this.erreur = messageErreur(error, error.status === 409
        ? 'Les paramètres ont été modifiés. Fermez le formulaire et rechargez la page.'
        : 'Enregistrement impossible. Vérifiez les champs et votre connexion.'),
    });
  }
  importer(type: 'logo' | 'cachet', event: Event): void {
    const champ = event.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier) return;
    this.message = '';
    if (fichier.type !== 'image/png' || fichier.size > 2_000_000) {
      this.erreur = 'Choisissez une image PNG de 2 Mo maximum.';
      return;
    }
    const donnees = new FormData();
    donnees.append('fichier', fichier);
    this.envoi = true;
    this.erreur = '';
    this.http.post<Structure>(`/api/structure/${type}`, donnees, {headers: this.entetes()}).pipe(finalize(() => this.envoi = false)).subscribe({
      next: structure => {
        this.structure = structure;
        this.papier.oublier();
        this.chargerImages(structure);
        this.message = `${type === 'logo' ? 'Logo' : 'Cachet'} enregistré.`;
      },
      error: () => this.erreur = 'Impossible de charger cette image.',
    });
  }
  private chargerImages(structure: Structure): void {
    for (const type of ['logo', 'cachet'] as const) {
      if (!structure[type]) continue;
      this.http.get(`/api/structure/${type}`, {headers: this.entetes(), responseType: 'blob'}).subscribe({next: fichier => {
        const url = URL.createObjectURL(fichier);
        if (type === 'logo') { if (this.logoUrl) URL.revokeObjectURL(this.logoUrl); this.logoUrl = url; }
        else { if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl); this.cachetUrl = url; }
      }});
    }
  }
  ngOnDestroy(): void {
    if (this.logoUrl) URL.revokeObjectURL(this.logoUrl);
    if (this.cachetUrl) URL.revokeObjectURL(this.cachetUrl);
  }
}
