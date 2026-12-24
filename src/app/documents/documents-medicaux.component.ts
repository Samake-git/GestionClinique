import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ouvrirPdf } from '../prescription/posologie';
import { messageErreur } from '../shared/message-erreur';
import { AuthService } from '../service/auth.service';
import { DocumentMedical, DocumentsMedicauxService, TypeDocument } from '../service/documents-medicaux.service';
import { CalendrierComponent, isoAujourdhui } from '../shared/calendrier.component';
import { ConfirmationService } from '../shared/confirmation.service';
import { ModaleComponent } from '../shared/modale.component';

export interface SujetDocument { patientId: number; nom: string; consultationId?: number | null; }
const TYPES: {cle: TypeDocument; libelle: string; icone: string}[] = [
  {cle: 'CERTIFICAT_MEDICAL', libelle: 'Certificat médical', icone: 'verified'}, {cle: 'ARRET_TRAVAIL', libelle: 'Repos médical', icone: 'hotel'},
  {cle: 'APTITUDE', libelle: 'Aptitude', icone: 'directions_run'}, {cle: 'PRESENCE', libelle: 'Attestation de présence', icone: 'how_to_reg'},
  {cle: 'REFERENCE', libelle: 'Lettre de référence', icone: 'forward_to_inbox'}];

/** Certificats et courriers : le texte est proposé, le médecin le relit, signe et imprime sur l'en-tête de l'établissement. */
@Component({
  selector: 'app-documents-medicaux',
  standalone: true,
  imports: [CalendrierComponent, DatePipe, FormsModule, MatIconModule, ModaleComponent],
  template: `
<app-modale [ouverte]="!!sujet()" titre="Certificats et courriers" [sousTitre]="sujet()?.nom ?? ''" icone="description" largeur="46rem" [occupee]="envoi()" (fermee)="fermee.emit()">
  @if (peutSigner) {
    <form id="form-document" class="ui-grille" (ngSubmit)="creer()">
      <div class="types large" role="radiogroup" aria-label="Type de document">
        @for (t of types; track t.cle) {
          <button type="button" role="radio" [attr.aria-checked]="type() === t.cle" [class.choisi]="type() === t.cle" (click)="choisir(t.cle)"><mat-icon aria-hidden="true">{{ t.icone }}</mat-icon>{{ t.libelle }}</button>
        }
      </div>
      @if (type() === 'ARRET_TRAVAIL') {
        <label class="ui-field">Repos à partir du <app-calendrier mode="champ" [jour]="debut()" (jourChange)="debut.set($event)" libelle="Début du repos" /></label>
        <label class="ui-field">Nombre de jours <input type="number" name="jours" min="1" max="365" step="1" inputmode="numeric" [ngModel]="jours()" (ngModelChange)="jours.set($event)"></label>
      }
      <label class="ui-field large">{{ type() === 'REFERENCE' ? 'À qui s’adresse la lettre ?' : 'Destinataire (facultatif)' }}
        <input name="destinataire" maxlength="200" [ngModel]="destinataire()" (ngModelChange)="destinataire.set($event)"
               [placeholder]="type() === 'REFERENCE' ? 'Ex. Service de cardiologie, CHU du Point G' : 'Ex. employeur, école, administration'"></label>
      <label class="ui-field large">Texte
        <textarea name="texte" rows="7" maxlength="4000" required [ngModel]="texte()" (ngModelChange)="texte.set($event)"></textarea></label>
      <p class="aide large">Relisez et complétez les parties entre crochets. Votre nom et l’en-tête de l’établissement s’ajoutent à l’impression.</p>
    </form>
  }
  @if (erreur()) { <p class="ui-alerte" role="alert">{{ erreur() }}</p> }
  @if (pieces().length || !peutSigner) {
    <section class="deja" aria-label="Documents déjà faits"><h3>Déjà faits</h3>
      <ul>
        @for (d of pieces(); track d.id) {
          <li [class.annule]="d.annule"><span><strong>{{ d.libelle }}</strong><small>{{ d.creeLe | date:'dd/MM/yyyy' }} · {{ d.medecin }}{{ d.jours ? ' · ' + d.jours + ' jour(s)' : '' }}{{ d.annule ? ' · annulé : ' + d.motifAnnulation : '' }}</small></span>
            <span class="table-actions">
              <button type="button" class="ui-button" (click)="imprimer(d.id)"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
              @if (d.lesMiens && !d.annule) { <button type="button" class="ui-button danger" (click)="annuler(d)">Annuler</button> }
            </span></li>
        } @empty { <li class="vide">Aucun certificat ni courrier pour ce patient.</li> }
      </ul>
    </section>
  }
  <ng-container actions>
    <button type="button" class="ui-button" (click)="fermee.emit()" [disabled]="envoi()">Fermer</button>
    @if (peutSigner) { <button type="submit" form="form-document" class="ui-button primary" [disabled]="envoi()"><mat-icon aria-hidden="true">print</mat-icon> {{ envoi() ? 'Préparation…' : 'Signer et imprimer' }}</button> }
  </ng-container>
</app-modale>`,
  styles: [`
    .types { display: flex; flex-wrap: wrap; gap: .45rem; }
    .types button { display: inline-flex; align-items: center; gap: .4rem; min-height: 42px; padding: .4rem .8rem; border: 1px solid var(--line); border-radius: 10px; background: #fff; font: inherit; font-weight: 600; color: var(--ink); cursor: pointer; }
    .types button:hover { border-color: var(--accent); }
    .types button.choisi { background: var(--accent-soft); border-color: var(--accent); }
    .types mat-icon { font-size: 1.2rem; width: 1.2rem; height: 1.2rem; color: var(--accent); }
    .aide { margin: 0; color: var(--muted); font-size: .88rem; }
    .deja { margin-top: 1.2rem; border-top: 1px solid var(--line); padding-top: .8rem; }
    .deja h3 { margin: 0 0 .5rem; font-size: 1rem; }
    .deja ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .deja li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .6rem; }
    .deja li > span:first-child { display: grid; } .deja small, .vide { color: var(--muted); }
    .annule strong { text-decoration: line-through; }
  `],
})
export class DocumentsMedicauxComponent {
  private readonly documents = inject(DocumentsMedicauxService);
  private readonly confirmations = inject(ConfirmationService);
  private readonly auth = inject(AuthService);
  readonly sujet = input<SujetDocument | null>(null);
  readonly fermee = output<void>();
  readonly types = TYPES;
  readonly peutSigner = this.auth.profilCourant()?.roleType?.nom === 'MEDECIN' && this.auth.hasPermission('CONSULTATIONS.CREATE');
  readonly type = signal<TypeDocument>('CERTIFICAT_MEDICAL');
  readonly destinataire = signal('');
  readonly texte = signal('');
  readonly debut = signal(isoAujourdhui());
  readonly jours = signal<number | null>(3);
  readonly pieces = signal<DocumentMedical[]>([]);
  readonly envoi = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      const s = this.sujet();
      untracked(() => {
        if (!s) return;
        this.erreur.set('');
        this.destinataire.set('');
        this.debut.set(isoAujourdhui());
        this.jours.set(3);
        this.texte.set(''); // jamais le texte du patient précédent
        this.choisir('CERTIFICAT_MEDICAL');
        this.charger();
      });
    });
  }

  choisir(type: TypeDocument): void {
    const ancien = this.texteType(this.type());
    // Un texte déjà retouché par le médecin n'est jamais remplacé.
    if (!this.texte().trim() || this.texte() === ancien || type === this.type()) this.texte.set(this.texteType(type));
    this.type.set(type);
  }

  creer(): void {
    const s = this.sujet();
    if (!s || this.envoi()) return;
    if (!this.texte().trim()) { this.erreur.set('Écrivez le texte du document.'); return; }
    if (/\[[^\]]*\]/.test(this.texte())) { this.erreur.set('Complétez ou effacez les parties entre crochets.'); return; }
    const repos = this.type() === 'ARRET_TRAVAIL';
    this.erreur.set('');
    this.envoi.set(true);
    this.documents.creer({type: this.type(), patientId: s.patientId, consultationId: s.consultationId ?? null, destinataire: this.destinataire().trim() || null,
      texte: this.texte().trim(), debut: repos ? this.debut() : null, jours: repos ? this.jours() : null}).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: d => { this.charger(); this.imprimer(d.id); this.texte.set(this.texteType(this.type())); },
      error: e => this.erreur.set(messageErreur(e, 'Le document n’a pas pu être enregistré.')),
    });
  }

  imprimer(id: number): void {
    this.documents.pdf(id).subscribe({next: pdf => ouvrirPdf(pdf, 'document.pdf'), error: () => this.erreur.set('Le document est enregistré, mais son impression a échoué. Réessayez avec « Imprimer ».')});
  }

  annuler(d: DocumentMedical): void {
    this.confirmations.motif({titre: `Annuler ce document ?`, texte: `${d.libelle} du ${new Date(d.creeLe).toLocaleDateString('fr-FR')}. Il reste visible, marqué « annulé ».`,
      motif: 'Pourquoi ?', bouton: 'Annuler le document', danger: true}).subscribe(motif => {
      if (motif) this.documents.annuler(d.id, motif).subscribe({next: () => this.charger(), error: e => this.erreur.set(messageErreur(e, 'Annulation impossible.'))});
    });
  }

  private charger(): void {
    const s = this.sujet();
    this.pieces.set([]);
    if (s) this.documents.duPatient(s.patientId).subscribe({next: l => this.pieces.set(l), error: e => this.erreur.set(messageErreur(e, 'Les documents précédents n’ont pas pu être chargés.'))});
  }

  private texteType(type: TypeDocument): string {
    const nom = this.sujet()?.nom ?? '';
    switch (type) {
      case 'CERTIFICAT_MEDICAL': return `Je soussigné(e), certifie avoir examiné ce jour ${nom}, et avoir constaté : [constatations].\n\nCertificat établi à la demande de l’intéressé(e) et remis en main propre pour servir et valoir ce que de droit.`;
      case 'ARRET_TRAVAIL': return `Je soussigné(e), certifie avoir examiné ce jour ${nom}, dont l’état de santé nécessite un repos médical pour la durée indiquée ci-dessus, sauf complication.`;
      case 'APTITUDE': return `Je soussigné(e), certifie avoir examiné ce jour ${nom} et n’avoir constaté, à la date de cet examen, aucun signe contre-indiquant [activité, sport ou poste].`;
      case 'PRESENCE': return `Je soussigné(e), atteste que ${nom} s’est présenté(e) ce jour en consultation dans notre établissement.\n\nAttestation remise à l’intéressé(e) pour servir et valoir ce que de droit.`;
      case 'REFERENCE': return `Cher confrère, chère consœur,\n\nJe vous adresse ${nom} pour [avis ou prise en charge demandée].\n\nHistoire et examen : [résumé].\n\nTraitement en cours : [traitement].\n\nJe vous remercie de l’attention que vous porterez à ce patient.`;
    }
  }
}
