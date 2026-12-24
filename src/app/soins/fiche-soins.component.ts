import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { ConsignesComponent } from './consignes.component';
import { HorsLigneService } from '../hors-ligne/hors-ligne.service';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, OnInit, untracked } from '@angular/core';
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
import { allergique } from '../prescription/alertes-locales';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';
import { CourbeConstanteComponent, PointConstante } from '../dossier/courbe-constante.component';

type Onglet = 'planning' | 'traitement' | 'surveillance' | 'transmissions';
type Modale = 'prescription' | 'nonFait' | 'constantes' | null;

import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, PiedDocumentComponent, ConsignesComponent, CalendrierComponent, CommonModule, FormsModule, MatIconModule, RouterLink, ModaleComponent, CourbeConstanteComponent],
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
  /** Notée sur ce poste pendant la coupure, pas encore envoyée. */
  gardee(x: object): boolean { return (x as {gardee?: boolean}).gardee === true; }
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

  /** Courbes du séjour, visibles dès le premier relevé : une par constante renseignée (relevés du plus récent au plus ancien, comme le dossier). */
  get courbes(): {cle: string; titre: string; unite: string; icone: string; norme: [number, number] | null; decimales: number;
                  mesures: PointConstante[]}[] {
    const c = this.fiche?.constantes ?? [];
    const serie = (valeur: (x: Constante) => number | null) => c.filter(x => valeur(x) !== null).map(x => ({date: x.priseLe, valeur: valeur(x)!}));
    return [
      {cle: 'temperature', titre: 'Température', unite: '°C', icone: 'device_thermostat', norme: [36.1, 37.5] as [number, number], decimales: 1, mesures: serie(x => x.temperature)},
      {cle: 'tension', titre: 'Tension artérielle', unite: 'mmHg', icone: 'favorite', norme: [90, 139] as [number, number], decimales: 0,
        mesures: c.filter(x => x.tensionSystolique !== null && x.tensionDiastolique !== null)
          .map(x => ({date: x.priseLe, valeur: x.tensionSystolique!, bas: x.tensionDiastolique!}))},
      {cle: 'pouls', titre: 'Pouls', unite: 'bpm', icone: 'monitor_heart', norme: [60, 100] as [number, number], decimales: 0, mesures: serie(x => x.pouls)},
      {cle: 'saturation', titre: 'Saturation (SpO₂)', unite: '%', icone: 'bubble_chart', norme: [94, 100] as [number, number], decimales: 0, mesures: serie(x => x.saturation)},
      {cle: 'frequence', titre: 'Fréquence respiratoire', unite: '/min', icone: 'air', norme: [12, 20] as [number, number], decimales: 0, mesures: serie(x => x.frequenceRespiratoire)},
      {cle: 'glycemie', titre: 'Glycémie capillaire', unite: 'g/L', icone: 'opacity', norme: [0.7, 1.4] as [number, number], decimales: 2, mesures: serie(x => x.glycemie)},
      {cle: 'douleur', titre: 'Douleur (EVA)', unite: '/10', icone: 'sentiment_dissatisfied', norme: [0, 3] as [number, number], decimales: 0, mesures: serie(x => x.douleur)},
    ].filter(k => k.mesures.length);
  }

  private readonly hl = inject(HorsLigneService);
  constructor() {
    effect(() => { if (this.hl.derniereSynchro()) untracked(() => { if (this.sejourId) this.charger(); }); });
  }
  private saisie(...details: string[]) { return {nom: this.fiche?.patient, details}; }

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
      error: e => { this.introuvable = !this.fiche; this.erreur = e.status === 404 ? 'Séjour introuvable.' : e.status === 0
        ? 'Hors connexion : la fiche de ce malade n’a pas encore été reçue sur ce poste. Notez les soins sur papier et saisissez-les au retour du réseau.' : 'Impossible de charger la fiche de soins.'; },
    });
  }

  changerOnglet(onglet: Onglet): void { this.onglet = onglet; this.confirmation = ''; this.erreur = ''; }

  choisirJour(j: string): void { if (!j || j === this.jour) return; this.jour = j; this.confirmation = ''; this.charger(); }
  changerJour(decalage: number): void { this.jour = decaler(this.jour, decalage); this.confirmation = ''; this.charger(); }

  // ------------------------------------------------------------ Prises

  tropTot(p: Prise): boolean { return Date.parse(p.heure) - Date.now() > 2 * 3600_000; }

  fait(p: Prise): void {
    this.executer(this.service.administrer(p.ligneId, {prevueLe: p.siBesoin ? null : p.heure, statut: 'ADMINISTRE', commentaire: null,
      reference: crypto.randomUUID()}, this.saisie(`${p.libelle}, prise de ${heure(p.heure)}`)), `${p.libelle} : prise de ${heure(p.heure)} enregistrée.`);
  }

  priseSiBesoin(l: LigneTraitement): void {
    this.confirmations.confirmer({titre: `Enregistrer une prise de ${l.libelle} ?`, bouton: 'Enregistrer', icone: 'medication',
      texte: l.provenance === 'STRUCTURE' ? `${l.quantiteParPrise} unité(s) sortiront du stock et seront facturées au séjour.`
        : l.type === 'SOIN' && l.tarif ? `Le soin sera facturé ${this.fcfa(l.tarif)} au séjour.` : l.provenance === 'PATIENT' ? 'Médicament acheté dehors : la prise est tracée à votre nom, sans sortie de stock ni facturation.'
        : 'La prise est tracée à votre nom, à l’heure actuelle.'})
      .subscribe(ok => {
        if (ok) this.executer(this.service.administrer(l.id, {prevueLe: null, statut: 'ADMINISTRE', commentaire: null,
          reference: crypto.randomUUID()}, this.saisie(l.libelle)), `${l.libelle} : prise enregistrée.`);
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
      commentaire: this.nonFait.commentaire.trim(), reference: crypto.randomUUID()}, this.saisie(`${p.libelle}, prise de ${heure(p.heure)}`)), 'Prise non faite enregistrée avec son motif.', true);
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

  /** Allergie connue du patient qui concerne ce médicament (même famille comprise), sinon null. */
  allergie(medicament: string | null | undefined): string | null {
    return (medicament && this.fiche?.allergiesMedicamenteuses?.find(agent => allergique(agent, medicament))) || null;
  }

  get allergiePrescription(): string | null {
    if (this.ligne.type !== 'MEDICAMENT') return null;
    return this.allergie(this.ligne.provenance === 'STRUCTURE' ? this.medicamentChoisi?.nom : this.ligne.libelle);
  }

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
    this.executer(this.service.prescrire(this.sejourId, demande, this.saisie(structure ? this.medicamentChoisi!.nom : demande.libelle)), 'Ligne ajoutée au plan de soins.', true);
  }

  arreter(l: LigneTraitement): void {
    this.confirmations.motif({titre: `Arrêter ${l.libelle} ?`, bouton: 'Arrêter', danger: true, icone: 'block',
      texte: 'Les prises suivantes ne seront plus proposées. Les prises déjà faites restent tracées.', motif: 'Motif de l’arrêt'})
      .subscribe(motif => { if (motif?.trim()) this.executer(this.service.arreter(l.id, motif.trim(), this.saisie(l.libelle)), 'Traitement arrêté.'); });
  }

  // ------------------------------------------------------------ Surveillance et transmissions

  ouvrirConstantes(): void { this.mesures = {}; this.ouvrir('constantes'); }

  enregistrerConstantes(): void {
    if (!this.constantesValides) return;
    this.executer(this.service.constantes(this.sejourId, {...this.mesures, commentaire: this.mesures.commentaire?.trim() || null}, this.saisie()),
      'Constantes enregistrées.', true);
  }

  transmettre(): void {
    const texte = this.transmission.texte.trim();
    if (!texte) return;
    this.executer(this.service.transmettre(this.sejourId, this.transmission.categorie, texte, this.saisie()), 'Transmission enregistrée.', false,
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
        if (!f) {
          // Coupure : la saisie est gardée dans le navigateur et partira seule au retour du réseau, à son heure réelle.
          if (fermer) this.modale = null;
          this.confirmation = message.replace(/\.$/, '') + ' sur ce poste : envoi automatique au retour du réseau.';
          ensuite?.();
          this.charger();
          return;
        }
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
