import { Component, inject, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../service/auth.service';
import { CaisseCentraleService, RecuCaisse } from '../service/caisse-centrale.service';
import { ConfirmationService } from '../shared/confirmation.service';
import { FeuilleRecuComponent } from './feuille-recu.component';
import { PosteRecu } from './poste-recu';

/** Reçu unique d'un passage à la caisse (format A5), avec le détail par service. */
@Component({
  standalone: true,
  imports: [MatIconModule, RouterLink, FeuilleRecuComponent],
  providers: [PosteRecu],
  host: {class: 'report-page'},
  template: `
<div class="barre-outils no-print">
  <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">arrow_back</mat-icon> Retour à la caisse</a>
  <a class="ui-button" routerLink="/caisse" [queryParams]="{onglet: 'recus'}"><mat-icon aria-hidden="true">receipt</mat-icon> Reçus du jour</a>
  @if (recu && !recu.annuleLe && auth.hasPermission('CAISSE.UPDATE')) {
    <button class="ui-button" type="button" (click)="annuler()"><mat-icon aria-hidden="true">undo</mat-icon> Annuler ce reçu</button>
  }
  <div class="format" role="radiogroup" aria-label="Format d’impression">
    <button type="button" role="radio" [attr.aria-checked]="poste.format() === 'A5'" [class.actif]="poste.format() === 'A5'" (click)="poste.choisir('A5')">
      <mat-icon aria-hidden="true">description</mat-icon>Feuille A5</button>
    <button type="button" role="radio" [attr.aria-checked]="poste.format() === 'TICKET'" [class.actif]="poste.format() === 'TICKET'" (click)="poste.choisir('TICKET')">
      <mat-icon aria-hidden="true">receipt_long</mat-icon>Ticket 80 mm</button>
  </div>
  @if (recu) {
    <a class="ui-button" [routerLink]="['/caisse/patients', recu.patient.id, 'recus']"><mat-icon aria-hidden="true">receipt_long</mat-icon> Tous ses reçus</a>
  }
  <button class="ui-button primary" type="button" (click)="imprimer()" [disabled]="!recu"><mat-icon aria-hidden="true">print</mat-icon> Imprimer le reçu</button>
</div>
@if (nouveau && recu && !recu.annuleLe) {
  <div class="bravo no-print" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>
    <span>Paiement enregistré : <strong>{{ fcfa(recu.total) }}</strong>.@if (recu.monnaie) { Rendez <strong>{{ fcfa(recu.monnaie) }}</strong> au patient. }
      Imprimez le reçu et remettez-le au patient.</span>
    <a class="ui-button" routerLink="/caisse"><mat-icon aria-hidden="true">skip_next</mat-icon> Patient suivant</a>
    @if (auth.hasPermission('ACCUEIL.CREATE')) {
      <a class="ui-button" routerLink="/tickets"><mat-icon aria-hidden="true">add</mat-icon> Nouveau ticket</a>
    }
  </div>
}
@if (erreur) { <p class="erreur no-print" role="alert">{{ erreur }}</p> }

@if (recu) {
  <app-feuille-recu [recu]="recu" />
} @else if (!erreur) {
  <div class="ui-squelette" aria-hidden="true"><div style="height: 24rem"></div></div>
}
`,
  styles: [`
    :host { display: block; padding: 1.2rem; }
    .barre-outils { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: flex-end; align-items: center; max-width: 42rem; margin: 0 auto 1rem; }
    .format { display: inline-flex; border: 1px solid var(--control-line); border-radius: 9px; overflow: hidden; }
    .format button { display: inline-flex; align-items: center; gap: .3rem; min-height: 42px; padding: .4rem .7rem; border: 0; background: #fff;
      font: inherit; font-weight: 600; color: var(--ink); cursor: pointer; }
    .format button + button { border-left: 1px solid var(--control-line); }
    .format button.actif { background: var(--accent-soft); color: #0b5a4f; }
    .bravo, .erreur { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; max-width: 42rem; margin: 0 auto 1rem; padding: .7rem .9rem; border-radius: 10px; }
    .bravo { background: var(--accent-soft); color: #14564e; border: 1px solid #b5dcd1; }
    .bravo span { flex: 1 1 16rem; }
    .erreur { background: #fff1f3; color: #842637; border: 1px solid #ebbec7; }

    .ui-squelette { max-width: 42rem; margin: 0 auto; }
    @media print { :host { padding: 0; } .no-print { display: none !important; } }
  `],
})
export class RecuCaisseComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly poste = inject(PosteRecu);
  private readonly caisse = inject(CaisseCentraleService);
  private readonly route = inject(ActivatedRoute);
  private readonly confirmations = inject(ConfirmationService);

  recu?: RecuCaisse;
  erreur = '';
  readonly nouveau = !!this.route.snapshot.queryParamMap.get('nouveau');

  ngOnInit(): void {
    this.caisse.recu(Number(this.route.snapshot.paramMap.get('id'))).subscribe({
      next: r => this.recu = r,
      error: e => this.erreur = e.status === 404 ? 'Ce reçu n’existe pas.' : 'Impossible de charger le reçu.',
    });
  }

  annuler(): void {
    const recu = this.recu;
    if (!recu) return;
    this.confirmations.motif({
      titre: `Annuler le reçu ${recu.numero} ?`, danger: true, bouton: 'Annuler le reçu', icone: 'undo',
      texte: `${this.fcfa(recu.total)} seront retirés de la caisse et la dette reviendra dans la file. L’annulation reste tracée.`,
      motif: 'Motif de l’annulation',
    }).subscribe(motif => {
      if (!motif) return;
      this.caisse.annuler(recu.id, motif).subscribe({
        next: r => this.recu = r,
        error: e => this.erreur = e.error?.detail ?? 'L’annulation a échoué.',
      });
    });
  }

  fcfa(n: number): string { return `${(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  imprimer(): void { window.print(); }
}
