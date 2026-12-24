import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable, Subscription } from 'rxjs';
import { EncaissementComponent } from '../caisse/encaissement.component';
import { MotifConsultation } from '../interfaces/motifconsultation.model';
import { AgendaService, Medecin, metierMedecin, nomMedecin, Plage, Rdv, Semaine } from '../service/agenda.service';
import { messageErreur } from '../shared/message-erreur';
import { AuthService } from '../service/auth.service';
import { MotifConsultationService } from '../service/motifconsultation.service';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { FicheIdentiteComponent } from '../shared/fiche-identite.component';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { DepartPlage, PlagesComponent } from './plages.component';
import { DepartRdv, PriseRdvComponent } from './prise-rdv.component';

type Vue = 'jour' | 'semaine' | 'demandes';
/** Une ligne de la journée d'un médecin : un patient attendu, ou une heure encore libre. */
interface Ligne { heure: string; rdv?: Rdv; passee?: boolean; }
interface Colonne { medecinId: number; nom: string; metier: string; plages: Plage[]; lignes: Ligne[]; attendus: number; }
interface JourSemaine { iso: string; nom: string; numero: string; aujourdhui: boolean; plages: Plage[]; rdv: Rdv[]; }

const court = (h: string | null | undefined) => (h ?? '').slice(0, 5);
const minutes = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const texteHeure = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function plus(iso: string, n: number): string {
  const [a, m, j] = iso.split('-').map(Number), d = new Date(a, m - 1, j + n, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function lundi(iso: string): string {
  const [a, m, j] = iso.split('-').map(Number);
  return plus(iso, -((new Date(a, m - 1, j, 12).getDay() + 6) % 7));
}

/** Agenda des médecins : qui est attendu, quelles heures restent libres, qui a demandé un rendez-vous depuis son téléphone. */
@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [CalendrierComponent, EncaissementComponent, FicheIdentiteComponent, FormsModule, GuideComponent, MatIconModule, ModaleComponent, PlagesComponent,
    PriseRdvComponent, RouterLink],
  templateUrl: './agenda.component.html',
  styleUrls: ['./agenda.component.css'],
})
export class AgendaComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly agenda = inject(AgendaService);
  private readonly motifsService = inject(MotifConsultationService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly snack = inject(MatSnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  readonly court = court;
  readonly nom = nomMedecin;
  readonly metier = metierMedecin;
  readonly aujourdhui = isoAujourdhui();
  readonly peutCreer = this.auth.hasPermission('RENDEZ_VOUS.CREATE');
  readonly peutModifier = this.auth.hasPermission('RENDEZ_VOUS.UPDATE');
  readonly peutSupprimer = this.auth.hasPermission('RENDEZ_VOUS.DELETE');
  /** L'arrivée crée le ticket : c'est le travail de l'accueil. */
  readonly peutAccueillir = this.peutModifier && this.auth.hasPermission('ACCUEIL.CREATE');
  /** Un médecin ou une sage-femme tient son propre planning ; l'accueil et la direction tiennent celui de tous. */
  readonly tousLesPlannings = !['MEDECIN', 'SAGE_FEMME'].includes(this.auth.profilCourant()?.roleType?.nom ?? '');

  readonly vue = signal<Vue>('jour');
  readonly jour = signal(this.aujourdhui);
  readonly medecinId = signal<number | null>(null);
  readonly medecins = signal<Medecin[]>([]);
  readonly donnees = signal<Semaine | null>(null);
  readonly demandes = signal<Rdv[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly prise = signal<DepartRdv | null>(null);
  readonly plage = signal<DepartPlage | null>(null);
  readonly detail = signal<Rdv | null>(null);
  readonly occupe = signal(false);
  readonly erreurDetail = signal('');
  readonly motifs = signal<MotifConsultation[]>([]);
  motifId = 0;
  readonly encaissement = signal<number | null>(null);
  private demande?: Subscription;

  readonly colonnes = computed<Colonne[]>(() => {
    const d = this.donnees();
    if (!d) return [];
    const ids = new Set<number>([...d.plages.map(p => p.medecinId), ...d.rendezVous.map(r => r.medecinId ?? 0)]);
    const choisi = this.medecinId();
    if (choisi) ids.add(choisi);
    return [...ids].filter(Boolean).map(id => this.colonne(id, d)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });
  readonly semaine = computed<JourSemaine[]>(() => {
    const d = this.donnees(), debut = lundi(this.jour());
    return Array.from({length: 7}, (_, i) => {
      const iso = plus(debut, i), [a, m, j] = iso.split('-').map(Number), date = new Date(a, m - 1, j, 12);
      return {iso, nom: date.toLocaleDateString('fr-FR', {weekday: 'long'}), numero: date.toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}),
        aujourdhui: iso === this.aujourdhui, plages: d?.plages.filter(p => p.jour === iso) ?? [],
        rdv: d?.rendezVous.filter(r => r.jour === iso && r.statut !== 'Annulé') ?? []};
    });
  });
  readonly titreSemaine = computed(() => { const s = this.semaine(); return `Du ${s[0].numero} au ${s[6].numero}`; });

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('vue') === 'demandes') this.vue.set('demandes');
    this.agenda.medecins(true).subscribe({
      next: liste => {
        this.medecins.set(liste);
        const moi = liste.find(m => m.moi);
        if (moi && !this.tousLesPlannings) this.medecinId.set(moi.id);
        this.charger();
      },
      error: () => this.charger(),
    });
    if (this.peutAccueillir) this.motifsService.getAllmotifconsultations().subscribe({next: m => this.motifs.set(m)});
    // Un patient peut demander un rendez-vous à tout moment depuis son téléphone.
    const minuterie = setInterval(() => { if (!this.prise() && !this.plage() && !this.detail() && this.encaissement() == null) this.charger(true); }, 60_000);
    this.destroy.onDestroy(() => clearInterval(minuterie));
  }

  charger(discret = false): void {
    this.demande?.unsubscribe();
    if (!discret) this.chargement.set(true);
    this.erreur.set('');
    const echec = (e: unknown) => { if (!discret) this.erreur.set(messageErreur(e, 'L’agenda n’a pas pu être chargé.')); };
    if (this.vue() === 'demandes') {
      this.demande = this.agenda.aConfirmer(this.medecinId()).pipe(finalize(() => this.chargement.set(false))).subscribe({next: l => this.demandes.set(l), error: echec});
      return;
    }
    const du = this.vue() === 'jour' ? this.jour() : lundi(this.jour()), au = this.vue() === 'jour' ? this.jour() : plus(du, 6);
    this.demande = this.agenda.semaine(du, au, this.medecinId()).pipe(finalize(() => this.chargement.set(false))).subscribe({next: s => this.donnees.set(s), error: echec});
  }

  changerVue(v: Vue): void { this.vue.set(v); this.charger(); }
  changerJour(jour: string): void { if (jour) { this.jour.set(jour); this.charger(); } }
  decalerSemaine(n: number): void { this.changerJour(plus(this.jour(), 7 * n)); }
  changerMedecin(id: number | null): void { this.medecinId.set(id); this.charger(); }
  ouvrirJour(iso: string): void { this.jour.set(iso); this.changerVue('jour'); }
  get nombreDemandes(): number { return this.vue() === 'demandes' ? this.demandes().length : this.donnees()?.aConfirmer ?? 0; }

  private colonne(id: number, d: Semaine): Colonne {
    const plages = d.plages.filter(p => p.medecinId === id), rdv = d.rendezVous.filter(r => r.medecinId === id);
    const m = this.medecins().find(x => x.id === id);
    const actifs = rdv.filter(r => r.statut !== 'Annulé');
    const lignes: Ligne[] = rdv.map(r => ({heure: court(r.debut), rdv: r}));
    const maintenant = new Date().getHours() * 60 + new Date().getMinutes();
    for (const p of plages) {
      for (let t = minutes(p.debut); t + 30 <= minutes(p.fin); t += 30) {
        if (actifs.some(r => minutes(r.debut) < t + 30 && minutes(r.fin) > t)) continue;
        lignes.push({heure: texteHeure(t), passee: this.jour() < this.aujourdhui || this.jour() === this.aujourdhui && t < maintenant});
      }
    }
    return {medecinId: id, nom: m ? nomMedecin(m) : rdv[0]?.medecin ?? plages[0]?.medecin ?? 'Médecin', metier: m ? metierMedecin(m) : '',
      plages, attendus: actifs.length, lignes: lignes.filter(l => l.rdv || !l.passee).sort((a, b) => a.heure.localeCompare(b.heure))};
  }

  // ---------------------------------------------------------------- Actions

  nouveau(medecinId = this.medecinId(), heure = ''): void { this.prise.set({medecinId, jour: this.vue() === 'demandes' ? this.aujourdhui : this.jour(), heure}); }
  publier(p?: Plage): void {
    this.plage.set({plage: p, medecinId: p?.medecinId ?? this.medecinId(), jour: p?.jour ?? this.jour(), choixMedecin: this.tousLesPlannings});
  }
  estAMoi(medecinId: number): boolean { return this.tousLesPlannings || !!this.medecins().find(m => m.id === medecinId)?.moi; }

  apresPrise(r: Rdv): void {
    const deplace = !!this.prise()?.rdv;
    this.prise.set(null);
    this.jour.set(r.jour);
    if (this.vue() === 'demandes' && !deplace) this.vue.set('jour');
    this.charger();
    this.dire(`${r.patient} : ${this.quand(r)}${r.medecin ? ' avec ' + r.medecin : ''}.`);
  }
  apresPlages(r: {message: string; jour: string}): void {
    this.plage.set(null);
    this.jour.set(r.jour);
    if (this.vue() === 'demandes') this.vue.set('jour');
    this.charger();
    this.dire(r.message);
  }

  supprimerPlage(p: Plage): void {
    this.confirmations.confirmer({titre: 'Retirer ces heures de consultation ?', bouton: 'Retirer', danger: true,
      texte: `${p.medecin}, ${this.jourLong(p.jour)} de ${court(p.debut)} à ${court(p.fin)}.`}).subscribe(ok => {
      if (ok) this.agenda.supprimerPlage(p.id).subscribe({next: () => { this.charger(); this.dire('Heures retirées.'); },
        error: e => this.dire(messageErreur(e, 'Ces heures n’ont pas pu être retirées.'), 7000)});
    });
  }

  ouvrir(r: Rdv): void { this.erreurDetail.set(''); this.motifId = 0; this.detail.set(r); }
  deplacer(r: Rdv): void { this.detail.set(null); this.prise.set({rdv: r}); }
  attendu(r: Rdv): boolean { return r.statut === 'En attente' || r.statut === 'Confirmé'; }
  passe(r: Rdv): boolean { return new Date(`${r.jour}T${r.debut}`).getTime() < Date.now(); }

  confirmer(r: Rdv): void { this.faire(this.agenda.confirmer(r.id), `Rendez-vous de ${r.patient} confirmé.`); }
  absent(r: Rdv): void { this.faire(this.agenda.absent(r.id), `${r.patient} est noté absent.`); }

  annuler(r: Rdv): void {
    this.confirmations.motif({titre: `Annuler le rendez-vous de ${r.patient} ?`, texte: this.quand(r), motif: 'Pourquoi ?', icone: 'event_busy', bouton: 'Annuler le rendez-vous', danger: true})
      .subscribe(motif => { if (motif) this.faire(this.agenda.annuler(r.id, motif), 'Rendez-vous annulé : l’heure est de nouveau libre.'); });
  }

  arrive(r: Rdv): void {
    if (!this.motifId) { this.erreurDetail.set('Choisissez le motif de consultation : il fixe le prix de la visite.'); return; }
    this.occupe.set(true);
    this.agenda.arrive(r.id, Number(this.motifId)).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: maj => {
        this.detail.set(null);
        this.charger();
        if (this.auth.hasPermission('CAISSE.CREATE')) this.encaissement.set(maj.patientId);
        else this.snack.open(`Ticket nº ${maj.ticketNumero ?? maj.ticketId} créé pour ${maj.patient}. Étape suivante : la caisse.`, 'Voir les tickets', {duration: 8000})
          .onAction().subscribe(() => void this.router.navigate(['/tickets']));
      },
      error: e => this.erreurDetail.set(messageErreur(e, 'Le ticket n’a pas pu être créé.')),
    });
  }

  /** Appel ou WhatsApp depuis le téléphone de l'accueil : le message s'ouvre prêt, la personne l'envoie elle-même. */
  rappeler(r: Rdv, moyen: 'tel' | 'whatsapp'): void {
    const numero = telephone(r.telephone);
    if (!numero) return;
    const texte = `Bonjour ${r.patient}, nous vous rappelons votre rendez-vous ${this.jourLong(r.jour)} à ${court(r.debut)}${r.medecin ? ' avec ' + r.medecin : ''}. Si vous ne pouvez pas venir, merci de nous prévenir.`;
    window.open(moyen === 'tel' ? `tel:+${numero}` : `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`, moyen === 'tel' ? '_self' : '_blank', 'noopener');
    this.agenda.rappele(r.id).subscribe({next: maj => { this.detail.set(maj); this.charger(true); }, error: () => undefined});
  }
  joignable(r: Rdv): boolean { return !!telephone(r.telephone); }

  jourLong(iso: string): string {
    const [a, m, j] = iso.split('-').map(Number);
    return new Date(a, m - 1, j, 12).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'});
  }
  quand(r: Rdv): string { return `${this.jourLong(r.jour)} à ${court(r.debut)}`; }
  ton(r: Rdv): string { return {'En attente': 'attente', 'Confirmé': 'confirme', 'Venu': 'venu', 'Absent': 'absent', 'Annulé': 'annule'}[r.statut] ?? ''; }

  private faire(action: Observable<Rdv>, message: string): void {
    if (this.occupe()) return;
    this.occupe.set(true);
    this.erreurDetail.set('');
    action.pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: () => { this.detail.set(null); this.charger(); this.dire(message); },
      error: e => { const m = messageErreur(e, 'Action impossible. Réessayez.'); if (this.detail()) this.erreurDetail.set(m); else this.dire(m, 7000); },
    });
  }
  private dire(message: string, duree = 5000): void { this.snack.open(message, 'OK', {duration: duree}); }
}

/** Numéro au format international ; huit chiffres : numéro malien. */
export function telephone(brut: string | null): string {
  const c = (brut ?? '').replace(/\D/g, '').replace(/^00/, '');
  return c.length === 8 ? '223' + c : c.length >= 10 ? c : '';
}
