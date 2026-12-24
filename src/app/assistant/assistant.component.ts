import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router } from '@angular/router';
import { Permission } from '../interfaces/permission.model';
import { finalize } from 'rxjs';
import { ActionAssistant, AssistantService, Diagnostic, Guide, ReponseAssistant } from '../service/assistant.service';
import { AuthService } from '../service/auth.service';

interface Bulle { auteur: 'moi' | 'assistant'; texte: string; reponse?: ReponseAssistant; erreur?: boolean; }

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
<div class="ui-page assistant" [class.embarque]="compact()">
  @if (!compact()) {
  <header class="ui-heading">
    <div>
      <h1>Assistant</h1>
      <p>Dites ce que vous voulez faire, avec vos mots.</p>
    </div>
  </header>
  }

  <section class="ui-panel conversation" aria-live="polite">
    @if (!bulles().length) {
      <div class="accueil">
        <p class="bonjour"><mat-icon aria-hidden="true">smart_toy</mat-icon> Que voulez-vous faire ?</p>
        <div class="suggestions">
          @for (s of suggestions(); track s) { <button class="ui-button" type="button" [disabled]="occupe()" (click)="envoyer(s)">{{ s }}</button> }
        </div>
        <p class="garantie"><mat-icon aria-hidden="true">verified_user</mat-icon> Rien n’est enregistré sans votre « Confirmer ».</p>
      </div>
    }
    @for (b of bulles(); track $index; let dernier = $last) {
      <div class="bulle" [class.moi]="b.auteur === 'moi'" [class.erreur]="b.erreur" [attr.data-etat]="b.reponse?.etat">
        @if (b.auteur === 'assistant' && statut(b); as st) { <span class="etat" [attr.data-ton]="st.ton"><mat-icon aria-hidden="true">{{ st.icone }}</mat-icon>{{ st.libelle }}</span> }
        @if (b.reponse?.etat !== 'CONFIRMATION' || !dernier) { <p>{{ b.texte }}</p> }
        @if (b.reponse; as r) {
          @if (reference(r); as ref) { <p class="reference"><mat-icon aria-hidden="true">tag</mat-icon> Référence : <strong>{{ ref }}</strong></p> }
          @if (r.etat === 'CHOIX' && dernier) {
            <div class="options">
              @for (o of r.options; track o.numero) {
                <button class="ui-button" type="button" [disabled]="occupe()" (click)="choisir(o.numero, o.libelle)">
                  <span class="numero">{{ o.numero }}</span> {{ o.libelle }}</button>
              }
            </div>
          }
          @if (r.etat === 'CONFIRMATION' && dernier) {
            <div class="confirmation">
              <p class="titre-confirmation">Vérifiez avant de confirmer</p>
              <p class="effet">{{ b.texte }}</p>
              @if (r.intention && actions[r.intention]) { <p class="quoi"><span>Action</span> {{ actions[r.intention] }}</p> }
              @if (resume(r); as lignes) {
                @if (lignes.length) {
                  <dl>
                    @for (l of lignes; track l.libelle) { <div><dt>{{ l.libelle }}</dt><dd>{{ l.valeur }}</dd></div> }
                  </dl>
                }
              }
              <div class="boutons">
                <button class="ui-button" type="button" [disabled]="occupe()" (click)="action('ANNULER', 'Annuler')">Annuler</button>
                <button class="ui-button primary" type="button" [disabled]="occupe()" (click)="action('CONFIRMER', 'Confirmer', r.jetonConfirmation)">
                  <mat-icon aria-hidden="true">check</mat-icon> Confirmer</button>
              </div>
            </div>
          }
          @if (fonctions(r); as liste) {
            <ul class="fonctions">
              @for (f of liste; track f.titre) {
                <li>
                  <strong>{{ f.titre }}</strong>
                  <span>{{ f.explication }}</span>
                  @if (f.lien) {
                    <button class="ui-button" type="button" (click)="ouvrir(f.lien)"><mat-icon aria-hidden="true">open_in_new</mat-icon> Ouvrir</button>
                  }
                </li>
              }
            </ul>
          }
          @if (diagnostic(r); as d) {
            <div class="diagnostic">
              <div class="score" [attr.data-niveau]="d.niveau">
                <strong>{{ d.score ?? '—' }}<small>/100</small></strong>
                <span>{{ d.niveau }} · {{ d.couverture }} % des points évalués</span>
              </div>
              @if (d.actionsPrioritaires.length) {
                <h3>À faire en priorité</h3>
                <ol class="priorites">
                  @for (c of d.actionsPrioritaires; track c.code) {
                    <li>@if (c.critique) { <span class="critique">Critique</span> } <strong>{{ c.libelle }}</strong> — {{ c.action }}
                      <small>{{ c.preuve }}</small></li>
                  }
                </ol>
              }
              <details>
                <summary>Voir les {{ d.constats.length }} points contrôlés</summary>
                <table class="ui-table">
                  <thead><tr><th>Point</th><th>Source</th><th>Résultat</th><th>Constat</th></tr></thead>
                  <tbody>
                    @for (c of d.constats; track c.code) {
                      <tr><td>{{ c.libelle }}</td><td>{{ c.source === 'VERIFIEE' ? 'Vérifié' : 'Déclaré' }}</td>
                        <td><span class="resultat" [attr.data-r]="c.resultat">{{ resultats[c.resultat] }}</span></td><td>{{ c.preuve }}</td></tr>
                    }
                  </tbody>
                </table>
              </details>
              <p class="note">{{ d.avertissement }}</p>
            </div>
          }
          @if (guide(r); as g) {
            <div class="guide">
              <div class="progression"><span [style.width.%]="g.progression"></span></div>
              @for (p of g.phases; track p.titre) {
                <h3>{{ p.titre }}</h3>
                <ul>
                  @for (e of p.etapes; track e.libelle) {
                    <li [attr.data-etat]="e.etat"><mat-icon aria-hidden="true">{{ e.etat === 'FAIT' ? 'check_circle' : e.etat === 'A_FAIRE' ? 'radio_button_unchecked' : 'schedule' }}</mat-icon>
                      <span><strong>{{ e.libelle }}</strong><small>{{ e.action }}</small></span></li>
                  }
                </ul>
              }
              <p class="note">{{ g.avertissement }}</p>
            </div>
          }
          @if (r.lien && r.lien !== '/assistant' && !fonctions(r)) {
            <button class="ui-button lien" type="button" (click)="ouvrir(r.lien)"><mat-icon aria-hidden="true">open_in_new</mat-icon> Ouvrir l’écran</button>
          }
          @if (dernier && (r.etat === 'TERMINE' || r.etat === 'INCOMPRIS' || r.etat === 'REFUSE')) {
            <div class="avis">
              @if (avisDonne()) { <span>Merci, c’est noté.</span> }
              @else if (avisOuvert()) {
                <span>Qu’est-ce qui n’allait pas ?</span>
                <button type="button" (click)="donnerAvis(r, 'MAUVAIS_ECRAN')">Mauvais écran</button>
                <button type="button" (click)="donnerAvis(r, 'A_REPETER')">J’ai dû répéter</button>
                <button type="button" (click)="donnerAvis(r, 'PAS_COMPRIS')">Pas compris</button>
              } @else {
                <button type="button" class="discret" (click)="avisOuvert.set(true)"><mat-icon aria-hidden="true">thumb_down_off_alt</mat-icon> Pas la bonne réponse ?</button>
              }
            </div>
          }
        }
      </div>
    }
    @if (occupe()) { <div class="bulle attente" role="status"><span class="etat" data-ton="encours"><mat-icon aria-hidden="true">hourglass_top</mat-icon>En cours</span><i></i><i></i><i></i></div> }
  </section>

  @if (accesProvisoire(); as acces) {
    <section class="ui-panel acces-provisoire" aria-labelledby="titre-acces-provisoire">
      <h2 id="titre-acces-provisoire">Accès du nouveau compte</h2>
      <p>Identifiant <strong>{{ acces.identifiant }}</strong>. Remettez le mot de passe en privé. Cet affichage se ferme après deux minutes ou au prochain échange.</p>
      @if (motDePasseVisible()) {
        <p>Mot de passe provisoire <code>{{ acces.motDePasse }}</code></p>
      }
      <div class="boutons">
        <button class="ui-button" type="button" [attr.aria-pressed]="motDePasseVisible()" (click)="motDePasseVisible.set(!motDePasseVisible())">
          {{ motDePasseVisible() ? 'Masquer le mot de passe' : 'Afficher le mot de passe' }}
        </button>
        <button class="ui-button" type="button" (click)="fermerAccesProvisoire()">Fermer</button>
      </div>
    </section>
  }

  <form class="saisie" (ngSubmit)="envoyer(texte)">
    <input #champ name="texte" [(ngModel)]="texte" (ngModelChange)="memoriserBrouillon($event)" maxlength="500" autocomplete="off" [disabled]="occupe()"
      placeholder="Ex. Crée une consultation pour Awa Diarra" aria-label="Votre demande">
    <button class="ui-button primary" type="submit" [disabled]="occupe() || !texte.trim()"><mat-icon aria-hidden="true">send</mat-icon> Envoyer</button>
  </form>
</div>
  `,
  styles: [`
    .assistant { max-width: 60rem; }
    .assistant.embarque { display: flex; flex-direction: column; height: 100%; min-height: 0; padding: .75rem; }
    .embarque .conversation { flex: 1; min-height: 0; max-height: none; padding: .7rem; }
    .embarque .bulle { max-width: 96%; overflow-wrap: anywhere; }
    .embarque .saisie input { min-width: 0; }
    .conversation { display: flex; flex-direction: column; gap: .8rem; min-height: 22rem; max-height: calc(100vh - 19rem); overflow: auto; padding: 1.1rem; }
    .accueil { margin: auto; text-align: center; color: var(--muted); display: grid; gap: .7rem; justify-items: center; }
    .bonjour { display: flex; align-items: center; gap: .45rem; margin: 0; font-weight: 700; color: var(--ink); font-size: 1.05rem; }
    .bonjour mat-icon { color: var(--accent); }
    .suggestions { display: flex; flex-wrap: wrap; justify-content: center; gap: .45rem; }
    .suggestions .ui-button { border-radius: 999px; font-size: .88rem; }
    .garantie { display: flex; align-items: center; gap: .3rem; margin: 0; font-size: .8rem; }
    .garantie mat-icon, .reference mat-icon, .etat mat-icon, .avis mat-icon { width: 16px; height: 16px; font-size: 16px; }
    .etat { display: inline-flex; align-items: center; gap: .25rem; margin-bottom: .35rem; padding: .1rem .5rem; border-radius: 999px; font-size: .72rem; font-weight: 800;
      letter-spacing: .02em; text-transform: uppercase; background: #e7efed; color: #3d5654; }
    .etat[data-ton="propose"] { background: #fff1dc; color: #8f540c; }
    .etat[data-ton="reussi"] { background: #e2f5ec; color: #126652; }
    .etat[data-ton="refuse"] { background: #fde9eb; color: #a01f30; }
    .etat[data-ton="encours"] { background: #e3eef7; color: #2d5e86; }
    .bulle[data-etat="CONFIRMATION"] { border-color: #e8c891; background: #fffaf1; }
    .bulle[data-etat="TERMINE"]:has(.reference) { border-color: #a9d8c4; }
    .reference { display: flex; align-items: center; gap: .3rem; margin-top: .45rem !important; padding: .35rem .55rem; border-radius: 8px; background: #e2f5ec; color: #126652; font-size: .88rem; }
    .titre-confirmation { margin: 0 0 .3rem !important; font-size: .75rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #8f540c; }
    .effet { margin: 0 0 .6rem !important; font-weight: 650; }
    .quoi { margin: 0 0 .5rem !important; font-size: .88rem; } .quoi span { color: var(--muted); display: inline-block; min-width: 4.5rem; }
    .avis { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; margin-top: .55rem; font-size: .8rem; color: var(--muted); }
    .avis button { border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: .2rem .6rem; font: inherit; cursor: pointer; color: var(--ink); min-height: 30px; }
    .avis button.discret { border: 0; background: none; color: var(--muted); display: inline-flex; align-items: center; gap: .25rem; padding: .2rem 0; }
    .avis button:hover { border-color: var(--accent); }
    .bulle { max-width: 85%; align-self: flex-start; background: #f3f7f6; border: 1px solid var(--line); border-radius: 16px 16px 16px 4px; padding: .7rem .95rem; }
    .bulle p { margin: 0; white-space: pre-wrap; }
    .bulle.moi { align-self: flex-end; background: var(--accent); color: #fff; border-color: var(--accent); border-radius: 16px 16px 4px 16px; }
    .bulle.erreur { background: #fdf0f2; border-color: #ebbec7; color: #842637; }
    .options { display: flex; flex-direction: column; gap: .4rem; margin-top: .7rem; }
    .options .ui-button { justify-content: flex-start; text-align: left; }
    .numero { display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-weight: 800; font-size: .8rem; }
    .confirmation { margin-top: .7rem; padding: .8rem; background: #fff; border: 1px solid var(--line); border-radius: 12px; }
    .confirmation dl { margin: 0 0 .7rem; display: grid; gap: .3rem; }
    .confirmation dl div { display: flex; gap: .6rem; }
    .confirmation dt { color: var(--muted); min-width: 4.5rem; }
    .confirmation dd { margin: 0; font-weight: 700; }
    .boutons { display: flex; gap: .5rem; justify-content: flex-end; }
    .acces-provisoire { margin-top: .9rem; padding: 1rem; }
    .acces-provisoire h2 { margin: 0; font-size: 1rem; }
    .acces-provisoire code { padding: .2rem .4rem; background: var(--accent-soft); overflow-wrap: anywhere; }
    .lien { margin-top: .6rem; }
    .fonctions { list-style: none; margin: .7rem 0 0; padding: 0; display: grid; gap: .5rem; }
    .fonctions li { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: .65rem .8rem; display: grid; gap: .3rem; justify-items: start; }
    .fonctions span { font-size: .85rem; color: var(--muted); }
    .diagnostic, .guide { margin-top: .8rem; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: .9rem; }
    .score { display: flex; align-items: baseline; gap: .8rem; }
    .score strong { font-size: 2.2rem; color: var(--accent); }
    .score[data-niveau="Insuffisant"] strong { color: #b42335; }
    .score[data-niveau="À améliorer"] strong { color: #b45309; }
    .score small { font-size: 1rem; color: var(--muted); }
    h3 { margin: .9rem 0 .4rem; font-size: .95rem; }
    .priorites { margin: 0; padding-left: 1.2rem; display: grid; gap: .45rem; }
    .priorites small, .guide small { display: block; color: var(--muted); }
    .critique { background: #fdf0f2; color: #842637; border-radius: 6px; padding: 0 .35rem; font-size: .75rem; font-weight: 800; }
    .resultat { font-weight: 700; font-size: .8rem; }
    .resultat[data-r="CONFORME"] { color: #14725f; }
    .resultat[data-r="ECART"] { color: #b42335; }
    .resultat[data-r="NON_EVALUE"] { color: var(--muted); }
    details { margin-top: .8rem; }
    summary { cursor: pointer; font-weight: 700; color: var(--accent); }
    .note { color: var(--muted); font-size: .8rem; margin: .8rem 0 0; }
    .progression { height: .6rem; border-radius: 99px; background: #e6eeec; overflow: hidden; }
    .progression span { display: block; height: 100%; background: var(--accent); }
    .guide ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; }
    .guide li { display: flex; gap: .5rem; align-items: flex-start; }
    .guide li[data-etat="FAIT"] mat-icon { color: #14725f; }
    .guide li[data-etat="A_FAIRE"] mat-icon { color: #b45309; }
    .guide li[data-etat="PLUS_TARD"] { opacity: .65; }
    .attente { display: flex; align-items: center; gap: .3rem; }
    .attente .etat { margin: 0 .3rem 0 0; }
    .attente i { width: .45rem; height: .45rem; border-radius: 50%; background: var(--muted); animation: pulse 1s infinite alternate; }
    .attente i:nth-of-type(2) { animation-delay: .2s; } .attente i:nth-of-type(3) { animation-delay: .4s; }
    @keyframes pulse { from { opacity: .25; } to { opacity: 1; } }
    .saisie { display: flex; gap: .6rem; margin-top: .9rem; }
    .saisie input { flex: 1; padding: .8rem 1rem; border: 1px solid var(--line); border-radius: 12px; font: inherit; }
  `]
})
export class AssistantComponent {
  readonly compact = input(false);
  private readonly api = inject(AssistantService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);
  private readonly zone = viewChild<ElementRef<HTMLElement>>('champ');
  private expirationAcces?: ReturnType<typeof setTimeout>;

  readonly bulles = signal<Bulle[]>([]);
  readonly occupe = signal(false);
  readonly accesProvisoire = signal<{identifiant: string; motDePasse: string} | null>(null);
  readonly motDePasseVisible = signal(false);
  readonly resultats = {CONFORME: 'Conforme', ECART: 'Écart', NON_EVALUE: 'Non évalué'};
  readonly avisOuvert = signal(false);
  readonly avisDonne = signal(false);
  /** Page affichée : les suggestions changent avec elle (accueil, caisse, laboratoire…). */
  private readonly page = signal(this.router.url);
  /** Suggestions par écran puis générales ; chacune n'apparaît que si le compte a le droit correspondant. */
  private readonly catalogue: {texte: string; droit: Permission | 'ADMIN'; pages: string[]}[] = [
    {texte: 'Créer un ticket de consultation', droit: 'ACCUEIL.CREATE', pages: ['/tickets', '/patient', '/dashboard']},
    {texte: 'Enregistrer un nouveau patient', droit: 'PATIENTS.CREATE', pages: ['/tickets', '/patient']},
    {texte: 'Qui doit encore à la caisse ?', droit: 'CAISSE.READ', pages: ['/caisse', '/dashboard']},
    {texte: 'Retrouver un impayé', droit: 'CAISSE.READ', pages: ['/caisse', '/tickets']},
    {texte: 'Suivre une demande au laboratoire', droit: 'LABORATOIRE.READ', pages: ['/laboratoire', '/consultation', '/dashboard']},
    {texte: 'Où en est le ticket 12 ?', droit: 'ACCUEIL.READ', pages: ['/tickets', '/caisse']},
    {texte: 'Dépense de 25 000 F pour le gasoil du groupe', droit: 'DEPENSES.CREATE', pages: ['/depenses']},
    {texte: 'Valider les dépenses en attente', droit: 'DEPENSES.VALIDER', pages: ['/depenses', '/dashboard']},
    {texte: 'Créer un motif de consultation', droit: 'ACCUEIL.MOTIFS', pages: ['/motifconsultation']},
    {texte: 'Faire l’audit de la clinique', droit: 'ADMIN', pages: ['/structure']},
    {texte: 'Guide du promoteur : par où commencer ?', droit: 'ADMIN', pages: ['/structure', '/dashboard']},
  ];
  readonly suggestions = computed(() => {
    const ici = this.page().split('?')[0];
    const permis = this.catalogue.filter(c => c.droit === 'ADMIN' ? this.auth.isUserAdmin() : this.auth.hasPermission(c.droit));
    const dIci = permis.filter(c => c.pages.some(p => ici === p || ici.startsWith(p + '/')));
    return [...dIci, ...permis.filter(c => !dIci.includes(c))].slice(0, 4).map(c => c.texte);
  });
  readonly actions: Record<string, string> = {
    CREATE_CONSULTATION: 'Créer un ticket de consultation', CREATE_PATIENT: 'Enregistrer un patient', CREATE_MOTIF: 'Créer un motif de consultation',
    CREATE_DEPENSE: 'Saisir une dépense', CREATE_STAFF: 'Créer un compte du personnel', DECIDE_DEPENSE: 'Décider d’une dépense',
    REPORT_FEEDBACK: 'Envoyer un retour à l’équipe Keneyaso',
  };
  private readonly libelles: Record<string, string> = {
    patient: 'Patient', motif: 'Motif', prix: 'Prix', montant: 'Montant', nom: 'Nom', prenom: 'Prénom', role: 'Rôle', email: 'E-mail',
    telephone: 'Téléphone', categorie: 'Catégorie', description: 'Objet', fournisseur: 'Fournisseur', dossier: 'Dossier', services: 'Services',
    etat: 'État', statut: 'Statut', decision: 'Décision', mode: 'Mode', sexe: 'Sexe', age: 'Âge', identifiant: 'Identifiant',
  };
  texte = this.lireBrouillon();

  constructor() {
    this.destroy.onDestroy(() => this.fermerAccesProvisoire());
    this.router.events.pipe(takeUntilDestroyed(this.destroy)).subscribe(e => { if (e instanceof NavigationEnd) this.page.set(e.urlAfterRedirects); });
  }

  /** Étiquette d'état d'une réponse : proposée, réussie, refusée… */
  statut(b: Bulle): {libelle: string; ton: string; icone: string} | null {
    const r = b.reponse;
    if (b.erreur && !r) return {libelle: 'Erreur', ton: 'refuse', icone: 'error'};
    if (!r) return null;
    switch (r.etat) {
      case 'CONFIRMATION': return {libelle: 'Action proposée', ton: 'propose', icone: 'pending_actions'};
      case 'TERMINE': return r.intention && this.actions[r.intention] ? {libelle: 'Réussie', ton: 'reussi', icone: 'check_circle'} : null;
      case 'REFUSE': return {libelle: 'Refusée', ton: 'refuse', icone: 'block'};
      case 'ANNULE': return {libelle: 'Annulée', ton: 'neutre', icone: 'undo'};
      case 'EXPIRE': return {libelle: 'Expirée', ton: 'neutre', icone: 'timer_off'};
      case 'CHOIX': case 'QUESTION': return {libelle: 'Précision demandée', ton: 'neutre', icone: 'help_outline'};
      default: return null;
    }
  }

  /** Référence créée ou retrouvée, à noter sur un papier ou à donner au patient. */
  reference(r: ReponseAssistant): string | null {
    if (r.etat !== 'TERMINE') return null;
    const v = r.resultat ?? {};
    if (r.intention === 'CREATE_CONSULTATION' && v['ticketId']) return `Ticket nº ${v['ticketNumero'] ?? v['ticketId']}`;
    if (r.intention === 'CREATE_PATIENT' && v['dossier']) return `Dossier ${v['dossier']}`;
    if ((r.intention === 'CREATE_DEPENSE' || r.intention === 'DECIDE_DEPENSE') && v['depense']) return `Dépense ${v['depense']}`;
    if (r.intention === 'CREATE_STAFF' && v['identifiant']) return `Compte ${v['identifiant']}`;
    if (r.intention === 'CREATE_MOTIF' && v['motifId']) return 'Motif enregistré';
    if (r.intention === 'REPORT_FEEDBACK' && typeof v['retour'] === 'number') return 'Retour transmis';
    return null;
  }

  donnerAvis(r: ReponseAssistant, raison: 'MAUVAIS_ECRAN' | 'A_REPETER' | 'PAS_COMPRIS'): void {
    this.avisDonne.set(true);
    this.api.avis(r.intention, raison).subscribe({error: () => undefined});
  }

  memoriserBrouillon(valeur: string): void {
    try { if (valeur) sessionStorage.setItem(AssistantComponent.BROUILLON, valeur); else sessionStorage.removeItem(AssistantComponent.BROUILLON); } catch { /* indisponible */ }
  }

  private lireBrouillon(): string {
    try { return typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem(AssistantComponent.BROUILLON) ?? ''; } catch { return ''; }
  }

  static readonly BROUILLON = 'keneyaso.assistant.brouillon';

  envoyer(texte: string): void {
    const message = texte.trim();
    if (!message || this.occupe()) return;
    this.texte = '';
    this.memoriserBrouillon('');
    this.appeler({message}, message);
  }

  choisir(numero: number, libelle: string): void { this.appeler({action: 'CHOISIR', choix: numero}, libelle); }

  action(action: ActionAssistant, libelle: string, jeton?: string | null): void { this.appeler({action, jeton}, libelle); }

  ouvrir(lien: string): void { this.router.navigateByUrl(lien); }

  /** Récapitulatif avant confirmation : les valeurs simples du résultat, le prix en FCFA. */
  resume(r: ReponseAssistant): {libelle: string; valeur: string}[] {
    return Object.entries(r.resultat ?? {})
      .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
      .map(([k, v]) => ({
        libelle: this.libelles[k] ?? k.charAt(0).toUpperCase() + k.slice(1),
        valeur: k === 'prix' || k === 'montant' ? `${Number(v).toLocaleString('fr-FR')} FCFA` : String(v),
      }));
  }

  fonctions(r: ReponseAssistant): {titre: string; explication: string; lien: string | null}[] | null {
    const liste = r.resultat?.['fonctions'];
    return Array.isArray(liste) && liste.length ? liste : null;
  }

  diagnostic(r: ReponseAssistant): Diagnostic | null { return r.resultat?.['diagnostic'] ?? null; }

  guide(r: ReponseAssistant): Guide | null { return r.resultat?.['guide'] ?? null; }

  fermerAccesProvisoire(): void {
    clearTimeout(this.expirationAcces);
    this.expirationAcces = undefined;
    this.motDePasseVisible.set(false);
    this.accesProvisoire.set(null);
  }

  private afficherReponse(r: ReponseAssistant): void {
    const {motDePasseProvisoire, ...resultat} = r.resultat ?? {};
    if (typeof motDePasseProvisoire === 'string' && typeof resultat['identifiant'] === 'string') {
      this.accesProvisoire.set({identifiant: resultat['identifiant'], motDePasse: motDePasseProvisoire});
      this.expirationAcces = setTimeout(() => this.fermerAccesProvisoire(), 120_000);
    }
    this.bulles.update(b => [...b, {auteur: 'assistant', texte: r.message, reponse: {...r, resultat}, erreur: r.etat === 'REFUSE'}]);
  }

  private appeler(demande: Parameters<AssistantService['envoyer']>[0], affiche: string): void {
    if (this.occupe()) return;
    this.fermerAccesProvisoire();
    this.avisOuvert.set(false);
    this.avisDonne.set(false);
    this.bulles.update(b => [...b, {auteur: 'moi', texte: affiche}]);
    this.occupe.set(true);
    this.api.envoyer(demande).pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      this.occupe.set(false);
      setTimeout(() => this.zone()?.nativeElement.focus());
    }))
      .subscribe({
        next: r => this.afficherReponse(r),
        error: e => this.bulles.update(b => [...b, {auteur: 'assistant', erreur: true,
          texte: e?.error?.erreur ?? (e?.status === 0 ? 'Serveur injoignable.' : 'Une erreur est survenue.')}]),
      });
  }
}
