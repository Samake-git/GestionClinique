import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CalendrierComponent } from '../shared/calendrier.component';
import { EtapeGuidee, EtapesComponent } from '../shared/etapes.component';
import { ModaleComponent } from '../shared/modale.component';
import {
  Antecedents, DossierObstetricalService, duree, Etape, FicheAntecedent, FicheObstetricale, HORAIRES, L, versIso, versLocal, VueFiche,
} from './dossier-obstetrical.service';

interface Explication { titre: string; texte: string; }

/** Ce que chaque étape demande, en mots simples, pour la sage-femme ou l'infirmière qui remplit le dossier. */
const EXPLICATIONS: Record<Etape, Explication> = {
  ADMISSION: {titre: 'Admission et référence',
    texte: 'Notez quand la femme est arrivée, où elle est installée et, si elle a été envoyée par un autre centre, lequel et pourquoi. Seule l’heure d’entrée est obligatoire.'},
  IDENTITE: {titre: 'La femme',
    texte: 'Complétez ce que la fiche patient ne contient pas. Le groupe sanguin, le rhésus et les dépistages (Emmel, électrophorèse, VIH) déclenchent des conseils automatiques : rhésus négatif, drépanocytose, PTME.'},
  PROCREATEUR: {titre: 'Le procréateur (le père)',
    texte: 'Facultatif : remplissez ce que vous savez. Son rhésus et son électrophorèse comptent pour le risque de l’enfant (incompatibilité rhésus, drépanocytose).'},
  ANTECEDENTS: {titre: 'Antécédents',
    texte: 'Écrivez « RAS » quand il n’y a rien à signaler : un champ vide veut dire « pas demandé ». Le tableau des grossesses antérieures suit la femme d’une grossesse à l’autre.'},
  GROSSESSE: {titre: 'Grossesse actuelle · examen médical',
    texte: 'Examen général de la femme pendant cette grossesse. Le bouton « Tout normal » remplit les appareils non pathologiques ; corrigez seulement ce qui est anormal.'},
  ENTREE: {titre: 'Examen à l’entrée en salle de travail',
    texte: 'Examen obstétrical (hauteur utérine, bruits du cœur, présentation, col, membranes), bassin, examen général, puis votre pronostic. Les valeurs anormales sont signalées tout de suite.'},
  TRAVAIL: {titre: 'Marche du travail',
    texte: 'Heures clés du travail : début et fin de la dilatation, rupture de la poche, expulsion. Les durées sont calculées seules. Pour une césarienne sans travail, laissez vide et validez.'},
  DELIVRANCE: {titre: 'Délivrance et examen du délivre',
    texte: 'Heure et type de délivrance, pertes de sang mesurées, puis examen du placenta, des membranes et du cordon. Un délivre incomplet impose une révision utérine.'},
  INTERVENTION: {titre: 'Intervention',
    texte: 'Pour une césarienne ou tout autre geste au bloc : nature, indications, horaires, équipe et compte rendu opératoire.'},
};

const ORDRE: Etape[] = ['ADMISSION', 'IDENTITE', 'PROCREATEUR', 'ANTECEDENTS', 'GROSSESSE', 'ENTREE', 'TRAVAIL', 'DELIVRANCE', 'INTERVENTION'];

@Component({
  selector: 'app-dossier-obstetrical-saisie',
  standalone: true,
  imports: [CalendrierComponent, EtapesComponent, FormsModule, MatIconModule, ModaleComponent],
  templateUrl: './dossier-obstetrical-saisie.component.html',
  styleUrl: './dossier-obstetrical-saisie.component.css',
})
export class DossierObstetricalSaisieComponent {
  private readonly service = inject(DossierObstetricalService);
  readonly ouverte = input(false);
  readonly grossesseId = input.required<number>();
  readonly patientId = input.required<number>();
  /** Étape à ouvrir (depuis un bouton « Compléter » d'une rubrique) ; sinon la première non validée. */
  readonly etapeInitiale = input<Etape | null>(null);
  readonly fermee = output<void>();
  readonly enregistree = output<VueFiche>();

  readonly L = L;
  readonly duree = duree;
  readonly explications = EXPLICATIONS;
  readonly vue = signal<VueFiche | null>(null);
  readonly etape = signal<Etape>('ADMISSION');
  readonly occupe = signal(false);
  readonly erreur = signal('');
  readonly message = signal('');
  readonly antecedents = signal<Antecedents | null>(null);
  readonly avecIntervention = signal(false);
  f: FicheObstetricale = {} as FicheObstetricale;
  nouvel: FicheAntecedent = this.antecedentVide();
  readonly anneeMax = new Date().getFullYear();
  readonly maintenant = new Date().toISOString().slice(0, 16);

  readonly etapes = computed<EtapeGuidee[]>(() => {
    const v = this.vue();
    return this.visibles().map(code => {
      const e = v?.etapes.find(x => x.code === code);
      return {cle: code, libelle: e?.libelle ?? code, faite: e?.validee ?? false, facultative: code === 'PROCREATEUR' || code === 'INTERVENTION'};
    });
  });
  readonly visibles = computed<Etape[]>(() => ORDRE.filter(e => e !== 'INTERVENTION' || this.avecIntervention() || this.vue()?.cesarienne));
  readonly rang = computed(() => this.visibles().indexOf(this.etape()));
  readonly derniere = computed(() => this.rang() === this.visibles().length - 1);

  constructor() {
    effect(() => {
      if (this.ouverte()) untracked(() => this.charger());
    });
  }

  private charger(): void {
    this.erreur.set('');
    this.message.set('');
    this.vue.set(null);
    this.service.fiche(this.grossesseId()).subscribe({
      next: v => {
        this.appliquer(v);
        const initiale = this.etapeInitiale();
        const premiere = v.etapes.find(e => e.requise && !e.validee)?.code ?? 'ADMISSION';
        this.etape.set(initiale ?? premiere);
      },
      error: e => this.erreur.set(e?.error?.detail ?? 'Impossible de charger le dossier obstétrical.'),
    });
    this.service.antecedents(this.patientId()).subscribe({next: a => this.antecedents.set(a), error: () => this.antecedents.set(null)});
  }

  private appliquer(v: VueFiche): void {
    this.vue.set(v);
    const copie = {...v.fiche} as Record<string, unknown>;
    for (const h of HORAIRES) copie[h] = versLocal(copie[h] as string | null);
    this.f = copie as unknown as FicheObstetricale;
    if (v.fiche.interventionNature) this.avecIntervention.set(true);
  }

  private corps(): FicheObstetricale {
    const copie = {...this.f} as Record<string, unknown>;
    for (const h of HORAIRES) copie[h] = versIso(copie[h] as string | null);
    return copie as unknown as FicheObstetricale;
  }

  aller(cle: string): void { this.erreur.set(''); this.message.set(''); this.etape.set(cle as Etape); }

  precedent(): void {
    const i = this.rang();
    if (i > 0) this.aller(this.visibles()[i - 1]);
  }

  /** Brouillon : enregistre sans exiger les champs de l'étape (pour reprendre plus tard). */
  brouillon(): void { this.envoyer(null); }

  /** Valide l'étape (le serveur vérifie ses champs indispensables) puis passe à la suivante. */
  valider(): void { this.envoyer(this.etape()); }

  private envoyer(etape: Etape | null): void {
    if (this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set('');
    this.message.set('');
    this.service.enregistrer(this.grossesseId(), this.corps(), etape).subscribe({
      next: v => {
        this.occupe.set(false);
        this.appliquer(v);
        this.enregistree.emit(v);
        if (!etape) { this.message.set('Brouillon enregistré : vous pourrez reprendre plus tard.'); return; }
        if (this.derniere()) {
          this.message.set(`Dossier ${v.fiche.numero} complet pour cette étape. Vous pouvez fermer ou revenir sur une rubrique.`);
          return;
        }
        this.aller(this.visibles()[this.rang() + 1]);
        this.message.set(`Étape validée. Dossier n° ${v.fiche.numero}.`);
      },
      error: e => {
        this.occupe.set(false);
        this.erreur.set(e.status === 403 ? 'Votre compte ne permet pas de remplir le dossier obstétrical.'
          : e.status === 409 ? (e.error?.detail ?? 'Le dossier a changé entre-temps : rechargez.')
          : typeof e.error?.detail === 'string' ? e.error.detail : 'L’enregistrement a échoué.');
      },
    });
  }

  fermer(): void { if (!this.occupe()) this.fermee.emit(); }

  // ------------------------------------------------------------ Aides à la saisie

  ras(champ: 'atcdMedicaux' | 'atcdChirurgicaux' | 'atcdFamiliaux' | 'atcdGynecologiques'): void { this.f[champ] = 'RAS'; }

  toutNormal(): void {
    this.f.appareilCardio ||= 'Normal';
    this.f.appareilRespiratoire ||= 'Normal';
    this.f.appareilDigestif ||= 'Normal';
    this.f.appareilUrinaire ||= 'Normal';
    this.f.appareilLocomoteur ||= 'Normal';
  }

  maintenantDans(champ: typeof HORAIRES[number]): void { (this.f as unknown as Record<string, string>)[champ] = new Date().toISOString().slice(0, 16); }

  liste(r: Record<string, string>): [string, string][] { return Object.entries(r); }

  /** Durée affichée en direct pendant la saisie (avant enregistrement). */
  ecart(debut: string | null, fin: string | null): string {
    if (!debut || !fin) return '—';
    const m = Math.round((Date.parse(`${fin}:00Z`) - Date.parse(`${debut}:00Z`)) / 60000);
    return m < 0 ? 'ordre à vérifier' : duree(m);
  }

  get alerteBcf(): boolean { return this.f.bruitsCoeur !== null && this.f.bruitsCoeur !== undefined && (this.f.bruitsCoeur < 110 || this.f.bruitsCoeur > 160); }
  get alerteTension(): boolean { return (this.f.entreeSystolique ?? 0) >= 140 || (this.f.entreeDiastolique ?? 0) >= 90; }
  get alertePertes(): boolean { return (this.f.pertesSang ?? 0) >= 500; }
  get alerteBassin(): boolean { return this.f.bassin === 'RETRECI' || (this.f.bassinConjugueeExterne ?? 99) < 18; }

  // ------------------------------------------------------------ Grossesses antérieures

  antecedentVide(): FicheAntecedent {
    return {rang: null, annee: null, issue: 'ACCOUCHEMENT', termeSemaines: null, mode: 'VOIE_BASSE', lieu: null, enfantSexe: null,
      enfantPoids: null, enfantEtat: 'VIVANT', complications: null, observation: null};
  }

  ajouterAntecedent(): void {
    if (this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set('');
    this.service.ajouterAntecedent(this.patientId(), this.nouvel).subscribe({
      next: a => { this.occupe.set(false); this.antecedents.set(a); this.nouvel = this.antecedentVide(); },
      error: e => { this.occupe.set(false); this.erreur.set(e.error?.detail ?? 'Antécédent non enregistré.'); },
    });
  }

  retirerAntecedent(id: number): void {
    if (this.occupe()) return;
    this.occupe.set(true);
    this.service.supprimerAntecedent(id).subscribe({
      next: a => { this.occupe.set(false); this.antecedents.set(a); },
      error: e => { this.occupe.set(false); this.erreur.set(e.error?.detail ?? 'Suppression impossible.'); },
    });
  }
}
