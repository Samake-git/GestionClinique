import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';

interface Structure { id: number; version: number; nom: string; active: boolean; abonnementJusquau: string | null; modules: string[]; }
interface Tarif { module: string; montantMensuel: number | null; }
@Component({
  standalone: true, imports: [CommonModule, FormsModule],
  template: `
  <main class="page-shell">
    <h1>Structures et abonnements</h1>
    <p role="status" *ngIf="message">{{ message }}</p>
    <button class="ui-button primary" (click)="creation = !creation">Nouvelle structure</button>
    <form class="ui-panel" *ngIf="creation" #form="ngForm" (ngSubmit)="creer()">
      <label class="ui-field">Nom officiel<input name="nom" [(ngModel)]="nom" required maxlength="180"></label>
      <label class="ui-field">Email de l’administrateur<input name="email" type="email" email [(ngModel)]="email" required></label>
      <label class="ui-field">Mot de passe initial<input name="password" type="password" autocomplete="new-password" [(ngModel)]="password" required minlength="12" maxlength="72"></label>
      <p>Activez ensuite les modules souscrits dans la ligne de la structure.</p>
      <button class="ui-button primary" [disabled]="form.invalid || busy">Créer la structure</button>
    </form>
    <section class="ui-panel" aria-labelledby="titre-tarifs">
      <h2 id="titre-tarifs">Tarifs mensuels par module</h2>
      <p>Définissez les montants en FCFA. Un tarif absent reste « à définir » et n’entre pas dans un total indicatif.</p>
      <div *ngFor="let module of modules" class="table-actions">
        <label class="ui-field">{{ module.nom }}
          <input type="number" min="0" max="1000000000" step="1" [(ngModel)]="tarifs[module.code]" [name]="'tarif-' + module.code" placeholder="À définir">
        </label>
        <button type="button" class="ui-button" [disabled]="busy || !tarifValide(module.code)" (click)="enregistrerTarif(module.code)">Enregistrer le tarif</button>
      </div>
    </section>
    <div class="data-table-scroll ui-panel">
    <table><thead><tr><th>Structure</th><th>Active</th><th>Fin d’abonnement</th><th>Modules</th><th>Total mensuel indicatif</th><th>Action</th></tr></thead>
      <tbody><tr *ngFor="let s of structures">
        <th scope="row">{{ s.nom }}</th>
        <td><input type="checkbox" [(ngModel)]="s.active" [attr.aria-label]="'Activer ' + s.nom"></td>
        <td><input type="date" [(ngModel)]="s.abonnementJusquau" [attr.aria-label]="'Fin d’abonnement de ' + s.nom"></td>
        <td><label *ngFor="let module of modules" style="display:block">
          <input type="checkbox" [checked]="s.modules.includes(module.code)" (change)="choisir(s, module.code, $event)"> {{ module.nom }}
        </label></td>
        <td>{{ totalMensuel(s) }}</td>
        <td><button class="ui-button" [disabled]="busy" (click)="enregistrer(s)">Enregistrer</button></td>
      </tr></tbody>
    </table></div>
  </main>`
})
export class PlateformeComponent implements OnInit {
  private http = inject(HttpClient);
  structures: Structure[] = [];
  modules = [{code: 'ACCUEIL', nom: 'Accueil et caisse'}, {code: 'CONSULTATIONS', nom: 'Consultations'},
    {code: 'LABORATOIRE', nom: 'Laboratoire'}, {code: 'PHARMACIE', nom: 'Pharmacie'}, {code: 'RENDEZ_VOUS', nom: 'Rendez-vous'},
    {code: 'HOSPITALISATION', nom: 'Hospitalisation'}, {code: 'ASSURANCES', nom: 'Assurances et tiers payant'}, {code: 'SOINS', nom: 'Soins infirmiers'},
    {code: 'MATERNITE', nom: 'Maternité'}, {code: 'REEDUCATION', nom: 'Rééducation et kinésithérapie'}];
  tarifs: Record<string, number | null> = {};
  message = ''; busy = false; creation = false; nom = ''; email = ''; password = '';
  ngOnInit(): void { this.charger(); this.chargerTarifs(); }
  chargerTarifs(): void {
    this.http.get<Tarif[]>('/api/plateforme/structures/tarifs').subscribe({
      next: tarifs => tarifs.forEach(tarif => this.tarifs[tarif.module] = tarif.montantMensuel),
      error: () => this.message = 'Impossible de charger les tarifs.',
    });
  }
  tarifValide(module: string): boolean {
    const montant = this.tarifs[module];
    return montant !== null && Number.isSafeInteger(montant) && montant >= 0 && montant <= 1_000_000_000;
  }
  enregistrerTarif(module: string): void {
    if (!this.tarifValide(module)) return;
    this.busy = true;
    this.http.put<Tarif>(`/api/plateforme/structures/tarifs/${module}`, {montantMensuel: this.tarifs[module]})
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: tarif => { this.tarifs[module] = tarif.montantMensuel; this.message = 'Tarif enregistré.'; },
        error: () => this.message = 'Impossible d’enregistrer ce tarif.',
      });
  }
  totalMensuel(s: Structure): string {
    if (!s.modules.length) return 'Aucun module';
    if (s.modules.some(module => !Number.isSafeInteger(this.tarifs[module]))) return 'À définir';
    return `${s.modules.reduce((total, module) => total + (this.tarifs[module] ?? 0), 0).toLocaleString('fr-FR')} FCFA / mois`;
  }
  charger(): void {
    this.http.get<Structure[]>('/api/plateforme/structures').subscribe({next: rows => this.structures = rows,
      error: () => this.message = 'Impossible de charger les structures.'});
  }
  choisir(s: Structure, module: string, event: Event): void {
    s.modules = (event.target as HTMLInputElement).checked ? [...s.modules, module] : s.modules.filter(item => item !== module);
  }
  enregistrer(s: Structure): void {
    this.busy = true;
    this.http.put<Structure>('/api/plateforme/structures/' + s.id + '/abonnement',
      {version: s.version, active: s.active, jusquau: s.abonnementJusquau || null, modules: s.modules})
      .pipe(finalize(() => this.busy = false)).subscribe({next: updated => {
        Object.assign(s, updated); this.message = 'Abonnement enregistré.';
      }, error: () => this.message = 'Enregistrement impossible. Actualisez la page pour vérifier les changements.'});
  }
  creer(): void {
    this.busy = true;
    this.http.post<Structure>('/api/plateforme/structures', {nom: this.nom, email: this.email, password: this.password, modules: []})
      .pipe(finalize(() => this.busy = false)).subscribe({next: () => {
        this.password = ''; this.nom = ''; this.email = ''; this.creation = false; this.charger(); this.message = 'Structure créée.';
      }, error: () => this.message = 'Création impossible. Vérifiez les champs et la disponibilité de l’email.'});
  }
}
