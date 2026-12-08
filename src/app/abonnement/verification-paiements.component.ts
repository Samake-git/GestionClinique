import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, OnDestroy, OnInit, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { ApiAbonnement } from './api-abonnement.service';
import {
  APPARENCE_MOYEN, DeclarationPaiement, fcfa, LIBELLES_MOYEN, messageErreur, MoyenPaiement, MoyenPaiementKeneyaso,
  StatutDeclaration, taille,
} from './abonnement.models';

/**
 * Côté Keneyaso : paiements déclarés par les structures (référence + justificatif) à vérifier puis valider ou refuser,
 * et moyens de paiement publiés aux structures avec leur procédure.
 */
@Component({
  selector: 'app-verification-paiements',
  standalone: true,
  imports: [DatePipe, FormsModule, MatIconModule],
  template: `
    <section class="ui-panel verification" aria-labelledby="titre-verification">
      <div class="entete">
        <div>
          <h2 id="titre-verification">Paiements déclarés
            @if (aVerifier()) { <span class="compteur">{{ aVerifier() }} à vérifier</span> }</h2>
          <p>Vérifiez que l’argent est bien arrivé sur le compte indiqué, puis validez : la facture est réglée et l’abonnement mis à jour.</p>
        </div>
        <div class="filtres" role="tablist" aria-label="Filtrer les déclarations">
          @for (f of filtres; track f.valeur) {
            <button type="button" role="tab" [attr.aria-selected]="filtre() === f.valeur" [class.actif]="filtre() === f.valeur"
              (click)="filtrer(f.valeur)">{{ f.libelle }}</button>
          }
        </div>
      </div>

      @if (erreur()) { <p class="notice ko" role="alert">{{ erreur() }}</p> }
      @if (chargement()) { <p class="muted" role="status">Chargement…</p> }
      @else if (!declarations().length) {
        <div class="vide"><span><mat-icon aria-hidden="true">task_alt</mat-icon></span>
          <p>{{ filtre() === 'A_VERIFIER' ? 'Aucun paiement en attente de vérification. Tout est à jour.' : 'Aucune déclaration.' }}</p></div>
      }
      <div class="cartes">
        @for (d of declarations(); track d.id) {
          <article class="declaration" [class.validee]="d.statut === 'VALIDEE'" [class.refusee]="d.statut === 'REFUSEE'">
            <button type="button" class="vignette" (click)="voir(d)" [attr.aria-label]="'Voir le justificatif ' + d.justificatifNom">
              @if (vignettes()[d.id]; as url) { <img [src]="url" alt=""> }
              @else if (d.justificatifType === 'application/pdf') { <span class="pdf"><mat-icon aria-hidden="true">picture_as_pdf</mat-icon>PDF</span> }
              @else { <span class="pdf"><mat-icon aria-hidden="true">image</mat-icon></span> }
              <span class="loupe"><mat-icon aria-hidden="true">zoom_in</mat-icon></span>
            </button>
            <div class="infos">
              <div class="haut">
                <div><strong class="structure">{{ d.structureNom || 'Structure nº ' + d.structureId }}</strong>
                  <small>Facture {{ d.factureNumero }} · déclaré le {{ d.declareLe | date:'dd/MM/yyyy à HH:mm' }}</small></div>
                <strong class="montant">{{ fcfa(d.montant) }}</strong>
              </div>
              <dl>
                <div><dt>Moyen</dt><dd><span class="puce" [style.--teinte]="apparence(d.moyenType).teinte" [style.--fond]="apparence(d.moyenType).fond">
                  <mat-icon aria-hidden="true">{{ apparence(d.moyenType).icone }}</mat-icon>{{ d.moyenLibelle }}</span></dd></div>
                <div><dt>Référence</dt><dd class="reference">{{ d.reference }}</dd></div>
                <div><dt>Par</dt><dd>{{ d.declarePar }}</dd></div>
                <div><dt>Justificatif</dt><dd>{{ d.justificatifNom }} · {{ taille(d.justificatifTaille) }}</dd></div>
              </dl>
              @if (d.commentaire) { <p class="commentaire"><mat-icon aria-hidden="true">chat_bubble_outline</mat-icon>{{ d.commentaire }}</p> }

              @switch (d.statut) {
                @case ('A_VERIFIER') {
                  @if (refus() === d.id) {
                    <form class="refus" (ngSubmit)="refuser(d)">
                      <label>Motif communiqué à la structure
                        <input name="motif" [(ngModel)]="motif" required maxlength="300" placeholder="Ex. montant non reçu sur le compte"></label>
                      <div class="boutons">
                        <button type="button" class="ui-button" (click)="refus.set(null)">Annuler</button>
                        <button type="submit" class="ui-button danger" [disabled]="!motif.trim() || occupe() === d.id">Confirmer le refus</button>
                      </div>
                    </form>
                  } @else {
                    <div class="boutons">
                      <button type="button" class="ui-button" (click)="refus.set(d.id); motif = ''" [disabled]="occupe() === d.id">
                        <mat-icon aria-hidden="true">block</mat-icon>Refuser</button>
                      <button type="button" class="ui-button valider" (click)="valider(d)" [disabled]="occupe() === d.id">
                        <mat-icon aria-hidden="true">verified</mat-icon>{{ occupe() === d.id ? 'Validation…' : 'Argent reçu, valider' }}</button>
                    </div>
                  }
                }
                @case ('VALIDEE') { <p class="verdict ok"><mat-icon aria-hidden="true">check_circle</mat-icon>Validé le {{ d.verifieLe | date:'dd/MM/yyyy' }} par {{ d.verifiePar }}</p> }
                @case ('REFUSEE') { <p class="verdict ko"><mat-icon aria-hidden="true">cancel</mat-icon>Refusé le {{ d.verifieLe | date:'dd/MM/yyyy' }} : {{ d.motifRefus }}</p> }
              }
            </div>
          </article>
        }
      </div>
    </section>

    <section class="ui-panel moyens" aria-labelledby="titre-moyens">
      <div class="entete">
        <div><h2 id="titre-moyens">Moyens de paiement proposés aux structures</h2>
          <p>Ce que les structures voient au moment de payer : le compte à créditer et la procédure, étape par étape.</p></div>
        <button type="button" class="ui-button primary" (click)="editer(null)"><mat-icon aria-hidden="true">add</mat-icon>Ajouter un moyen</button>
      </div>
      @if (!moyens().length) {
        <div class="vide"><span><mat-icon aria-hidden="true">account_balance_wallet</mat-icon></span>
          <p>Aucun moyen publié : les structures ne peuvent pas encore déclarer de paiement. Ajoutez votre numéro Orange Money, votre compte bancaire…</p></div>
      }
      <div class="grille-moyens">
        @for (m of moyens(); track m.id) {
          <article class="moyen" [class.inactif]="!m.actif" [style.--teinte]="apparence(m.type).teinte" [style.--fond]="apparence(m.type).fond">
            <div class="moyen-haut">
              <span class="logo"><mat-icon aria-hidden="true">{{ apparence(m.type).icone }}</mat-icon></span>
              <div><strong>{{ m.libelle }}</strong><small>{{ libelles[m.type] }}</small></div>
              <span class="etat">{{ m.actif ? 'Visible' : 'Masqué' }}</span>
            </div>
            @if (m.numero) { <p class="numero">{{ m.numero }}</p> }
            @if (m.titulaire) { <p class="titulaire">{{ m.titulaire }}</p> }
            <p class="etapes">{{ nombreEtapes(m) }} étape(s) de procédure</p>
            <button type="button" class="ui-button" (click)="editer(m)"><mat-icon aria-hidden="true">edit</mat-icon>Modifier</button>
          </article>
        }
      </div>
    </section>

    <dialog #editeur class="editeur" (cancel)="$event.preventDefault(); fermerEditeur()" aria-labelledby="titre-editeur">
      @if (brouillon; as b) {
        <form (ngSubmit)="enregistrer()" #form="ngForm">
          <header [style.--teinte]="apparence(b.type).teinte" [style.--fond]="apparence(b.type).fond">
            <span class="logo"><mat-icon aria-hidden="true">{{ apparence(b.type).icone }}</mat-icon></span>
            <h2 id="titre-editeur">{{ b.id ? 'Modifier le moyen de paiement' : 'Nouveau moyen de paiement' }}</h2>
          </header>
          <div class="types" role="radiogroup" aria-label="Type">
            @for (t of types; track t) {
              <button type="button" role="radio" [attr.aria-checked]="b.type === t" [class.choisi]="b.type === t"
                [style.--teinte]="apparence(t).teinte" [style.--fond]="apparence(t).fond" (click)="choisirType(t)">
                <mat-icon aria-hidden="true">{{ apparence(t).icone }}</mat-icon>{{ libelles[t] }}</button>
            }
          </div>
          <div class="deux">
            <label class="ui-field">Nom affiché<input name="libelle" [(ngModel)]="b.libelle" required maxlength="80"></label>
            <label class="ui-field">Ordre d’affichage<input name="ordre" type="number" min="0" [(ngModel)]="b.ordre"></label>
          </div>
          <div class="deux">
            <label class="ui-field">{{ b.type === 'VIREMENT' ? 'IBAN / numéro de compte' : b.type === 'ESPECES' ? 'Adresse du guichet' : 'Numéro marchand' }}
              <input name="numero" [(ngModel)]="b.numero" maxlength="120"></label>
            <label class="ui-field">Titulaire / bénéficiaire<input name="titulaire" [(ngModel)]="b.titulaire" maxlength="120"></label>
          </div>
          <label class="ui-field">Procédure (une étape par ligne)
            <textarea name="instructions" [(ngModel)]="b.instructions" required maxlength="2000" rows="6"></textarea></label>
          <label class="interrupteur"><input type="checkbox" name="actif" [(ngModel)]="b.actif">
            <span></span>Visible par les structures</label>
          @if (erreurEditeur()) { <p class="notice ko" role="alert">{{ erreurEditeur() }}</p> }
          <div class="boutons">
            <button type="button" class="ui-button" (click)="fermerEditeur()">Annuler</button>
            <button type="submit" class="ui-button primary" [disabled]="form.invalid || enregistrement()">
              {{ enregistrement() ? 'Enregistrement…' : 'Enregistrer' }}</button>
          </div>
        </form>
      }
    </dialog>

    <dialog #visionneuse class="visionneuse" (click)="visionneuseEl()?.nativeElement?.close()" aria-label="Justificatif">
      @if (apercu(); as url) { <img [src]="url" alt="Justificatif de paiement"> }
      <button type="button" class="fermer" aria-label="Fermer"><mat-icon aria-hidden="true">close</mat-icon></button>
    </dialog>
  `,
  styles: [`
    :host { display: contents; }
    .entete { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
    h2 { display: flex; align-items: center; gap: .6rem; margin: 0; font: 700 1.25rem/1.2 var(--title-font); }
    .entete p { margin: .3rem 0 0; max-width: 64ch; color: var(--muted); }
    .compteur { padding: .2rem .6rem; border-radius: 99px; background: #fff1d6; color: #8a5300; font: 800 .78rem/1.3 var(--body-font, inherit); }
    .filtres { display: inline-flex; padding: .25rem; border-radius: 12px; background: #eef3f2; }
    .filtres button { border: 0; padding: .45rem .8rem; border-radius: 9px; background: none; color: var(--muted); font: inherit; font-weight: 700; font-size: .86rem; cursor: pointer; }
    .filtres button.actif { background: #fff; color: var(--ink); box-shadow: 0 1px 4px #0f2b2a1f; }
    .vide { display: flex; align-items: center; gap: .9rem; padding: 1.1rem 1.2rem; border: 1px dashed var(--line); border-radius: 14px; background: #f8fbfa; }
    .vide span { display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 50%; background: var(--accent-soft); color: var(--accent); }
    .vide p { margin: 0; color: var(--muted); }
    .cartes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 30rem), 1fr)); gap: 1rem; }
    .declaration { display: grid; grid-template-columns: 7.5rem 1fr; gap: 1rem; padding: 1rem; border: 1px solid var(--line); border-left: 4px solid #e6a23c;
      border-radius: 16px; background: #fff; box-shadow: 0 4px 16px #0f2b2a0d; }
    .declaration.validee { border-left-color: #1f9d6f; }
    .declaration.refusee { border-left-color: #c2394c; }
    .vignette { position: relative; align-self: start; height: 9.5rem; padding: 0; border: 1px solid var(--line); border-radius: 12px; overflow: hidden;
      background: #f2f6f5; cursor: zoom-in; }
    .vignette img { width: 100%; height: 100%; object-fit: cover; }
    .pdf { display: grid; place-items: center; align-content: center; gap: .2rem; height: 100%; color: #b42335; font-weight: 800; font-size: .8rem; }
    .pdf mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; }
    .loupe { position: absolute; right: .4rem; bottom: .4rem; display: grid; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 50%;
      background: #0f2b2acc; color: #fff; }
    .loupe mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .infos { display: grid; gap: .7rem; min-width: 0; align-content: start; }
    .haut { display: flex; justify-content: space-between; gap: .8rem; }
    .haut div { display: grid; gap: .15rem; min-width: 0; }
    .structure { font-size: 1.02rem; }
    .haut small { color: var(--muted); }
    .montant { font: 750 1.3rem/1.1 var(--title-font); white-space: nowrap; }
    dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem .9rem; margin: 0; }
    dl div { min-width: 0; } dt { color: var(--muted); font-size: .74rem; font-weight: 750; letter-spacing: .04em; text-transform: uppercase; }
    dd { margin: .1rem 0 0; overflow-wrap: anywhere; font-size: .92rem; }
    .reference { font-family: ui-monospace, Consolas, monospace; font-weight: 700; }
    .puce { display: inline-flex; align-items: center; gap: .3rem; padding: .15rem .55rem .15rem .35rem; border-radius: 99px; background: var(--fond);
      color: var(--teinte); font-weight: 700; font-size: .85rem; }
    .puce mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .commentaire { display: flex; gap: .4rem; margin: 0; padding: .5rem .7rem; border-radius: 10px; background: #f4f7f6; color: var(--muted); font-size: .9rem; }
    .commentaire mat-icon { flex: none; font-size: 1rem; width: 1rem; height: 1rem; margin-top: .15rem; }
    .boutons { display: flex; justify-content: flex-end; gap: .5rem; flex-wrap: wrap; }
    .ui-button.valider { border-color: #1f9d6f; background: linear-gradient(180deg, #23a777, #1b8f65); color: #fff; box-shadow: 0 6px 14px #1b8f6533; }
    .ui-button.valider:hover:not(:disabled) { background: #17835c; border-color: #17835c; color: #fff; }
    .ui-button.valider:disabled { opacity: .55; }
    .refus { display: grid; gap: .6rem; padding: .8rem; border-radius: 12px; background: #fdf1f2; }
    .refus label { display: grid; gap: .35rem; font-weight: 650; font-size: .88rem; color: #7c1f2c; }
    .refus input { padding: .6rem .7rem; border: 1px solid #efc1c8; border-radius: 9px; font: inherit; }
    .verdict { display: flex; align-items: center; gap: .4rem; margin: 0; font-weight: 650; font-size: .9rem; }
    .verdict.ok { color: #12684a; } .verdict.ko { color: #9b2738; }
    .grille-moyens { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: .9rem; }
    .moyen { display: grid; gap: .45rem; align-content: start; padding: 1rem; border: 1px solid var(--line); border-radius: 16px;
      background: linear-gradient(160deg, var(--fond), #fff 60%); }
    .moyen.inactif { opacity: .6; }
    .moyen-haut { display: flex; align-items: center; gap: .7rem; }
    .moyen-haut div { display: grid; flex: 1; } .moyen-haut small { color: var(--muted); }
    .logo { display: grid; place-items: center; flex: none; width: 2.6rem; height: 2.6rem; border-radius: 12px; background: var(--fond); color: var(--teinte);
      box-shadow: inset 0 0 0 1px #00000008; }
    .etat { padding: .15rem .5rem; border-radius: 99px; background: #fff; color: var(--teinte); font-size: .74rem; font-weight: 800; }
    .moyen p { margin: 0; }
    .numero { font: 700 1.05rem/1.2 ui-monospace, Consolas, monospace; letter-spacing: .02em; }
    .titulaire, .etapes { color: var(--muted); font-size: .88rem; }
    .moyen .ui-button { justify-self: start; margin-top: .3rem; }
    .editeur { width: min(38rem, 94vw); padding: 0; border: 0; border-radius: 20px; box-shadow: 0 30px 80px #0b2b2955; }
    .editeur::backdrop, .visionneuse::backdrop { background: #0b2422a8; backdrop-filter: blur(3px); }
    .editeur form { display: grid; gap: .9rem; padding: 0 1.4rem 1.4rem; }
    .editeur header { display: flex; align-items: center; gap: .8rem; margin: 0 -1.4rem; padding: 1.1rem 1.4rem; background: var(--fond); }
    .editeur h2 { font-size: 1.15rem; }
    .types { display: flex; flex-wrap: wrap; gap: .45rem; }
    .types button { display: inline-flex; align-items: center; gap: .35rem; padding: .45rem .75rem; border: 1px solid var(--line); border-radius: 99px;
      background: #fff; color: var(--ink); font: inherit; font-size: .86rem; font-weight: 650; cursor: pointer; }
    .types button mat-icon { font-size: 1.05rem; width: 1.05rem; height: 1.05rem; color: var(--teinte); }
    .types button.choisi { border-color: var(--teinte); background: var(--fond); color: var(--teinte); box-shadow: 0 0 0 1px var(--teinte); }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: .8rem; }
    .editeur textarea { resize: vertical; font: inherit; }
    .interrupteur { display: flex; align-items: center; gap: .6rem; font-weight: 650; cursor: pointer; }
    .interrupteur input { position: absolute; opacity: 0; }
    .interrupteur span { position: relative; width: 2.6rem; height: 1.5rem; border-radius: 99px; background: #c6d3d0; transition: background .15s; }
    .interrupteur span::after { content: ''; position: absolute; top: .2rem; left: .2rem; width: 1.1rem; height: 1.1rem; border-radius: 50%; background: #fff;
      box-shadow: 0 1px 3px #0003; transition: transform .15s; }
    .interrupteur input:checked + span { background: var(--accent); }
    .interrupteur input:checked + span::after { transform: translateX(1.1rem); }
    .interrupteur input:focus-visible + span { outline: 3px solid #09665c55; outline-offset: 2px; }
    .visionneuse { max-width: 92vw; max-height: 92vh; padding: 0; border: 0; border-radius: 14px; background: #111; cursor: zoom-out; overflow: hidden; }
    .visionneuse img { display: block; max-width: 92vw; max-height: 92vh; object-fit: contain; }
    .visionneuse .fermer { position: absolute; top: .6rem; right: .6rem; display: grid; place-items: center; width: 2.2rem; height: 2.2rem; border: 0;
      border-radius: 50%; background: #0f2b2acc; color: #fff; cursor: pointer; }
    .notice { margin: 0 0 .8rem; padding: .7rem 1rem; border-radius: 10px; font-weight: 600; }
    .notice.ko { background: #fde7ea; color: #8d2232; }
    .muted { color: var(--muted); }
    @media (max-width: 640px) { .declaration { grid-template-columns: 1fr; } .vignette { height: 11rem; } .deux, dl { grid-template-columns: 1fr; } }
  `],
})
export class VerificationPaiementsComponent implements OnInit, OnDestroy {
  private readonly http = inject(ApiAbonnement);
  private readonly editeurEl = viewChild<ElementRef<HTMLDialogElement>>('editeur');
  readonly visionneuseEl = viewChild<ElementRef<HTMLDialogElement>>('visionneuse');
  /** Une déclaration validée : la liste des factures doit être rechargée. */
  readonly regle = output<string>();
  readonly fcfa = fcfa;
  readonly taille = taille;
  readonly libelles = LIBELLES_MOYEN;
  readonly types: MoyenPaiement[] = ['ORANGE_MONEY', 'MOOV_MONEY', 'VIREMENT', 'ESPECES', 'CHEQUE'];
  readonly filtres: {valeur: StatutDeclaration | null; libelle: string}[] = [
    {valeur: 'A_VERIFIER', libelle: 'À vérifier'}, {valeur: 'VALIDEE', libelle: 'Validées'},
    {valeur: 'REFUSEE', libelle: 'Refusées'}, {valeur: null, libelle: 'Toutes'},
  ];

  readonly filtre = signal<StatutDeclaration | null>('A_VERIFIER');
  readonly declarations = signal<DeclarationPaiement[]>([]);
  readonly aVerifier = signal(0);
  readonly vignettes = signal<Record<number, string>>({});
  readonly apercu = signal<string | null>(null);
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly occupe = signal<number | null>(null);
  readonly refus = signal<number | null>(null);
  readonly moyens = signal<MoyenPaiementKeneyaso[]>([]);
  readonly enregistrement = signal(false);
  readonly erreurEditeur = signal('');
  brouillon: MoyenPaiementKeneyaso | null = null;
  motif = '';

  ngOnInit(): void { this.charger(); this.chargerMoyens(); }

  filtrer(valeur: StatutDeclaration | null): void { this.filtre.set(valeur); this.charger(); }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set('');
    const statut = this.filtre();
    this.http.get<DeclarationPaiement[]>('/api/plateforme/abonnements/declarations', statut ? {statut} : {})
      .pipe(finalize(() => this.chargement.set(false))).subscribe({
        next: liste => {
          this.declarations.set(liste);
          if (statut === 'A_VERIFIER') this.aVerifier.set(liste.length);
          else this.compterAVerifier();
          liste.filter(d => d.justificatifType.startsWith('image/') && !this.vignettes()[d.id]).forEach(d => this.chargerVignette(d));
        },
        error: e => this.erreur.set(messageErreur(e, 'Impossible de charger les paiements déclarés.')),
      });
  }

  private compterAVerifier(): void {
    this.http.get<DeclarationPaiement[]>('/api/plateforme/abonnements/declarations', {statut: 'A_VERIFIER'})
      .subscribe({next: l => this.aVerifier.set(l.length)});
  }

  private url(d: DeclarationPaiement): string { return `/api/plateforme/abonnements/declarations/${d.id}/justificatif`; }

  private chargerVignette(d: DeclarationPaiement): void {
    this.http.blob(this.url(d)).subscribe({
      next: b => this.vignettes.update(v => ({...v, [d.id]: URL.createObjectURL(b)})),
    });
  }

  voir(d: DeclarationPaiement): void {
    const image = this.vignettes()[d.id];
    if (image) {
      this.apercu.set(image);
      this.visionneuseEl()?.nativeElement.showModal();
      return;
    }
    const onglet = window.open('', '_blank');
    this.http.blob(this.url(d)).subscribe({
      next: b => {
        const url = URL.createObjectURL(b);
        if (onglet) onglet.location.href = url; else window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: e => { onglet?.close(); this.erreur.set(messageErreur(e, 'Justificatif indisponible.')); },
    });
  }

  valider(d: DeclarationPaiement): void {
    this.occupe.set(d.id);
    this.http.post<DeclarationPaiement>(`/api/plateforme/abonnements/declarations/${d.id}/validation`, {})
      .pipe(finalize(() => this.occupe.set(null))).subscribe({
        next: () => { this.regle.emit(`Paiement de ${d.structureNom ?? 'la structure'} validé : facture ${d.factureNumero} réglée.`); this.charger(); },
        error: e => this.erreur.set(messageErreur(e, 'Validation impossible.')),
      });
  }

  refuser(d: DeclarationPaiement): void {
    if (!this.motif.trim()) return;
    this.occupe.set(d.id);
    this.http.post<DeclarationPaiement>(`/api/plateforme/abonnements/declarations/${d.id}/refus`, {motif: this.motif.trim()})
      .pipe(finalize(() => this.occupe.set(null))).subscribe({
        next: () => { this.refus.set(null); this.charger(); },
        error: e => this.erreur.set(messageErreur(e, 'Refus impossible.')),
      });
  }

  apparence(type: MoyenPaiement) { return APPARENCE_MOYEN[type]; }
  nombreEtapes(m: MoyenPaiementKeneyaso): number { return m.instructions.split(/\r?\n/).filter(l => l.trim()).length; }

  chargerMoyens(): void {
    this.http.get<MoyenPaiementKeneyaso[]>('/api/plateforme/abonnements/moyens-paiement').subscribe({
      next: m => this.moyens.set(m),
      error: e => this.erreur.set(messageErreur(e, 'Impossible de charger les moyens de paiement.')),
    });
  }

  editer(m: MoyenPaiementKeneyaso | null): void {
    this.brouillon = m ? {...m} : {
      id: null, type: 'ORANGE_MONEY', libelle: 'Orange Money', titulaire: '', numero: '', actif: true, ordre: this.moyens().length,
      instructions: this.modele('ORANGE_MONEY'),
    };
    this.erreurEditeur.set('');
    this.editeurEl()?.nativeElement.showModal();
  }

  choisirType(t: MoyenPaiement): void {
    const b = this.brouillon;
    if (!b) return;
    const libelleParDefaut = !b.libelle || b.libelle === LIBELLES_MOYEN[b.type];
    const procedureParDefaut = !b.instructions.trim() || b.instructions === this.modele(b.type);
    b.type = t;
    if (libelleParDefaut) b.libelle = LIBELLES_MOYEN[t];
    if (procedureParDefaut) b.instructions = this.modele(t);
  }

  /** Procédure proposée par défaut, à adapter. */
  private modele(t: MoyenPaiement): string {
    switch (t) {
      case 'ORANGE_MONEY': return 'Composez #144# sur votre téléphone Orange\nChoisissez « Paiement marchand »\nSaisissez le numéro marchand et le montant exact de la facture\nValidez avec votre code secret\nNotez l’identifiant de la transaction reçu par SMS';
      case 'MOOV_MONEY': return 'Composez *155# sur votre téléphone Moov\nChoisissez « Paiement »\nSaisissez le numéro et le montant exact de la facture\nValidez avec votre code secret\nNotez la référence reçue par SMS';
      case 'VIREMENT': return 'Ordonnez un virement depuis votre banque vers le compte indiqué\nIndiquez le numéro de facture dans le motif du virement\nRécupérez l’avis ou l’ordre de virement';
      case 'ESPECES': return 'Présentez-vous au guichet Keneyaso aux heures d’ouverture\nRemettez le montant exact en citant le numéro de facture\nConservez le reçu remis par la caisse';
      case 'CHEQUE': return 'Libellez le chèque à l’ordre du bénéficiaire indiqué\nInscrivez le numéro de facture au dos\nDéposez-le au guichet Keneyaso et photographiez-le avant dépôt';
    }
  }

  fermerEditeur(): void {
    if (this.enregistrement()) return;
    this.editeurEl()?.nativeElement.close();
    this.brouillon = null;
  }

  enregistrer(): void {
    const b = this.brouillon;
    if (!b) return;
    this.enregistrement.set(true);
    this.erreurEditeur.set('');
    const requete = b.id
      ? this.http.put<MoyenPaiementKeneyaso>(`/api/plateforme/abonnements/moyens-paiement/${b.id}`, b)
      : this.http.post<MoyenPaiementKeneyaso>('/api/plateforme/abonnements/moyens-paiement', b);
    requete.pipe(finalize(() => this.enregistrement.set(false))).subscribe({
      next: () => { this.enregistrement.set(false); this.fermerEditeur(); this.chargerMoyens(); },
      error: e => this.erreurEditeur.set(messageErreur(e, 'Moyen de paiement non enregistré.')),
    });
  }

  ngOnDestroy(): void { Object.values(this.vignettes()).forEach(url => URL.revokeObjectURL(url)); }
}
