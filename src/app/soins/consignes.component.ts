import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { estGardee } from '../hors-ligne/hors-ligne.interceptor';
import { HorsLigneService, SaisieEnAttente, utilisateurDuJeton } from '../hors-ligne/hors-ligne.service';
import { AuthService } from '../service/auth.service';
import { Consigne, ConsignesService, EtatConsigne, MessageAEnvoyer, MessageConsigne, NouvelleConsigne } from '../service/consignes.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { messageErreur } from '../shared/message-erreur';
import { LecteurVocalComponent } from './lecteur-vocal.component';
import { NouvelleConsigneComponent, SujetConsigne } from './nouvelle-consigne.component';
import { RepondreConsigneComponent, ReponseAFaire } from './repondre-consigne.component';

interface Carte extends Consigne { son?: {type: string; contenu: string}; }

/**
 * Consignes du médecin à l'équipe : à écouter, à préciser, à faire. Sans patient : toutes celles en cours (tableau des soins) ;
 * avec un patient : les siennes, et les anciennes repliées. L'équipe et le médecin se répondent de vive voix ou par écrit, dans
 * l'ordre, sous la consigne. Tout reste possible pendant une coupure.
 */
@Component({
  selector: 'app-consignes',
  standalone: true,
  imports: [DatePipe, NgTemplateOutlet, MatIconModule, RouterLink, LecteurVocalComponent, NouvelleConsigneComponent, RepondreConsigneComponent],
  template: `
@if (visible()) {
  <section class="ui-panel consignes" aria-label="Consignes du médecin">
    <header>
      <h2><mat-icon aria-hidden="true">mic</mat-icon> Consignes du médecin
        @if (peutSoigner() && aEcouter()) { <span class="ui-tag danger">{{ aEcouter() }} {{ aEcouter() > 1 ? 'nouvelles' : 'nouvelle' }}</span> }
        @if (reponsesNonLues()) { <span class="ui-tag danger">{{ reponsesNonLues() }} {{ reponsesNonLues() > 1 ? 'réponses' : 'réponse' }} de l’équipe</span> }</h2>
      @if (peutPrescrire() && sujetPatient(); as s) {
        <button type="button" class="ui-button primary" (click)="nouvelle.set(s)"><mat-icon aria-hidden="true">mic</mat-icon> Laisser une consigne</button>
      }
    </header>
    @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
    <div class="cartes">
      @for (c of enCours(); track c.id) {
        <article [attr.data-etat]="c.etat" [class.urgente]="c.urgente">
          <div class="entete">
            <strong>@if (patientId() === null) {
              @if (c.sejourId) { <a [routerLink]="['/soins/sejours', c.sejourId]">{{ c.patient }}</a> } @else { {{ c.patient }} }
            } @else { {{ de(c) }} }</strong>
            @if (c.urgente) { <span class="ui-tag danger">Urgent</span> }
            <span class="ui-tag" [class.warning]="c.etat === 'A_PRECISER'" [class.neutral]="c.etat === 'COMPRISE'">{{ etats[c.etat] }}</span>
          </div>
          <small>@if (patientId() === null) { {{ de(c) }} · } {{ c.creeLe | date:'dd/MM à HH:mm' }}@if (c.lieu && patientId() === null) { · {{ c.lieu }} }
            @if (c.gardee) { · <b>partira au retour du réseau</b> }</small>
          @if (c.vocale) { <app-lecteur-vocal [consigneId]="c.id" [son]="c.son ?? null" [duree]="c.dureeSecondes" (ecoute)="ecoutee('c' + c.id)" /> }
          @if (c.texte) { <p class="texte">{{ c.texte }}</p> }
          <ng-container [ngTemplateOutlet]="echange" [ngTemplateOutletContext]="{$implicit: c}" />
          @if (c.etat === 'COMPRISE') { <p class="suivi"><mat-icon aria-hidden="true">check</mat-icon><span>Comprise par <b>{{ c.ecouteePar }}</b> à {{ c.ecouteeLe | date:'HH:mm' }}</span></p> }
          @if (c.etat === 'FAITE') { <p class="suivi"><mat-icon aria-hidden="true">task_alt</mat-icon><span>Fait par <b>{{ c.faitePar }}</b> le {{ c.faiteLe | date:'dd/MM à HH:mm' }}</span></p> }
          <footer>
            @if (peutSoigner() && c.etat !== 'FAITE') {
              @if (c.etat !== 'COMPRISE') {
                <button type="button" class="ui-button primary" (click)="comprise(c)" [disabled]="occupee() === c.id || !peutConfirmer(c)"
                        [title]="peutConfirmer(c) ? '' : 'Écoutez d’abord le message jusqu’au bout'"><mat-icon aria-hidden="true">check</mat-icon> J’ai compris</button>
              } @else {
                <button type="button" class="ui-button primary" (click)="reponse.set({consigne: c, mode: 'fait', a: ''})" [disabled]="occupee() === c.id"><mat-icon aria-hidden="true">task_alt</mat-icon> Soin fait</button>
              }
              <button type="button" class="ui-button" (click)="reponse.set({consigne: c, mode: 'equipe', a: 'au médecin'})" [disabled]="occupee() === c.id">
                <mat-icon aria-hidden="true">mic</mat-icon> Répondre</button>
            }
            @if (peutPrescrire() && !peutSoigner() && c.etat !== 'FAITE' && (c.mienne || c.etat === 'A_PRECISER')) {
              <button type="button" class="ui-button" [class.primary]="c.etat === 'A_PRECISER'" (click)="reponse.set({consigne: c, mode: 'medecin', a: 'à l’équipe'})">
                <mat-icon aria-hidden="true">mic</mat-icon> {{ messages(c).length ? 'Répondre' : 'Préciser' }}</button>
            }
            @if (aLire(c) && c.etat !== 'A_PRECISER') {
              <button type="button" class="ui-button primary" (click)="noter(c)" [disabled]="occupee() === c.id"><mat-icon aria-hidden="true">done_all</mat-icon> C’est noté</button>
            }
            @if (peutPrescrire() && c.mienne && c.etat !== 'FAITE') {
              <button type="button" class="ui-button ui-icone danger" (click)="annuler(c)" [disabled]="occupee() === c.id" title="Annuler la consigne" aria-label="Annuler la consigne">
                <mat-icon aria-hidden="true">close</mat-icon></button>
            }
          </footer>
        </article>
      } @empty { @if (!erreur()) { <p class="vide">Aucune consigne en cours.</p> } }
    </div>
    @if (terminees().length) {
      <details><summary>{{ patientId() === null ? 'Faites depuis hier' : 'Consignes passées' }} ({{ terminees().length }})</summary>
        <ul>
          @for (c of terminees(); track c.id) {
            <li><span><b>{{ patientId() === null ? c.patient : de(c) }}</b> · {{ c.creeLe | date:'dd/MM à HH:mm' }}@if (c.texte) { · {{ c.texte }} }</span>
              @if (c.vocale) { <app-lecteur-vocal [consigneId]="c.id" [son]="c.son ?? null" [duree]="c.dureeSecondes" /> }
              <ng-container [ngTemplateOutlet]="echange" [ngTemplateOutletContext]="{$implicit: c}" />
              @if (c.etat === 'FAITE') { <span class="faite"><mat-icon aria-hidden="true">task_alt</mat-icon> Fait par {{ c.faitePar }} le {{ c.faiteLe | date:'dd/MM à HH:mm' }}
                @if (peutSoigner()) { <button type="button" class="ui-button" (click)="reponse.set({consigne: c, mode: 'equipe', a: 'au médecin'})"><mat-icon aria-hidden="true">mic</mat-icon> Ajouter un mot</button> }</span> }
              @else { <span class="annulee">Annulée : {{ c.motifAnnulation }}</span> }</li>
          }
        </ul></details>
    }
  </section>
}
<ng-template #echange let-c>
  @for (m of messages(c); track m.id) {
    <div class="message" [class.medecin]="m.duMedecin" [class.nouveau]="nouveau(c, m)">
      <small><b>{{ m.auteur === 'vous' || m.mien ? 'Vous' : m.duMedecin && !m.auteur?.startsWith('un ') ? 'Dr ' + m.auteur : m.auteur }}</b> · {{ m.creeLe | date:'dd/MM à HH:mm' }}
        @if (nouveau(c, m)) { <span class="ui-tag danger">Nouveau</span> }@if (m.gardee) { · <b>partira au retour du réseau</b> }</small>
      @if (m.vocale) { <app-lecteur-vocal [messageId]="m.id" [son]="m.son ?? null" [duree]="m.dureeSecondes" (ecoute)="messageEcoute(c, m)" /> }
      @if (m.texte) { <p class="texte">{{ m.texte }}</p> }
    </div>
  }
</ng-template>
<app-repondre-consigne [demande]="reponse()" (fermee)="reponse.set(null)" (envoyee)="repondu($event)" />
<app-nouvelle-consigne [sujet]="nouvelle()" (fermee)="nouvelle.set(null)" (envoyee)="envoyee($event.gardee)" />`,
  styles: [`
    :host { display: block; }
    .consignes { display: grid; gap: .8rem; margin-bottom: 1rem; }
    header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .6rem; }
    h2 { display: flex; align-items: center; flex-wrap: wrap; gap: .45rem; margin: 0; font: 700 1.1rem/1.3 var(--title-font); }
    h2 mat-icon { color: var(--accent); }
    .cartes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(21rem, 100%), 1fr)); gap: .8rem; }
    article { display: grid; align-content: start; gap: .5rem; padding: .85rem; border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 14px; background: #fff; }
    article[data-etat="A_PRECISER"] { border-left-color: #d98a00; }
    article[data-etat="COMPRISE"] { border-left-color: #8aa5a0; }
    article.urgente:not([data-etat="COMPRISE"]) { border-left-color: #b42335; background: #fffafa; }
    .entete { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
    .entete strong { flex: 1; min-width: 8rem; }
    .entete a { color: var(--accent); text-underline-offset: 3px; }
    small { color: var(--muted); }
    .texte { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
    .suivi { display: flex; gap: .4rem; margin: 0; padding: .5rem .65rem; border-radius: 10px; background: #f3f7f6; font-size: .92rem; }
    .suivi mat-icon { flex: none; font-size: 1.2rem; width: 1.2rem; height: 1.2rem; color: var(--accent); }
    /* L'échange se lit comme une conversation : l'équipe à droite, le médecin à gauche. */
    .message { display: grid; gap: .3rem; margin-left: 1.2rem; padding: .5rem .65rem; border-radius: 12px 12px 3px 12px; background: #fff5e2; }
    .message.medecin { margin: 0 1.2rem 0 0; border-radius: 12px 12px 12px 3px; background: #eef6f4; }
    .message.nouveau { box-shadow: inset 0 0 0 2px #d98a00; }
    .message app-lecteur-vocal { background: #ffffffb3; }
    footer { display: flex; flex-wrap: wrap; gap: .5rem; }
    footer:empty { display: none; }
    .vide { margin: 0; color: var(--muted); }
    summary { cursor: pointer; font-weight: 650; color: var(--muted); }
    ul { display: grid; gap: .6rem; margin: .6rem 0 0; padding: 0; list-style: none; }
    li { display: grid; gap: .3rem; padding-bottom: .6rem; border-bottom: 1px solid var(--line); }
    .faite { display: flex; align-items: center; gap: .3rem; color: #14564e; font-size: .9rem; }
    .faite mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .annulee { color: var(--muted); font-size: .9rem; }
  `],
})
export class ConsignesComponent implements OnDestroy {
  private readonly service = inject(ConsignesService);
  private readonly auth = inject(AuthService);
  private readonly hl = inject(HorsLigneService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly avis = inject(MatSnackBar);
  readonly patientId = input<number | null>(null);
  readonly sejourId = input<number | null>(null);
  readonly consultationId = input<number | null>(null);
  readonly nom = input('');
  /** Séjour clôturé : on lit, on n'ajoute plus. */
  readonly lectureSeule = input(false);

  readonly etats: Record<EtatConsigne, string> = {A_ECOUTER: 'Nouvelle', A_PRECISER: 'Question posée', COMPRISE: 'À faire', FAITE: 'Fait', ANNULEE: 'Annulée'};
  readonly recues = signal<Consigne[] | null>(null);
  readonly erreur = signal('');
  readonly occupee = signal<number | null>(null);
  readonly nouvelle = signal<SujetConsigne | null>(null);
  readonly reponse = signal<ReponseAFaire | null>(null);
  /** Messages écoutés jusqu'au bout sur ce poste : « c12 » pour une consigne, « m7 » pour une réponse. */
  private readonly ecoutees = signal(new Set<string>());
  private readonly minuterie?: ReturnType<typeof setInterval>;

  readonly peutPrescrire = computed(() => !this.lectureSeule() && this.auth.hasPermission('SOINS.PRESCRIRE'));
  readonly peutSoigner = computed(() => !this.lectureSeule() && this.auth.hasPermission('SOINS.CREATE') && !this.auth.isUserAdmin());
  readonly sujetPatient = computed<SujetConsigne | null>(() => {
    const patientId = this.patientId();
    return patientId === null ? null : {patientId, nom: this.nom(), sejourId: this.sejourId(), consultationId: this.consultationId()};
  });
  /** Ce que le serveur a donné, complété par ce qui a été fait sur ce poste pendant la coupure. */
  readonly cartes = computed(() => avecSaisiesGardees(this.recues() ?? [], this.hl.saisies(), this.patientId(), utilisateurDuJeton()));
  /** Une consigne faite reste devant le médecin tant qu'il n'a pas pris connaissance de la réponse de l'équipe ; ce qui l'attend passe en premier. */
  readonly enCours = computed(() => this.cartes().filter(c => (c.etat !== 'FAITE' && c.etat !== 'ANNULEE') || this.aLire(c))
    .sort((a, b) => Number(this.aLire(b)) - Number(this.aLire(a))));
  readonly terminees = computed(() => this.cartes().filter(c => (c.etat === 'FAITE' || c.etat === 'ANNULEE') && !this.aLire(c)));
  readonly reponsesNonLues = computed(() => this.cartes().filter(c => this.aLire(c)).length);
  readonly aEcouter = computed(() => this.enCours().filter(c => c.etat === 'A_ECOUTER').length);
  /** Sur le tableau des soins, rien ne s'affiche tant qu'il n'y a rien à suivre. */
  readonly visible = computed(() => this.patientId() !== null || !!this.enCours().length || !!this.terminees().length || !!this.erreur());

  constructor() {
    effect(() => { this.patientId(); this.hl.derniereSynchro(); untracked(() => this.charger()); });
    this.minuterie = setInterval(() => { if (this.hl.enLigne() && !document.hidden) this.charger(); }, 45_000);
  }

  ngOnDestroy(): void { clearInterval(this.minuterie); }

  charger(): void {
    const patient = this.patientId();
    (patient === null ? this.service.aSuivre() : this.service.duPatient(patient)).subscribe({
      next: liste => { this.recues.set(liste); this.erreur.set(''); },
      error: e => { if (this.recues() === null && e.status !== 403) this.erreur.set(e.status === 0
        ? 'Hors connexion : les consignes de ce patient n’ont pas encore été reçues sur ce poste. Demandez au médecin de vive voix.'
        : messageErreur(e, 'Les consignes ne s’affichent pas. Réessayez.')); },
    });
  }

  de(c: Consigne): string { return c.auteur === 'vous' ? 'Vous' : c.auteur?.startsWith('un ') ? 'Un collègue, sur ce poste' : `Dr ${c.auteur}`; }
  /** Une copie reçue avant les réponses vocales n'a pas d'échange. */
  messages(c: Consigne): MessageConsigne[] { return c.messages ?? []; }
  ecoutee(cle: string): void { this.ecoutees.update(e => new Set(e).add(cle)); }
  /** On ne confirme pas un message qu'on n'a pas écouté : la dernière parole du médecin fait foi. */
  peutConfirmer(c: Consigne): boolean {
    const precision = this.messages(c).filter(m => m.duMedecin).at(-1);
    return precision ? !precision.vocale || this.ecoutees().has('m' + precision.id) : !c.vocale || this.ecoutees().has('c' + c.id);
  }

  comprise(c: Consigne): void { this.executer(c, this.service.comprendre(c.id, c.patient), 'C’est noté. Touchez « Soin fait » quand le soin est terminé.'); }

  /** Réponses que l'auteur de la consigne n'a pas encore vues. */
  nouveau(c: Consigne, m: MessageConsigne): boolean { return c.mienne && !m.duMedecin && !m.lu && this.peutPrescrire(); }
  aLire(c: Consigne): boolean { return c.etat !== 'ANNULEE' && this.messages(c).some(m => this.nouveau(c, m)); }
  noter(c: Consigne): void { this.executer(c, this.service.lue(c.id, c.patient), 'C’est noté.'); }

  /** Écouter suffit : le médecin n'a rien d'autre à toucher, sauf s'il reste une réponse écrite ou une question. */
  messageEcoute(c: Consigne, m: MessageConsigne): void {
    this.ecoutee('m' + m.id);
    if (this.aLire(c) && c.etat !== 'A_PRECISER' && this.messages(c).filter(x => this.nouveau(c, x)).every(x => x.vocale && this.ecoutees().has('m' + x.id))) {
      this.service.lue(c.id, c.patient).subscribe({next: r => this.recevoir(r), error: () => undefined});
    }
  }

  repondu(r: Consigne): void {
    const mode = this.reponse()?.mode;
    this.reponse.set(null);
    this.recevoir(r);
    this.avis.open(estGardee(r) ? 'Gardé sur ce poste : partira au retour du réseau. En attendant, prévenez de vive voix.'
      : mode === 'fait' ? 'Soin noté fait.' : mode === 'medecin' ? 'Réponse envoyée à l’équipe.' : 'Réponse envoyée au médecin.', 'OK', {duration: 5000});
  }

  async annuler(c: Consigne): Promise<void> {
    const motif = await firstValueFrom(this.confirmations.motif({titre: 'Annuler cette consigne ?', danger: true, icone: 'close', bouton: 'Annuler la consigne',
      texte: 'L’équipe ne la verra plus dans les soins à faire.', motif: 'Motif'}));
    if (motif) this.executer(c, this.service.annuler(c.id, motif, c.patient), 'Consigne annulée.');
  }

  envoyee(gardee: boolean): void {
    this.nouvelle.set(null);
    this.avis.open(gardee ? 'Consigne gardée sur ce poste : elle partira au retour du réseau. En attendant, prévenez l’équipe de vive voix.'
      : 'Consigne envoyée à l’équipe de soins.', 'OK', {duration: gardee ? 9000 : 4000});
    this.charger();
  }

  private recevoir(r: Consigne): void { if (!estGardee(r)) this.recues.update(liste => (liste ?? []).map(x => x.id === r.id ? r : x)); }

  private executer(c: Consigne, requete: Observable<Consigne>, message: string): void {
    if (this.occupee() !== null) return;
    this.occupee.set(c.id);
    requete.subscribe({
      next: r => {
        this.occupee.set(null);
        this.recevoir(r);
        this.avis.open(estGardee(r) ? 'Gardé sur ce poste : partira au retour du réseau.' : message, 'OK', {duration: 5000});
      },
      error: e => {
        this.occupee.set(null);
        this.avis.open(messageErreur(e, 'Ce n’est pas enregistré. Réessayez.'), 'OK', {duration: 7000});
        this.charger();
      },
    });
  }
}

/** Ajoute à la liste ce qui a été fait sur ce poste et n'est pas encore parti. */
export function avecSaisiesGardees(recues: Consigne[], saisies: SaisieEnAttente[], patient: number | null, moi: string | null): Carte[] {
  const cartes: Carte[] = recues.map(c => ({...c}));
  for (const s of saisies) {
    if (s.etat === 'REFUSEE') continue;
    const mienne = s.utilisateur === moi, nom = mienne ? 'vous' : 'un collègue, sur ce poste';
    if (/\/api\/soins\/consignes$/.test(s.url)) {
      const n = s.corps as NouvelleConsigne;
      if (patient !== null && n.patientId !== patient) continue;
      cartes.unshift({
        id: (s.reponse as {id?: number} | undefined)?.id ?? -Date.parse(s.saisiLe), patientId: n.patientId, patient: s.resume ?? 'Patient',
        sejourId: n.sejourId, lieu: null, consultationId: n.consultationId, etat: 'A_ECOUTER', urgente: n.urgente, texte: n.texte, vocale: !!n.audio,
        dureeSecondes: n.dureeSecondes, creeLe: s.saisiLe, mienne, auteur: nom, ecouteeLe: null, ecouteePar: null, faiteLe: null, messages: [],
        faitePar: null, annuleeLe: null, motifAnnulation: null, gardee: true, son: n.audio ? {type: n.type ?? 'audio/webm', contenu: n.audio} : undefined,
      });
      continue;
    }
    const m = /\/api\/soins\/consignes\/(-?\d+)\/(reponse|faite|messages|lue|annuler)$/.exec(s.url);
    const c = m && cartes.find(x => x.id === Number(m[1]));
    if (!m || !c) continue;
    const corps = s.corps as Partial<MessageAEnvoyer> & {comprise?: boolean; commentaire?: string | null; motif?: string};
    const duMedecin = m[2] === 'messages' && !!(s.contexte?.reponse as {duMedecin?: boolean} | undefined)?.duMedecin, texte = corps.texte ?? corps.commentaire ?? null;
    if (duMedecin || m[2] === 'lue') c.messages = (c.messages ?? []).map(x => ({...x, lu: true}));
    if (m[2] !== 'annuler' && (texte || corps.audio)) c.messages = [...(c.messages ?? []), {id: -Date.parse(s.saisiLe), duMedecin, mien: mienne, auteur: nom, texte,
      vocale: !!corps.audio, dureeSecondes: corps.dureeSecondes ?? null, creeLe: s.saisiLe, lu: false, gardee: true,
      son: corps.audio ? {type: corps.type ?? 'audio/webm', contenu: corps.audio} : undefined}];
    if (m[2] === 'lue') continue;
    if (m[2] === 'reponse') Object.assign(c, {etat: corps.comprise ? 'COMPRISE' : 'A_PRECISER', ecouteeLe: s.saisiLe, ecouteePar: nom});
    else if (m[2] === 'faite') Object.assign(c, {etat: 'FAITE', faiteLe: s.saisiLe, faitePar: nom});
    else if (m[2] === 'messages') { if (duMedecin) c.etat = 'A_ECOUTER'; }
    else Object.assign(c, {etat: 'ANNULEE', motifAnnulation: corps.motif ?? null});
    c.gardee = true;
  }
  return cartes;
}
