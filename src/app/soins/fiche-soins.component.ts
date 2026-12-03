import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, Observable, Subject, switchMap } from 'rxjs';
import { AuthService } from '../service/auth.service';
import {
  aujourdhui, CategorieTransmission, Constante, decaler, FicheSoins, heure, libellesCategories, libellesEtats, libellesVoies,
  LigneTraitement, MedicamentDisponible, NouvelleLigne, NouvellesConstantes, Prise, SoinsService, StatutAdministration, Voie,
} from '../service/soins.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';

type Onglet = 'planning' | 'traitement' | 'surveillance' | 'transmissions';
type Modale = 'prescription' | 'nonFait' | 'constantes' | null;

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent],
  templateUrl: './fiche-soins.component.html',
  styleUrl: './fiche-soins.component.css',
})
export class FicheSoinsComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly service = inject(SoinsService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);
  private readonly destroy = inject(DestroyRef);
  readonly etats = libellesEtats;
  readonly voies = libellesVoies;
  readonly voiesListe = Object.entries(libellesVoies) as [Voie, string][];
  readonly categories = libellesCategories;
  readonly categoriesListe = Object.entries(libellesCategories) as [CategorieTransmission, string][];
  readonly heure = heure;
  readonly rythmes: {libelle: string; horaires: string[]}[] = [
    {libelle: '1 fois / jour', horaires: ['08:00']}, {libelle: '2 fois / jour', horaires: ['08:00', '20:00']},
    {libelle: '3 fois / jour', horaires: ['08:00', '14:00', '20:00']}, {libelle: 'Toutes les 6 h', horaires: ['00:00', '06:00', '12:00', '18:00']},
    {libelle: 'Toutes les 8 h', horaires: ['06:00', '14:00', '22:00']},
  ];

  sejourId = 0;
  jour = aujourdhui();
  fiche?: FicheSoins;
  introuvable = false;
  onglet: Onglet = 'planning';
  modale: Modale = null;
  occupe = false;
  erreur = '';
  confirmation = '';

  ligne: NouvelleLigne = this.ligneVide();
  siBesoin = false;
  nouvelHoraire = '';
  medicamentChoisi: MedicamentDisponible | null = null;
  rechercheMedicament = '';
  medicamentsTrouves: MedicamentDisponible[] = [];
  private readonly recherches = new Subject<string>();

  priseCible: Prise | null = null;
  ligneCible: LigneTraitement | null = null;
  nonFait = {statut: 'NON_ADMINISTRE' as StatutAdministration, commentaire: ''};
  mesures: NouvellesConstantes = {};
  transmission = {categorie: 'OBSERVATION' as CategorieTransmission, texte: ''};

  get peutAdministrer(): boolean { return !!this.fiche?.enCours && this.auth.hasPermission('SOINS.CREATE'); }
  get peutPrescrire(): boolean { return !!this.fiche?.enCours && this.auth.hasPermission('SOINS.PRESCRIRE'); }
  get estAujourdhui(): boolean { return this.jour === aujourdhui(); }
  get lignesActives(): LigneTraitement[] { return (this.fiche?.lignes ?? []).filter(l => !l.arreteLe); }
  get lignesArretees(): LigneTraitement[] { return (this.fiche?.lignes ?? []).filter(l => !!l.arreteLe); }
  get siBesoinActives(): LigneTraitement[] { return this.lignesActives.filter(l => l.siBesoin); }
  get aFaire(): number { return (this.fiche?.planning ?? []).filter(p => p.etat === 'A_FAIRE' || p.etat === 'EN_RETARD').length; }

  get ligneValide(): boolean {
    const l = this.ligne;
    const horairesOk = this.siBesoin || l.horaires.length > 0;
    if (!horairesOk || (l.fin && l.debut && l.fin < l.debut)) return false;
    if (l.type === 'SOIN') return !!l.libelle.trim() && (l.tarif === null || (Number.isSafeInteger(l.tarif) && l.tarif >= 0));
    if (l.provenance === 'STRUCTURE') return !!this.medicamentChoisi && !!l.quantiteParPrise && l.quantiteParPrise >= 1 && l.quantiteParPrise <= 100;
    return l.provenance === 'PATIENT' && !!l.libelle.trim();
  }

  get constantesValides(): boolean {
    const m = this.mesures;
    const valeurs = [m.temperature, m.tensionSystolique, m.pouls, m.frequenceRespiratoire, m.saturation, m.glycemie, m.diurese, m.douleur];
    return valeurs.some(v => v !== null && v !== undefined) && (m.tensionSystolique == null) === (m.tensionDiastolique == null);
  }

  /** Points des courbes température et pouls (du plus ancien au plus récent). */
  get courbes(): {temperature: string; pouls: string; points: Constante[]} {
    const points = [...(this.fiche?.constantes ?? [])].reverse().slice(-20);
    const x = (i: number) => points.length < 2 ? 150 : 10 + i * 280 / (points.length - 1);
    const ligne = (valeur: (c: Constante) => number | null, min: number, max: number) => points
      .map((c, i) => ({i, v: valeur(c)})).filter(p => p.v !== null)
      .map(p => `${x(p.i).toFixed(1)},${(90 - (Math.min(Math.max(p.v!, min), max) - min) / (max - min) * 80).toFixed(1)}`).join(' ');
    return {temperature: ligne(c => c.temperature, 35, 41), pouls: ligne(c => c.pouls, 40, 160), points};
  }

  ngOnInit(): void {
    this.sejourId = Number(this.route.snapshot.paramMap.get('id'));
    const jour = this.route.snapshot.queryParamMap.get('jour');
    if (jour && /^\d{4}-\d{2}-\d{2}$/.test(jour)) this.jour = jour;
    if (!Number.isSafeInteger(this.sejourId) || this.sejourId < 1) { this.introuvable = true; return; }
    this.recherches.pipe(debounceTime(250), distinctUntilChanged(), switchMap(terme => this.service.medicaments(terme)),
      takeUntilDestroyed(this.destroy)).subscribe({next: liste => this.medicamentsTrouves = liste, error: () => this.medicamentsTrouves = []});
    this.charger();
  }

  charger(): void {
    this.service.fiche(this.sejourId, this.jour).subscribe({
      next: f => { this.fiche = f; this.introuvable = false; },
      error: e => { this.introuvable = !this.fiche; this.erreur = e.status === 404 ? 'Séjour introuvable.' : 'Impossible de charger la fiche de soins.'; },
    });
  }

  changerOnglet(onglet: Onglet): void { this.onglet = onglet; this.confirmation = ''; this.erreur = ''; }

  changerJour(decalage: number): void { this.jour = decaler(this.jour, decalage); this.confirmation = ''; this.charger(); }

  // ------------------------------------------------------------ Prises

  tropTot(p: Prise): boolean { return Date.parse(p.heure) - Date.now() > 2 * 3600_000; }

  fait(p: Prise): void {
    this.executer(this.service.administrer(p.ligneId, {prevueLe: p.siBesoin ? null : p.heure, statut: 'ADMINISTRE', commentaire: null,
      reference: crypto.randomUUID()}), `${p.libelle} : prise de ${heure(p.heure)} enregistrée.`);
  }

  priseSiBesoin(l: LigneTraitement): void {
    this.confirmations.confirmer({titre: `Enregistrer une prise de ${l.libelle} ?`, bouton: 'Enregistrer', icone: 'medication',
      texte: l.provenance === 'STRUCTURE' ? `${l.quantiteParPrise} unité(s) sortiront du stock et seront facturées au séjour.`
        : l.type === 'SOIN' && l.tarif ? `Le soin sera facturé ${this.fcfa(l.tarif)} au séjour.` : l.provenance === 'PATIENT' ? 'Médicament acheté dehors : la prise est tracée à votre nom, sans sortie de stock ni facturation.'
        : 'La prise est tracée à votre nom, à l’heure actuelle.'})
      .subscribe(ok => {
        if (ok) this.executer(this.service.administrer(l.id, {prevueLe: null, statut: 'ADMINISTRE', commentaire: null,
          reference: crypto.randomUUID()}), `${l.libelle} : prise enregistrée.`);
      });
  }

  ouvrirNonFait(p: Prise): void {
    this.priseCible = p;
    this.nonFait = {statut: 'NON_ADMINISTRE', commentaire: ''};
    this.ouvrir('nonFait');
  }

  enregistrerNonFait(): void {
    const p = this.priseCible;
    if (!p || !this.nonFait.commentaire.trim()) return;
    this.executer(this.service.administrer(p.ligneId, {prevueLe: p.heure, statut: this.nonFait.statut,
      commentaire: this.nonFait.commentaire.trim(), reference: crypto.randomUUID()}), 'Prise non faite enregistrée avec son motif.', true);
  }

  annuler(p: Prise): void {
    if (!p.administrationId) return;
    const id = p.administrationId;
    this.confirmations.motif({titre: 'Annuler cet enregistrement ?', bouton: 'Annuler l’enregistrement', danger: true, icone: 'undo',
      texte: `${p.libelle} (${heure(p.heure)}) redeviendra à faire. Un médicament de la pharmacie revient en stock et sa facturation est annulée.`,
      motif: 'Motif de l’annulation'})
      .subscribe(motif => { if (motif?.trim()) this.executer(this.service.annuler(id, motif.trim()), 'Enregistrement annulé.'); });
  }

  // ------------------------------------------------------------ Plan de traitement

  ouvrirPrescription(type: 'MEDICAMENT' | 'SOIN' = 'MEDICAMENT'): void {
    this.ligne = {...this.ligneVide(), type};
    this.siBesoin = false;
    this.nouvelHoraire = '';
    this.medicamentChoisi = null;
    this.rechercheMedicament = '';
    this.medicamentsTrouves = [];
    this.ouvrir('prescription');
    this.recherches.next('');
  }

  chercherMedicament(terme: string): void { this.rechercheMedicament = terme; this.recherches.next(terme.trim()); }

  choisirMedicament(m: MedicamentDisponible | null): void {
    this.medicamentChoisi = m;
    if (m) this.ligne.dose ||= m.dosage;
  }

  appliquerRythme(horaires: string[]): void { this.siBesoin = false; this.ligne.horaires = [...horaires]; }

  ajouterHoraire(): void {
    const h = this.nouvelHoraire;
    if (!/^\d{2}:\d{2}$/.test(h) || this.ligne.horaires.includes(h)) return;
    this.ligne.horaires = [...this.ligne.horaires, h].sort();
    this.siBesoin = false;
    this.nouvelHoraire = '';
  }

  retirerHoraire(h: string): void { this.ligne.horaires = this.ligne.horaires.filter(x => x !== h); }

  prescrire(): void {
    if (!this.ligneValide) return;
    const l = this.ligne;
    const structure = l.type === 'MEDICAMENT' && l.provenance === 'STRUCTURE';
    const demande: NouvelleLigne = {...l, horaires: this.siBesoin ? [] : l.horaires,
      medicamentId: structure ? this.medicamentChoisi!.id : null, libelle: l.libelle.trim(),
      provenance: l.type === 'MEDICAMENT' ? l.provenance : null, voie: l.type === 'MEDICAMENT' ? l.voie : null,
      quantiteParPrise: structure ? l.quantiteParPrise : null, tarif: l.type === 'SOIN' ? l.tarif ?? 0 : null,
      dose: l.dose?.trim() || null, instructions: l.instructions?.trim() || null, prescripteur: l.prescripteur?.trim() || null,
      debut: l.debut || null, fin: l.fin || null};
    this.executer(this.service.prescrire(this.sejourId, demande), 'Ligne ajoutée au plan de soins.', true);
  }

  arreter(l: LigneTraitement): void {
    this.confirmations.motif({titre: `Arrêter ${l.libelle} ?`, bouton: 'Arrêter', danger: true, icone: 'block',
      texte: 'Les prises suivantes ne seront plus proposées. Les prises déjà faites restent tracées.', motif: 'Motif de l’arrêt'})
      .subscribe(motif => { if (motif?.trim()) this.executer(this.service.arreter(l.id, motif.trim()), 'Traitement arrêté.'); });
  }

  // ------------------------------------------------------------ Surveillance et transmissions

  ouvrirConstantes(): void { this.mesures = {}; this.ouvrir('constantes'); }

  enregistrerConstantes(): void {
    if (!this.constantesValides) return;
    this.executer(this.service.constantes(this.sejourId, {...this.mesures, commentaire: this.mesures.commentaire?.trim() || null}),
      'Constantes enregistrées.', true);
  }

  transmettre(): void {
    const texte = this.transmission.texte.trim();
    if (!texte) return;
    this.executer(this.service.transmettre(this.sejourId, this.transmission.categorie, texte), 'Transmission enregistrée.', false,
      () => this.transmission.texte = '');
  }

  // ------------------------------------------------------------ Outils

  resume(l: LigneTraitement): string {
    return [l.dose, l.voie ? this.voies[l.voie] : null, l.instructions].filter(Boolean).join(' · ');
  }

  stockFaible(l: LigneTraitement): boolean { return l.provenance === 'STRUCTURE' && (l.stock ?? 0) < l.quantiteParPrise; }

  fcfa(montant: number): string { return `${montant.toLocaleString('fr-FR')} FCFA`; }

  fermer(): void { if (!this.occupe) this.modale = null; }

  imprimer(): void { window.print(); }

  private ouvrir(modale: NonNullable<Modale>): void { this.erreur = ''; this.confirmation = ''; this.modale = modale; }

  private ligneVide(): NouvelleLigne {
    return {type: 'MEDICAMENT', medicamentId: null, libelle: '', provenance: 'STRUCTURE', dose: null, voie: 'ORALE', horaires: [],
      quantiteParPrise: 1, tarif: null, debut: aujourdhui(), fin: null, instructions: null, prescripteur: null};
  }

  private executer(requete: Observable<FicheSoins>, message: string, fermer = false, ensuite?: () => void): void {
    if (this.occupe) return;
    this.occupe = true;
    this.erreur = '';
    this.confirmation = '';
    requete.subscribe({
      next: f => {
        this.occupe = false;
        this.fiche = f.jour === this.jour ? f : this.fiche;
        if (f.jour !== this.jour) this.charger();
        if (fermer) this.modale = null;
        this.confirmation = message;
        ensuite?.();
      },
      error: e => {
        this.occupe = false;
        const detail = typeof e.error?.detail === 'string' && e.status !== 403 ? e.error.detail : '';
        this.erreur = e.status === 403 ? 'Votre compte ne permet pas cette opération.' : detail || 'L’opération n’a pas pu être enregistrée.';
        if (e.status === 409) this.charger();
      },
    });
  }
}
