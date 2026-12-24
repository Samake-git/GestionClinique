import { messageErreur } from '../shared/message-erreur';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { debounceTime, distinctUntilChanged, finalize, Subject } from 'rxjs';
import { ApiAbonnement } from '../abonnement/api-abonnement.service';

interface Structure {
  id: number;
  version: number;
  nom: string;
  typeStructure?: string | null;
  telephone?: string | null;
  email?: string | null;
  adresse?: string | null;
  active: boolean;
  abonnementJusquau: string | null;
  modules: string[];
}
interface Tarif { module: string; montantMensuel: number | null; }
interface Page<T> { contenu: T[]; total: number; page: number; taille: number; }
interface ModuleEnService { module: string; libelle: string; structures: number; montantMensuel: number | null; }
interface Indicateurs {
  total: number; actives: number; expirentBientot: number; expirees: number; suspendues: number; sansModule: number;
  revenuMensuel: number; tarifsManquants: boolean; modules: ModuleEnService[];
}
type Etat = 'TOUS' | 'ACTIVE' | 'EXPIRE_BIENTOT' | 'EXPIREE' | 'SUSPENDUE' | 'SANS_MODULE';
type Statut = 'Active' | 'Expire bientôt' | 'Expirée' | 'Suspendue' | 'Sans module';

/**
 * Tableau de bord de l'administration Keneyaso. Tout est paginé et compté par le serveur :
 * l'écran reste rapide avec 20 000 établissements et plus.
 */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [CalendrierComponent, CommonModule, FormsModule, MatIconModule],
  templateUrl: './plateforme.component.html',
  styleUrl: './plateforme.component.css',
})
export class PlateformeComponent implements OnInit {
  private readonly http = inject(ApiAbonnement); // ajoute le jeton de session
  private readonly destroy = inject(DestroyRef);
  private readonly saisie = new Subject<string>();

  readonly modules = [
    {code: 'ACCUEIL', nom: 'Accueil et caisse', court: 'Accueil', description: 'Entrée des patients, triage et règlements'},
    {code: 'CONSULTATIONS', nom: 'Consultations', court: 'Consult.', description: 'Consultations et prescriptions'},
    {code: 'LABORATOIRE', nom: 'Laboratoire', court: 'Labo', description: 'Demandes, résultats et références'},
    {code: 'PHARMACIE', nom: 'Pharmacie', court: 'Pharma', description: 'Lots et délivrances'},
    {code: 'RENDEZ_VOUS', nom: 'Rendez-vous', court: 'RDV', description: 'Planning et disponibilités'},
    {code: 'HOSPITALISATION', nom: 'Hospitalisation', court: 'Hospit.', description: 'Lits, admissions et séjours'},
    {code: 'ASSURANCES', nom: 'Assurances et tiers payant', court: 'Assur.', description: 'Organismes, prises en charge et bordereaux'},
    {code: 'SOINS', nom: 'Soins infirmiers', court: 'Soins', description: 'Plan de soins, administrations, constantes et transmissions'},
    {code: 'MATERNITE', nom: 'Maternité', court: 'Mater.', description: 'Suivi prénatal, accouchements, nouveau-nés et suites de couches'},
    {code: 'REEDUCATION', nom: 'Rééducation et kinésithérapie', court: 'Kiné', description: 'Programmes, séances, bilans et forfaits'},
  ];
  readonly etats: {code: Etat; libelle: string}[] = [
    {code: 'TOUS', libelle: 'Tous'}, {code: 'ACTIVE', libelle: 'Actifs'}, {code: 'EXPIRE_BIENTOT', libelle: 'Expirent sous 30 j'},
    {code: 'EXPIREE', libelle: 'Expirés'}, {code: 'SUSPENDUE', libelle: 'Suspendus'}, {code: 'SANS_MODULE', libelle: 'Sans module'},
  ];
  readonly aujourdhui = new Date();

  indicateurs?: Indicateurs;
  echeances: Structure[] = [];
  page: Page<Structure> = {contenu: [], total: 0, page: 0, taille: 25};
  tarifs: Record<string, number | null> = {};
  tarifsBrouillon: Record<string, number | null> = {};

  recherche = '';
  etat: Etat = 'TOUS';
  module = '';
  tri: 'recent' | 'nom' | 'echeance' = 'recent';
  taille = 25;

  selection?: Structure;
  brouillon?: Structure;
  message = '';
  erreur = '';
  chargement = true;
  busy = false;
  creation = false;
  tarifsOuverts = false;
  nom = '';
  email = '';
  password = '';

  ngOnInit(): void {
    this.saisie.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroy))
      .subscribe(() => this.chercher(0));
    this.chargerTarifs();
    this.rafraichir();
  }

  // ---------------------------------------------------------------- chargement
  rafraichir(): void {
    this.chargerIndicateurs();
    this.chargerEcheances();
    this.chercher(this.page.page);
  }

  chargerIndicateurs(): void {
    this.http.get<Indicateurs>('/api/plateforme/structures/indicateurs').subscribe({
      next: chiffres => this.indicateurs = chiffres,
      error: () => this.erreur = 'Impossible de charger les chiffres de la plateforme.',
    });
  }

  chargerEcheances(): void {
    this.http.get<Page<Structure>>('/api/plateforme/structures/page', {etat: 'EXPIRE_BIENTOT', tri: 'echeance', taille: '6'})
      .subscribe({next: page => this.echeances = page.contenu, error: () => this.echeances = []});
  }

  saisirRecherche(valeur: string): void { this.recherche = valeur; this.saisie.next(valeur.trim()); }

  filtrer(etat: Etat): void { this.etat = etat; this.chercher(0); }

  chercher(page: number): void {
    this.chargement = true;
    const params: Record<string, string> = {q: this.recherche.trim(), etat: this.etat, tri: this.tri, page: String(page), taille: String(this.taille)};
    if (this.module) params['module'] = this.module;
    this.http.get<Page<Structure>>('/api/plateforme/structures/page', params)
      .pipe(finalize(() => this.chargement = false)).subscribe({
        next: resultat => this.page = resultat,
        error: () => this.erreur = 'Impossible de charger les établissements. Réessayez.',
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

  // ---------------------------------------------------------------- affichage
  get pages(): number { return Math.max(1, Math.ceil(this.page.total / this.page.taille)); }
  get premiere(): number { return this.page.total ? this.page.page * this.page.taille + 1 : 0; }
  get derniere(): number { return Math.min(this.page.total, (this.page.page + 1) * this.page.taille); }
  get filtreActif(): boolean { return !!this.recherche.trim() || this.etat !== 'TOUS' || !!this.module; }
  get maxModule(): number { return Math.max(1, ...(this.indicateurs?.modules ?? []).map(m => m.structures)); }

  effacerFiltres(): void { this.recherche = ''; this.etat = 'TOUS'; this.module = ''; this.chercher(0); }

  part(n: number): number { return this.indicateurs?.total ? Math.round(100 * n / this.indicateurs.total) : 0; }

  statut(s: Structure): Statut {
    if (!s.active) return 'Suspendue';
    const jours = this.joursRestants(s);
    if (jours !== null && jours < 0) return 'Expirée';
    if (!s.modules.length) return 'Sans module';
    return jours !== null && jours <= 30 ? 'Expire bientôt' : 'Active';
  }

  classeStatut(s: Structure): string {
    return {'Active': 'ok', 'Expire bientôt': 'warn', 'Expirée': 'danger', 'Suspendue': 'off', 'Sans module': 'off'}[this.statut(s)];
  }

  joursRestants(s: Structure): number | null {
    if (!s.abonnementJusquau) return null;
    const fin = new Date(s.abonnementJusquau + 'T00:00:00Z').getTime();
    const jour = Date.UTC(this.aujourdhui.getUTCFullYear(), this.aujourdhui.getUTCMonth(), this.aujourdhui.getUTCDate());
    return Math.round((fin - jour) / 86_400_000);
  }

  delai(s: Structure): string {
    const j = this.joursRestants(s);
    if (j === null) return 'Sans échéance';
    if (j === 0) return 'Aujourd’hui';
    if (j < 0) return `Il y a ${-j} j`;
    return j === 1 ? 'Demain' : `Dans ${j} j`;
  }

  initiales(nom: string): string {
    return nom.split(/\s+/).filter(m => m.length > 2 || /^[A-Z]/.test(m)).slice(0, 2).map(m => m[0]).join('').toUpperCase() || '?';
  }

  /** 1 337 610 000 → « 1,34 Md » : lisible même pour un très grand réseau. */
  compact(n: number): string {
    const f = (v: number) => v.toLocaleString('fr-FR', {maximumFractionDigits: v < 10 ? 2 : 1});
    if (n >= 1e9) return `${f(n / 1e9)} Md`;
    if (n >= 1e6) return `${f(n / 1e6)} M`;
    return n.toLocaleString('fr-FR');
  }

  coordonnees(s: Structure): string {
    return [s.typeStructure, s.telephone, s.email, s.adresse].filter(x => !!x).join(' · ') || 'Coordonnées non renseignées';
  }

  nomModule(code: string): string { return this.modules.find(m => m.code === code)?.court ?? code; }

  montant(s: Structure): number | null {
    if (!s.modules.length || s.modules.some(m => !Number.isSafeInteger(this.tarifs[m]))) return null;
    return s.modules.reduce((total, m) => total + (this.tarifs[m] ?? 0), 0);
  }

  totalMensuel(s: Structure): string {
    if (!s.modules.length) return 'Aucun module';
    const m = this.montant(s);
    return m === null ? 'Tarif à définir' : `${m.toLocaleString('fr-FR')} FCFA / mois`;
  }

  // ---------------------------------------------------------------- gestion d'un établissement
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

  /** Prolonge à partir de l'échéance si elle est à venir, sinon à partir d'aujourd'hui. */
  prolonger(mois: number): void {
    if (!this.brouillon) return;
    const base = this.brouillon.abonnementJusquau && (this.joursRestants(this.brouillon) ?? -1) >= 0
      ? new Date(this.brouillon.abonnementJusquau + 'T00:00:00Z') : new Date();
    base.setUTCMonth(base.getUTCMonth() + mois);
    this.brouillon.abonnementJusquau = base.toISOString().slice(0, 10);
    this.brouillon.active = true;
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
          this.page = {...this.page, contenu: this.page.contenu.map(s => s.id === id ? updated : s)};
          this.selection = undefined;
          this.brouillon = undefined;
          this.message = `Abonnement de ${updated.nom} enregistré.`;
          this.chargerIndicateurs();
          this.chargerEcheances();
        },
        error: error => this.erreur = messageErreur(error, error.status === 409
          ? 'Cet abonnement a changé entre-temps. Rechargez avant de réessayer.'
          : 'Enregistrement impossible. Vérifiez la connexion et réessayez.'),
      });
  }

  // ---------------------------------------------------------------- tarifs et création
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
        next: tarif => { this.tarifs[tarif.module] = tarif.montantMensuel; this.message = 'Tarif enregistré.'; this.chargerIndicateurs(); },
        error: e => this.erreur = messageErreur(e, 'Impossible d’enregistrer ce tarif.'),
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
          this.password = ''; this.nom = ''; this.email = ''; this.creation = false;
          this.message = `${created.nom} créé. Activez maintenant ses modules.`;
          this.rafraichir();
          this.ouvrir(created);
        },
        error: error => this.erreur = messageErreur(error, error.status === 409
          ? 'Cet e-mail est déjà utilisé. Choisissez un autre administrateur.'
          : 'Création impossible. Vérifiez les champs et la connexion.'),
      });
  }
}
