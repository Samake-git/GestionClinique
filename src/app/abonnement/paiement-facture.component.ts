import { Component, ElementRef, inject, input, OnDestroy, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ApiAbonnement } from './api-abonnement.service';
import {
  APPARENCE_MOYEN, DeclarationPaiement, fcfa, FactureResume, messageErreur, MoyenPaiementKeneyaso, taille,
} from './abonnement.models';

type Etape = 'moyen' | 'procedure' | 'justificatif' | 'envoye';

/**
 * Parcours de paiement d'une facture : la structure choisit un moyen Keneyaso, suit la procédure,
 * puis déclare son paiement (référence + justificatif). Keneyaso vérifie l'encaissement et valide.
 */
@Component({
  selector: 'app-paiement-facture',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  template: `
    <dialog #dialogue class="parcours" (cancel)="$event.preventDefault(); fermer()" aria-labelledby="titre-parcours">
      @if (facture(); as f) {
        <header class="bandeau">
          <button type="button" class="fermer" (click)="fermer()" aria-label="Fermer"><mat-icon aria-hidden="true">close</mat-icon></button>
          <span class="sur-titre">Facture {{ f.numero }}</span>
          <h2 id="titre-parcours">{{ fcfa(f.montantTtc) }}</h2>
          <span class="echeance"><mat-icon aria-hidden="true">event</mat-icon>À régler avant le {{ date(f.dateEcheance) }}</span>
          @if (etape() !== 'envoye') {
            <ol class="etapes" aria-label="Étapes du paiement">
              @for (e of etapes; track e.cle; let i = $index) {
                <li [class.faite]="rang() > i" [class.active]="rang() === i">
                  <span class="pastille">@if (rang() > i) { <mat-icon aria-hidden="true">check</mat-icon> } @else { {{ i + 1 }} }</span>{{ e.libelle }}
                </li>
              }
            </ol>
          }
        </header>

        <div class="corps">
          @switch (etape()) {
            @case ('moyen') {
              <h3>Comment souhaitez-vous payer ?</h3>
              @if (chargement()) { <p class="discret">Chargement des moyens de paiement…</p> }
              @else if (!moyens().length) {
                <div class="vide"><mat-icon aria-hidden="true">info</mat-icon>
                  <p>Keneyaso n’a pas encore publié ses moyens de paiement. Contactez-nous pour régler cette facture.</p></div>
              }
              <div class="moyens">
                @for (m of moyens(); track m.id) {
                  <button type="button" class="moyen" [style.--teinte]="apparence(m).teinte" [style.--fond]="apparence(m).fond"
                    (click)="choisir(m)">
                    <span class="logo"><mat-icon aria-hidden="true">{{ apparence(m).icone }}</mat-icon></span>
                    <span class="texte"><strong>{{ m.libelle }}</strong><small>{{ m.titulaire || 'Keneyaso' }}</small></span>
                    <mat-icon class="fleche" aria-hidden="true">chevron_right</mat-icon>
                  </button>
                }
              </div>
              @if (paiementEnLigne()) {
                <button type="button" class="en-ligne" (click)="enLigne.emit(f); fermer()">
                  <mat-icon aria-hidden="true">bolt</mat-icon>
                  <span><strong>Payer en ligne, validation instantanée</strong><small>Orange Money ou Moov Money depuis votre téléphone</small></span>
                </button>
              }
            }

            @case ('procedure') {
              @if (moyen(); as m) {
                <div class="moyen-choisi" [style.--teinte]="apparence(m).teinte" [style.--fond]="apparence(m).fond">
                  <span class="logo"><mat-icon aria-hidden="true">{{ apparence(m).icone }}</mat-icon></span>
                  <div><small>Vous payez par</small><strong>{{ m.libelle }}</strong></div>
                  <button type="button" class="lien" (click)="etape.set('moyen')">Changer</button>
                </div>
                <div class="coordonnees">
                  <div class="ligne">
                    <span>Montant exact</span><strong>{{ fcfa(f.montantTtc) }}</strong>
                    <button type="button" class="copier" (click)="copier(''+f.montantTtc, 'montant')" [attr.aria-label]="'Copier le montant'">
                      <mat-icon aria-hidden="true">{{ copie() === 'montant' ? 'check' : 'content_copy' }}</mat-icon></button>
                  </div>
                  @if (m.numero) {
                    <div class="ligne">
                      <span>{{ estMobile(m) ? 'Numéro' : 'Compte' }}</span><strong class="numero">{{ m.numero }}</strong>
                      <button type="button" class="copier" (click)="copier(m.numero, 'numero')" aria-label="Copier le numéro">
                        <mat-icon aria-hidden="true">{{ copie() === 'numero' ? 'check' : 'content_copy' }}</mat-icon></button>
                    </div>
                  }
                  @if (m.titulaire) { <div class="ligne"><span>Bénéficiaire</span><strong>{{ m.titulaire }}</strong></div> }
                  <div class="ligne">
                    <span>Motif à indiquer</span><strong>{{ f.numero }}</strong>
                    <button type="button" class="copier" (click)="copier(f.numero, 'motif')" aria-label="Copier le numéro de facture">
                      <mat-icon aria-hidden="true">{{ copie() === 'motif' ? 'check' : 'content_copy' }}</mat-icon></button>
                  </div>
                </div>
                <h3>Procédure</h3>
                <ol class="procedure">
                  @for (pas of etapesProcedure(m); track $index) { <li><span>{{ $index + 1 }}</span><p>{{ pas }}</p></li> }
                  <li><span>{{ etapesProcedure(m).length + 1 }}</span><p>Conservez le reçu ou faites une capture d’écran de la confirmation.</p></li>
                </ol>
                <button type="button" class="principal" (click)="etape.set('justificatif')">
                  J’ai payé, joindre le justificatif<mat-icon aria-hidden="true">arrow_forward</mat-icon></button>
              }
            }

            @case ('justificatif') {
              <form (ngSubmit)="envoyer()" #form="ngForm" class="declaration">
                <label class="champ">Référence du paiement
                  <input name="reference" [(ngModel)]="reference" required maxlength="120" autocomplete="off"
                    [placeholder]="estMobile(moyen()) ? 'Ex. identifiant de la transaction reçu par SMS' : 'Ex. numéro du virement ou du reçu'">
                </label>
                <div class="champ">Justificatif
                  @if (!fichier()) {
                    <label class="depot" [class.survol]="survol()" (dragover)="$event.preventDefault(); survol.set(true)"
                      (dragleave)="survol.set(false)" (drop)="deposer($event)">
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="selectionner($event)">
                      <span class="icone-depot"><mat-icon aria-hidden="true">cloud_upload</mat-icon></span>
                      <strong>Glissez votre reçu ici ou <u>parcourez</u></strong>
                      <small>Photo (JPEG, PNG, WebP) ou PDF, 5 Mo maximum</small>
                    </label>
                  } @else {
                    <div class="apercu">
                      @if (apercu()) { <img [src]="apercu()" alt="Aperçu du justificatif"> }
                      @else { <span class="pdf"><mat-icon aria-hidden="true">picture_as_pdf</mat-icon></span> }
                      <div><strong>{{ fichier()!.name }}</strong><small>{{ taille(fichier()!.size) }}</small></div>
                      <button type="button" class="copier" (click)="retirer()" aria-label="Retirer le fichier"><mat-icon aria-hidden="true">delete</mat-icon></button>
                    </div>
                  }
                </div>
                <label class="champ"><span>Commentaire <small>· facultatif</small></span>
                  <textarea name="commentaire" [(ngModel)]="commentaire" maxlength="500" rows="2" placeholder="Une précision pour l’équipe Keneyaso"></textarea>
                </label>
                @if (erreur()) { <p class="erreur" role="alert"><mat-icon aria-hidden="true">error</mat-icon>{{ erreur() }}</p> }
                <div class="actions">
                  <button type="button" class="secondaire" (click)="etape.set('procedure')"><mat-icon aria-hidden="true">arrow_back</mat-icon>Retour</button>
                  <button type="submit" class="principal" [disabled]="form.invalid || !fichier() || envoi()">
                    {{ envoi() ? 'Envoi…' : 'Envoyer pour vérification' }}</button>
                </div>
              </form>
            }

            @case ('envoye') {
              <div class="succes">
                <span class="cercle"><mat-icon aria-hidden="true">verified</mat-icon></span>
                <h3>Paiement déclaré</h3>
                <p>L’équipe Keneyaso vérifie la réception de <strong>{{ fcfa(f.montantTtc) }}</strong> (référence
                  <strong>{{ declaration()?.reference }}</strong>). La facture sera marquée réglée dès la validation, et vous serez prévenu par e-mail.</p>
                <button type="button" class="principal" (click)="fermer()">Terminé</button>
              </div>
            }
          }
        </div>
      }
    </dialog>
  `,
  styles: [`
    .parcours { width: min(36rem, 94vw); max-height: 92vh; padding: 0; border: 0; border-radius: 22px; overflow: hidden auto;
      box-shadow: 0 30px 80px #0b2b2955, 0 2px 6px #0b2b2922; background: #fbfdfc; color: var(--ink); }
    .parcours[open] { animation: entree .22s ease-out; }
    .parcours::backdrop { background: #0b2422a8; backdrop-filter: blur(3px); }
    @keyframes entree { from { opacity: 0; transform: translateY(14px) scale(.98); } }
    .bandeau { position: relative; display: grid; gap: .35rem; padding: 1.5rem 1.6rem 1.2rem; color: #fff;
      background: radial-gradient(circle at 90% 0%, #2f8a7a 0, transparent 55%), linear-gradient(150deg, #0f4a45, #0a2f2c); }
    .bandeau h2 { margin: 0; color: #fff; font: 750 2.1rem/1.05 var(--title-font); letter-spacing: -.03em; }
    .sur-titre { color: #a9d8cc; font-size: .8rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .echeance { display: inline-flex; align-items: center; gap: .35rem; color: #cfe7e1; font-size: .88rem; }
    .echeance mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .fermer { position: absolute; top: .9rem; right: .9rem; display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border: 0;
      border-radius: 50%; background: #ffffff1a; color: #fff; cursor: pointer; }
    .fermer:hover { background: #ffffff33; }
    .etapes { list-style: none; display: flex; gap: .4rem; margin: .9rem 0 0; padding: 0; }
    .etapes li { flex: 1; display: flex; align-items: center; gap: .45rem; padding: .45rem .55rem; border-radius: 10px; background: #ffffff12;
      color: #b6d6cf; font-size: .78rem; font-weight: 700; }
    .etapes li.active { background: #fff; color: #0f4a45; }
    .etapes li.faite { color: #fff; }
    .pastille { display: grid; place-items: center; flex: none; width: 1.35rem; height: 1.35rem; border-radius: 50%; background: #ffffff26; font-size: .72rem; }
    .etapes li.active .pastille { background: #0f4a45; color: #fff; }
    .etapes li.faite .pastille { background: #3fbf98; }
    .pastille mat-icon { font-size: .9rem; width: .9rem; height: .9rem; }
    .corps { display: grid; gap: 1rem; padding: 1.4rem 1.6rem 1.6rem; }
    h3 { margin: 0; font: 700 1.05rem/1.3 var(--title-font); }
    .discret { margin: 0; color: var(--muted); }
    .vide { display: flex; gap: .6rem; padding: .9rem 1rem; border-radius: 12px; background: #fff6e6; color: #6b4300; }
    .vide p { margin: 0; }
    .moyens { display: grid; gap: .6rem; }
    .moyen { display: flex; align-items: center; gap: .9rem; width: 100%; padding: .85rem 1rem; border: 1px solid #dbe5e2; border-radius: 14px;
      background: #fff; text-align: left; font: inherit; color: inherit; cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .15s; }
    .moyen:hover { border-color: var(--teinte); box-shadow: 0 6px 18px #0f2b2a14; transform: translateY(-1px); }
    .logo { display: grid; place-items: center; flex: none; width: 2.8rem; height: 2.8rem; border-radius: 12px; background: var(--fond); color: var(--teinte); }
    .texte { display: grid; flex: 1; gap: .1rem; }
    .texte small, .moyen-choisi small { color: var(--muted); }
    .fleche { color: #94a8a4; }
    .en-ligne { display: flex; align-items: center; gap: .8rem; padding: .8rem 1rem; border: 1px dashed #9fc9bd; border-radius: 14px; background: #f1faf6;
      text-align: left; font: inherit; color: #134a42; cursor: pointer; }
    .en-ligne span { display: grid; } .en-ligne small { color: #3f6b62; }
    .moyen-choisi { display: flex; align-items: center; gap: .8rem; padding: .7rem .9rem; border-radius: 14px; background: var(--fond); }
    .moyen-choisi div { display: grid; flex: 1; }
    .lien { border: 0; background: none; color: var(--teinte); font: inherit; font-weight: 700; cursor: pointer; }
    .coordonnees { display: grid; border: 1px solid #dbe5e2; border-radius: 14px; background: #fff; overflow: hidden; }
    .ligne { display: grid; grid-template-columns: 8.5rem 1fr auto; align-items: center; gap: .6rem; padding: .7rem .9rem; border-top: 1px solid #edf2f1; }
    .ligne:first-child { border-top: 0; }
    .ligne span { color: var(--muted); font-size: .86rem; }
    .ligne strong { font-size: 1rem; overflow-wrap: anywhere; }
    .numero { font-variant-numeric: tabular-nums; letter-spacing: .03em; }
    .copier { display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border: 0; border-radius: 9px; background: #eef4f2; color: #355f58; cursor: pointer; }
    .copier:hover { background: #dcebe6; }
    .copier mat-icon { font-size: 1.05rem; width: 1.05rem; height: 1.05rem; }
    .procedure { list-style: none; margin: 0; padding: 0; display: grid; gap: .55rem; }
    .procedure li { display: flex; gap: .75rem; align-items: flex-start; }
    .procedure span { display: grid; place-items: center; flex: none; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--accent-soft);
      color: var(--accent); font-weight: 800; font-size: .8rem; }
    .procedure p { margin: .1rem 0 0; line-height: 1.45; }
    .principal { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; min-height: 48px; padding: 0 1.2rem; border: 0;
      border-radius: 12px; background: linear-gradient(180deg, #0b7468, #09665c); color: #fff; font: inherit; font-weight: 750; cursor: pointer;
      box-shadow: 0 8px 20px #09665c38; }
    .principal:disabled { opacity: .5; cursor: default; box-shadow: none; }
    .secondaire { display: inline-flex; align-items: center; gap: .35rem; min-height: 48px; padding: 0 1rem; border: 1px solid #c8d6d3; border-radius: 12px;
      background: #fff; color: var(--ink); font: inherit; font-weight: 650; cursor: pointer; }
    .declaration { display: grid; gap: 1rem; }
    .champ { display: grid; gap: .4rem; font-weight: 650; font-size: .9rem; }
    .champ small { color: var(--muted); font-weight: 500; }
    .champ input, .champ textarea { padding: .75rem .85rem; border: 1px solid #c3d2cf; border-radius: 11px; font: inherit; font-weight: 500; background: #fff; resize: vertical; }
    .champ input:focus, .champ textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 4px #09665c22; }
    .depot { position: relative; display: grid; justify-items: center; gap: .3rem; padding: 1.5rem 1rem; border: 2px dashed #b9cec9; border-radius: 16px;
      background: #f6faf9; text-align: center; cursor: pointer; transition: border-color .15s, background .15s; }
    .depot:hover, .depot.survol { border-color: var(--accent); background: #eef8f4; }
    .depot input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .depot small { color: var(--muted); font-weight: 500; }
    .icone-depot { display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%; background: #fff; color: var(--accent); box-shadow: 0 4px 12px #0f2b2a14; }
    .apercu { display: flex; align-items: center; gap: .8rem; padding: .6rem; border: 1px solid #dbe5e2; border-radius: 14px; background: #fff; }
    .apercu img { width: 4.2rem; height: 4.2rem; object-fit: cover; border-radius: 10px; }
    .apercu div { display: grid; flex: 1; min-width: 0; } .apercu strong { overflow-wrap: anywhere; } .apercu small { color: var(--muted); }
    .pdf { display: grid; place-items: center; width: 4.2rem; height: 4.2rem; border-radius: 10px; background: #fdecee; color: #b42335; }
    .erreur { display: flex; gap: .5rem; margin: 0; padding: .7rem .9rem; border-radius: 10px; background: #fdecee; color: #8d2232; font-weight: 600; }
    .actions { display: flex; justify-content: space-between; gap: .6rem; }
    .actions .principal { flex: 1; }
    .succes { display: grid; justify-items: center; gap: .7rem; padding: .5rem 0; text-align: center; }
    .succes p { margin: 0; color: var(--muted); line-height: 1.55; }
    .cercle { display: grid; place-items: center; width: 4.4rem; height: 4.4rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent);
      box-shadow: 0 0 0 10px #e2f4ef80; animation: pop .35s ease-out; }
    .cercle mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; }
    @keyframes pop { from { transform: scale(.6); opacity: 0; } }
    @media (max-width: 520px) { .ligne { grid-template-columns: 1fr auto; } .ligne span { grid-column: 1 / -1; } .etapes li { font-size: 0; gap: 0; justify-content: center; } }
    @media (prefers-reduced-motion: reduce) { .parcours[open], .cercle { animation: none; } }
  `],
})
export class PaiementFactureComponent implements OnDestroy {
  private readonly http = inject(ApiAbonnement);
  private readonly dialogue = viewChild<ElementRef<HTMLDialogElement>>('dialogue');
  readonly paiementEnLigne = input(false);
  readonly termine = output<boolean>();
  readonly enLigne = output<FactureResume>();
  readonly fcfa = fcfa;
  readonly taille = taille;
  readonly etapes = [{cle: 'moyen', libelle: 'Moyen'}, {cle: 'procedure', libelle: 'Procédure'}, {cle: 'justificatif', libelle: 'Justificatif'}];

  readonly facture = signal<FactureResume | null>(null);
  readonly etape = signal<Etape>('moyen');
  readonly moyens = signal<MoyenPaiementKeneyaso[]>([]);
  readonly moyen = signal<MoyenPaiementKeneyaso | null>(null);
  readonly chargement = signal(false);
  readonly fichier = signal<File | null>(null);
  readonly apercu = signal<string | null>(null);
  readonly survol = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly copie = signal('');
  readonly declaration = signal<DeclarationPaiement | null>(null);
  reference = '';
  commentaire = '';
  private envoyee = false;

  rang(): number { return {moyen: 0, procedure: 1, justificatif: 2, envoye: 3}[this.etape()]; }

  ouvrir(facture: FactureResume): void {
    this.facture.set(facture);
    this.etape.set('moyen');
    this.moyen.set(null);
    this.reference = '';
    this.commentaire = '';
    this.retirer();
    this.erreur.set('');
    this.envoyee = false;
    this.chargement.set(true);
    this.http.get<MoyenPaiementKeneyaso[]>('/api/abonnement/moyens-paiement').pipe(finalize(() => this.chargement.set(false)))
      .subscribe({next: m => this.moyens.set(m), error: e => this.erreur.set(messageErreur(e, 'Moyens de paiement indisponibles.'))});
    this.dialogue()?.nativeElement.showModal();
  }

  fermer(): void {
    if (this.envoi()) return;
    this.dialogue()?.nativeElement.close();
    this.retirer();
    this.termine.emit(this.envoyee);
  }

  apparence(m: MoyenPaiementKeneyaso | null) { return APPARENCE_MOYEN[m?.type ?? 'VIREMENT']; }
  estMobile(m: MoyenPaiementKeneyaso | null): boolean { return m?.type === 'ORANGE_MONEY' || m?.type === 'MOOV_MONEY'; }
  etapesProcedure(m: MoyenPaiementKeneyaso): string[] {
    return m.instructions.split(/\r?\n/).map(l => l.replace(/^\s*(\d+[.)-]|[-•*])\s*/, '').trim()).filter(Boolean);
  }
  choisir(m: MoyenPaiementKeneyaso): void { this.moyen.set(m); this.etape.set('procedure'); }

  copier(texte: string, cle: string): void {
    void navigator.clipboard?.writeText(texte).then(() => {
      this.copie.set(cle);
      setTimeout(() => this.copie.set(''), 1600);
    });
  }

  selectionner(evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    this.prendre(champ.files?.[0] ?? null);
    champ.value = '';
  }

  deposer(evenement: DragEvent): void {
    evenement.preventDefault();
    this.survol.set(false);
    this.prendre(evenement.dataTransfer?.files?.[0] ?? null);
  }

  private prendre(fichier: File | null): void {
    this.erreur.set('');
    if (!fichier) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(fichier.type)) {
      this.erreur.set('Format non accepté : envoyez une photo (JPEG, PNG, WebP) ou un PDF.');
      return;
    }
    if (fichier.size > 5 * 1024 * 1024) { this.erreur.set('Fichier trop lourd : 5 Mo maximum.'); return; }
    this.retirer();
    this.fichier.set(fichier);
    if (fichier.type.startsWith('image/')) this.apercu.set(URL.createObjectURL(fichier));
  }

  retirer(): void {
    const url = this.apercu();
    if (url) URL.revokeObjectURL(url);
    this.apercu.set(null);
    this.fichier.set(null);
  }

  envoyer(): void {
    const f = this.facture(), m = this.moyen(), fichier = this.fichier();
    if (!f || !m || !fichier || this.envoi()) return;
    const donnees = new FormData();
    donnees.append('moyenId', String(m.id));
    donnees.append('reference', this.reference.trim());
    if (this.commentaire.trim()) donnees.append('commentaire', this.commentaire.trim());
    donnees.append('justificatif', fichier, fichier.name);
    this.envoi.set(true);
    this.erreur.set('');
    this.http.post<DeclarationPaiement>(`/api/abonnement/factures/${f.id}/declarations`, donnees)
      .pipe(finalize(() => this.envoi.set(false))).subscribe({
        next: d => { this.declaration.set(d); this.envoyee = true; this.etape.set('envoye'); },
        error: e => this.erreur.set(messageErreur(e, 'Envoi impossible. Réessayez.')),
      });
  }

  date(valeur: string): string {
    const [a, mo, j] = valeur.slice(0, 10).split('-');
    return `${j}/${mo}/${a}`;
  }

  ngOnDestroy(): void { this.retirer(); }
}
