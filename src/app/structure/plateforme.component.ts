import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiAbonnement } from '../abonnement/api-abonnement.service';
import { finalize } from 'rxjs';
import { TablePagesComponent } from '../shared/table-pages.component';

interface Structure {
  id: number;
  version: number;
  nom: string;
  active: boolean;
  abonnementJusquau: string | null;
  modules: string[];
}
interface Tarif { module: string; montantMensuel: number | null; }

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, TablePagesComponent],
  templateUrl: './plateforme.component.html',
  styleUrl: './plateforme.component.css',
})
export class PlateformeComponent implements OnInit {
  private readonly http = inject(ApiAbonnement); // ajoute le jeton de session
  readonly modules = [
    {code: 'ACCUEIL', nom: 'Accueil et caisse', description: 'Entrée des patients, triage et règlements'},
    {code: 'CONSULTATIONS', nom: 'Consultations', description: 'Consultations et prescriptions'},
    {code: 'LABORATOIRE', nom: 'Laboratoire', description: 'Demandes, résultats et références'},
    {code: 'PHARMACIE', nom: 'Pharmacie', description: 'Lots et délivrances'},
    {code: 'RENDEZ_VOUS', nom: 'Rendez-vous', description: 'Planning et disponibilités'},
    {code: 'HOSPITALISATION', nom: 'Hospitalisation', description: 'Lits, admissions et séjours'},
    {code: 'ASSURANCES', nom: 'Assurances et tiers payant', description: 'Organismes, prises en charge et bordereaux'},
    {code: 'SOINS', nom: 'Soins infirmiers', description: 'Plan de soins, administrations, constantes et transmissions'},
    {code: 'MATERNITE', nom: 'Maternité', description: 'Suivi prénatal, accouchements, nouveau-nés et suites de couches'},
    {code: 'REEDUCATION', nom: 'Rééducation et kinésithérapie', description: 'Programmes de rééducation, planning des séances, bilans et forfaits'},
  ];
  structures: Structure[] = [];
  tarifs: Record<string, number | null> = {};
  tarifsBrouillon: Record<string, number | null> = {};
  selection?: Structure;
  brouillon?: Structure;
  recherche = '';
  message = '';
  erreur = '';
  chargement = true;
  busy = false;
  creation = false;
  nom = '';
  email = '';
  password = '';

  get visibles(): Structure[] {
    const terme = this.recherche.trim().toLocaleLowerCase('fr');
    return this.structures.filter(s => `${s.nom} ${s.id}`.toLocaleLowerCase('fr').includes(terme));
  }
  get actives(): number { return this.structures.filter(s => this.statut(s) === 'Active').length; }
  get modulesActifs(): number { return this.structures.reduce((total, s) => total + (this.statut(s) === 'Active' ? s.modules.length : 0), 0); }

  ngOnInit(): void { this.charger(); this.chargerTarifs(); }
  charger(): void {
    this.chargement = true;
    this.http.get<Structure[]>('/api/plateforme/structures').pipe(finalize(() => this.chargement = false)).subscribe({
      next: rows => this.structures = rows,
      error: () => this.erreur = 'Impossible de charger les structures. Réessayez.',
    });
  }
  chargerTarifs(): void {
    this.http.get<Tarif[]>('/api/plateforme/structures/tarifs').subscribe({
      next: rows => rows.forEach(tarif => {
        this.tarifs[tarif.module] = tarif.montantMensuel;
        this.tarifsBrouillon[tarif.module] = tarif.montantMensuel;
      }),
      error: () => this.erreur = 'Impossible de charger les tarifs des modules.',
    });
  }
  statut(s: Structure): 'Active' | 'Suspendue' | 'Expirée' | 'Sans module' {
    if (!s.active) return 'Suspendue';
    if (s.abonnementJusquau && s.abonnementJusquau < new Date().toISOString().slice(0, 10)) return 'Expirée';
    return s.modules.length ? 'Active' : 'Sans module';
  }
  totalMensuel(s: Structure): string {
    if (!s.modules.length) return 'Aucun module';
    if (s.modules.some(module => !Number.isSafeInteger(this.tarifs[module]))) return 'Tarif à définir';
    const montant = s.modules.reduce((total, module) => total + (this.tarifs[module] ?? 0), 0);
    return `${montant.toLocaleString('fr-FR')} FCFA / mois`;
  }
  ouvrir(s: Structure): void {
    this.selection = s;
    this.brouillon = {...s, modules: [...s.modules]};
    this.creation = false;
    this.message = '';
    this.erreur = '';
  }
  fermer(): void { if (!this.busy) { this.selection = undefined; this.brouillon = undefined; } }
  choisir(module: string, event: Event): void {
    if (!this.brouillon) return;
    this.brouillon.modules = (event.target as HTMLInputElement).checked
      ? [...this.brouillon.modules, module]
      : this.brouillon.modules.filter(item => item !== module);
  }
  enregistrer(): void {
    if (!this.selection || !this.brouillon || this.busy) return;
    this.busy = true;
    this.erreur = '';
    const id = this.selection.id;
    const demande = {version: this.brouillon.version, active: this.brouillon.active,
      jusquau: this.brouillon.abonnementJusquau || null, modules: this.brouillon.modules};
    this.http.put<Structure>(`/api/plateforme/structures/${id}/abonnement`, demande)
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: updated => {
          this.structures = this.structures.map(s => s.id === id ? updated : s);
          this.selection = undefined;
          this.brouillon = undefined;
          this.message = `Abonnement de ${updated.nom} enregistré.`;
        },
        error: error => this.erreur = error.status === 409
          ? 'Cet abonnement a changé. Rechargez la liste avant de réessayer.'
          : 'Enregistrement impossible. Vérifiez la connexion et réessayez.',
      });
  }
  tarifValide(module: string): boolean {
    const montant = this.tarifsBrouillon[module];
    return montant !== null && Number.isSafeInteger(montant) && montant >= 0 && montant <= 1_000_000_000;
  }
  enregistrerTarif(module: string): void {
    if (!this.tarifValide(module) || this.busy) return;
    this.busy = true;
    this.erreur = '';
    this.http.put<Tarif>(`/api/plateforme/structures/tarifs/${module}`,
      {montantMensuel: this.tarifsBrouillon[module]}).pipe(finalize(() => this.busy = false)).subscribe({
        next: tarif => { this.tarifs[tarif.module] = tarif.montantMensuel; this.message = 'Tarif enregistré.'; },
        error: () => this.erreur = 'Impossible d’enregistrer ce tarif.',
      });
  }
  creer(): void {
    if (this.busy) return;
    this.busy = true;
    this.erreur = '';
    this.http.post<Structure>('/api/plateforme/structures',
      {nom: this.nom, email: this.email, password: this.password, modules: []})
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: created => {
          this.structures = [...this.structures, created];
          this.password = ''; this.nom = ''; this.email = ''; this.creation = false;
          this.message = `${created.nom} créée. Activez les modules souscrits avec « Gérer ».`;
        },
        error: error => this.erreur = error.status === 409
          ? 'Cet email est déjà utilisé. Choisissez un autre administrateur.'
          : 'Création impossible. Vérifiez les champs et la connexion.',
      });
  }
}
