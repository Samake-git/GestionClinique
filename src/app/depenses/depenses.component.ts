import { EnteteDocumentComponent, PiedDocumentComponent } from '../shared/document-imprime.component';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { AuthService } from '../service/auth.service';
import {
  Categorie, DemandeDepense, Depense, DepensesService, Fournisseur, GROUPES_CATEGORIE, LIBELLES_SERVICE, MODES_DEPENSE, ModePaiementDepense,
  Pagee, Recurrente, STATUTS_DEPENSE, StatutDepense, TableauDepenses,
} from '../service/depenses.service';
import { GuideComponent } from '../shared/guide.component';
import { ModaleComponent } from '../shared/modale.component';
import { ParPortions } from '../shared/par-portions';

type Onglet = 'tableau' | 'liste' | 'valider' | 'payer' | 'recurrentes' | 'fournisseurs' | 'categories';
const ONGLETS: Onglet[] = ['tableau', 'liste', 'valider', 'payer', 'recurrentes', 'fournisseurs', 'categories'];

/**
 * Dépenses de la structure : tableau de bord (budget, recettes − dépenses, espèces du jour), saisie avec pièce jointe,
 * validation par la direction, paiement tracé, charges mensuelles, fournisseurs, catégories et budgets.
 */
import { CalendrierComponent } from '../shared/calendrier.component';
@Component({
  standalone: true,
  imports: [EnteteDocumentComponent, PiedDocumentComponent, CalendrierComponent, CommonModule, FormsModule, MatIconModule, RouterLink, GuideComponent, ModaleComponent],
  template: `
<main class="ui-page depenses">
  <header class="ui-heading">
    <div>
      <h1>Dépenses de la structure</h1>
      <p>Chaque sortie d’argent est saisie, justifiée, validée puis payée : vous savez à tout moment ce que coûte la structure et ce qu’il reste.</p>
    </div>
    <div class="table-actions">
      @if (peutSaisir) {
        <button class="ui-button primary" type="button" (click)="nouvelle()"><mat-icon aria-hidden="true">add</mat-icon> Nouvelle dépense</button>
      }
    </div>
    <app-guide cle="depenses" />
  </header>

  <nav class="ui-onglets" role="tablist" aria-label="Rubriques des dépenses">
    @for (o of onglets(); track o.cle) {
      <button type="button" role="tab" [class.actif]="onglet() === o.cle" [attr.aria-selected]="onglet() === o.cle" (click)="changer(o.cle)">
        <mat-icon aria-hidden="true">{{ o.icone }}</mat-icon> {{ o.libelle }} @if (o.compte) { <em>{{ o.compte }}</em> }</button>
    }
  </nav>

  @if (erreur()) { <p class="notice erreur" role="alert"><mat-icon aria-hidden="true">error_outline</mat-icon>{{ erreur() }}</p> }
  @if (message()) { <p class="notice succes" role="status"><mat-icon aria-hidden="true">check_circle</mat-icon>{{ message() }}</p> }

  <div class="contenu">
  @switch (onglet()) {
    @case ('tableau') {
      @let t = tableau();
      <div class="barre-mois">
        <label>Mois <input type="month" [(ngModel)]="mois" (ngModelChange)="chargerTableau()"></label>
        @if (t && t.recurrentesAEnregistrer && peutSaisir) {
          <button type="button" class="alerte-lien" (click)="changer('recurrentes')"><mat-icon aria-hidden="true">event_repeat</mat-icon>
            {{ t.recurrentesAEnregistrer }} charge(s) mensuelle(s) à enregistrer</button>
        }
      </div>
      @if (t) {
        <section class="indicateurs" aria-label="Chiffres du mois">
          <div class="carte"><span>Recettes du mois</span><strong class="pos">{{ fcfa(t.recettes) }}</strong><small>tout ce qui a été encaissé</small></div>
          <div class="carte"><span>Dépenses payées</span><strong>{{ fcfa(t.paye) }}</strong>
            @if (t.budgetTotal) { <small>budget {{ fcfa(t.budgetTotal) }}</small> } @else { <small>&nbsp;</small> }</div>
          <div class="carte"><span>Validées, à payer</span><strong>{{ fcfa(t.engage) }}</strong><small>engagées ce mois</small></div>
          <div class="carte" [class.resultat-neg]="t.resultat < 0" [class.resultat-pos]="t.resultat >= 0"><span>Résultat du mois</span>
            <strong>{{ fcfa(t.resultat) }}</strong><small>recettes − dépenses</small></div>
          <button type="button" class="carte action" (click)="changer('valider')" [disabled]="!peutValider">
            <span><mat-icon aria-hidden="true">hourglass_top</mat-icon> À valider</span><strong>{{ t.nombreAValider }}</strong>
            <small>{{ fcfa(t.montantAValider) }}</small></button>
          <button type="button" class="carte action" (click)="changer('payer')" [disabled]="!peutPayer">
            <span><mat-icon aria-hidden="true">payments</mat-icon> À payer</span><strong>{{ t.nombreAPayer }}</strong>
            <small>{{ fcfa(t.montantAPayer) }}</small></button>
        </section>

        <div class="grille">
          <section class="ui-panel" aria-labelledby="titre-tresorerie">
            <h2 id="titre-tresorerie">Espèces de la caisse aujourd’hui</h2>
            <dl class="tresorerie">
              <div><dt>Entrées en espèces (reçus de caisse)</dt><dd class="pos">+ {{ fcfa(t.tresorerie.encaisseEspeces) }}</dd></div>
              <div><dt>Dépenses payées en espèces</dt><dd class="neg">− {{ fcfa(t.tresorerie.depenseEspeces) }}</dd></div>
              <div class="total"><dt>Doit rester dans la caisse</dt><dd [class.neg]="t.tresorerie.solde < 0">{{ fcfa(t.tresorerie.solde) }}</dd></div>
            </dl>
            <p class="aide">À rapprocher du tiroir-caisse en fin de journée.</p>
          </section>

          <section class="ui-panel" aria-labelledby="titre-12mois">
            <h2 id="titre-12mois">Recettes et dépenses sur 12 mois</h2>
            <div class="histogramme" role="img" [attr.aria-label]="'Recettes et dépenses des 12 derniers mois'">
              @for (m of t.douzeMois; track m.mois) {
                <div class="colonne" [title]="moisCourt(m.mois) + ' : recettes ' + fcfa(m.recettes) + ', dépenses ' + fcfa(m.depenses)">
                  <div class="barres">
                    <i class="rec" [style.height.%]="hauteur(m.recettes)"></i>
                    <i class="dep" [style.height.%]="hauteur(m.depenses)"></i>
                  </div>
                  <small>{{ moisCourt(m.mois) }}</small>
                </div>
              }
            </div>
            <p class="legende"><i class="rec"></i> Recettes <i class="dep"></i> Dépenses (validées et payées)</p>
          </section>
        </div>

        <div class="grille">
          <section class="ui-panel" aria-labelledby="titre-budget">
            <h2 id="titre-budget">Par catégorie et budget</h2>
            @if (!t.parCategorie.length) { <p class="vide">Aucune dépense ce mois.</p> }
            <ul class="budgets">
              @for (c of t.parCategorie; track c.id) {
                <li>
                  <div class="ligne-budget"><span>{{ c.libelle }} @if (c.compte) { <small>{{ c.compte }}</small> }</span>
                    <strong>{{ fcfa(c.montant) }} @if (c.budget) { <small>/ {{ fcfa(c.budget) }}</small> }</strong></div>
                  @if (c.budget) {
                    <div class="jauge" [class.depasse]="(c.consommation ?? 0) > 100" [class.proche]="(c.consommation ?? 0) > 80 && (c.consommation ?? 0) <= 100">
                      <i [style.width.%]="min(c.consommation ?? 0, 100)"></i></div>
                    <small class="conso">{{ c.consommation }} % du budget @if ((c.consommation ?? 0) > 100) { — dépassé } </small>
                  }
                </li>
              }
            </ul>
          </section>
          <section class="ui-panel" aria-labelledby="titre-service">
            <h2 id="titre-service">Par service</h2>
            @if (!t.parService.length) { <p class="vide">Aucune dépense ce mois.</p> }
            <ul class="budgets">
              @for (s of t.parService; track s.cle) {
                <li><div class="ligne-budget"><span>{{ service(s.cle) }}</span><strong>{{ fcfa(s.montant) }}</strong></div>
                  <div class="jauge neutre"><i [style.width.%]="part(s.montant, t.parService)"></i></div></li>
              }
            </ul>
            @if (t.parMode.length) {
              <h3>Payé par</h3>
              <ul class="modes-payes">
                @for (m of t.parMode; track m.cle) { <li><span>{{ mode(m.cle) }}</span><strong>{{ fcfa(m.montant) }}</strong></li> }
              </ul>
            }
          </section>
        </div>
      } @else if (chargement()) { <p class="vide">Chargement…</p> }
    }

    @case ('liste') {
      <section class="ui-panel">
        <form class="filtres" (ngSubmit)="chercher(0)">
          <label>Du <app-calendrier mode="champ" name="du" [(ngModel)]="filtres.du"></app-calendrier></label>
          <label>Au <app-calendrier mode="champ" name="au" [(ngModel)]="filtres.au"></app-calendrier></label>
          <label>Statut <select name="statut" [(ngModel)]="filtres.statut">
            <option value="">Tous</option>
            @for (s of statuts; track s.cle) { <option [value]="s.cle">{{ s.libelle }}</option> }
          </select></label>
          <label>Catégorie <select name="categorie" [(ngModel)]="filtres.categorie">
            <option [ngValue]="null">Toutes</option>
            @for (c of categories(); track c.id) { <option [ngValue]="c.id">{{ c.libelle }}</option> }
          </select></label>
          <label>Service <select name="service" [(ngModel)]="filtres.service">
            <option value="">Tous</option>
            @for (s of services(); track s) { <option [value]="s">{{ service(s) }}</option> }
          </select></label>
          <label class="large">Recherche <input type="search" name="recherche" [(ngModel)]="filtres.recherche" placeholder="Objet, fournisseur, n° de facture"></label>
          <div class="boutons">
            <button class="ui-button primary" type="submit"><mat-icon aria-hidden="true">search</mat-icon> Afficher</button>
            <button class="ui-button" type="button" (click)="exporter()" [disabled]="!liste()?.total"><mat-icon aria-hidden="true">download</mat-icon> Exporter (Excel)</button>
            <button class="ui-button" type="button" (click)="imprimer()"><mat-icon aria-hidden="true">print</mat-icon> Imprimer</button>
          </div>
        </form>
        @if (liste(); as l) {
          <app-entete-document impression titre="État des dépenses" [numero]="periodeListe()" />
          <p class="resume-liste">{{ l.total }} dépense(s) — total engagé <strong>{{ fcfa(l.montantTotal) }}</strong> (hors rejetées et annulées)</p>
          <ng-container *ngTemplateOutlet="tableauDepenses; context: {$implicit: l.elements, actions: false}" />
          @if (l.pages > 1) {
            <div class="pagination">
              <button class="ui-button" type="button" [disabled]="l.page === 0" (click)="chercher(l.page - 1)">Précédent</button>
              <span>Page {{ l.page + 1 }} / {{ l.pages }}</span>
              <button class="ui-button" type="button" [disabled]="l.page + 1 >= l.pages" (click)="chercher(l.page + 1)">Suivant</button>
            </div>
          }
          <app-pied-document impression [signataires]="[{role: 'La comptabilité'}, {role: 'La direction', cachet: true}]" />
        }
      </section>
    }

    @case ('valider') {
      <section class="ui-panel">
        <h2>Dépenses en attente de votre accord</h2>
        <p class="aide">Vérifiez l’objet, le montant et la facture jointe, puis validez ou rejetez avec un motif. On ne valide pas une dépense qu’on a saisie soi-même.</p>
        @if (!aValider().length) { <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Rien à valider.</p></div> }
        <ng-container *ngTemplateOutlet="tableauDepenses; context: {$implicit: aValider(), actions: 'valider'}" />
      </section>
    }

    @case ('payer') {
      <section class="ui-panel">
        <h2>Dépenses validées, à payer</h2>
        <p class="aide">Payez, puis notez le mode et la référence (n° de chèque, de virement ou de transaction Mobile Money).
          Un paiement en espèces sort de la caisse du jour.</p>
        @if (!aPayer().length) { <div class="vide"><mat-icon aria-hidden="true">task_alt</mat-icon><p>Rien à payer.</p></div> }
        <ng-container *ngTemplateOutlet="tableauDepenses; context: {$implicit: aPayer(), actions: 'payer'}" />
      </section>
    }

    @case ('recurrentes') {
      <section class="ui-panel">
        <div class="entete"><h2>Charges qui reviennent chaque mois</h2>
          @if (peutValider) { <button class="ui-button" type="button" (click)="editerRecurrente()"><mat-icon aria-hidden="true">add</mat-icon> Ajouter une charge</button> }</div>
        <p class="aide">Loyer, salaires, internet, gardiennage… À l’échéance, un clic les enregistre pour le mois : elles suivent ensuite le circuit normal.</p>
        <table class="ui-table">
          <thead><tr><th>Jour</th><th>Charge</th><th>Catégorie</th><th class="num">Montant</th><th>Ce mois</th><th></th></tr></thead>
          <tbody>
            @for (r of recurrentes(); track r.id) {
              <tr [class.inactif]="!r.actif">
                <td>le {{ r.jour }}</td>
                <td><strong>{{ r.libelle }}</strong> @if (r.fournisseur) { <small class="sous">{{ r.fournisseur }}</small> }</td>
                <td>{{ r.categorie }}</td>
                <td class="num">{{ fcfa(r.montant) }}</td>
                <td>
                  @if (!r.actif) { <span class="statut ANNULEE">Suspendue</span> }
                  @else if (r.dernierePeriode === moisCourant) { <span class="statut PAYEE">Enregistrée</span> }
                  @else if (r.aEnregistrer) { <span class="statut A_VALIDER">À enregistrer</span> }
                  @else { <span class="statut">À venir</span> }
                </td>
                <td class="actions">
                  @if (r.actif && r.dernierePeriode !== moisCourant && peutSaisir) {
                    <button class="ui-button primary petit" type="button" (click)="genererRecurrente(r)" [disabled]="occupe()">Enregistrer pour ce mois</button>
                  }
                  @if (peutValider) { <button class="ui-button petit" type="button" (click)="editerRecurrente(r)" aria-label="Modifier"><mat-icon aria-hidden="true">edit</mat-icon></button> }
                </td>
              </tr>
            } @empty { <tr><td colspan="6" class="vide">Aucune charge mensuelle.</td></tr> }
          </tbody>
        </table>
      </section>
    }

    @case ('fournisseurs') {
      <section class="ui-panel">
        <div class="entete"><h2>Fournisseurs et bénéficiaires</h2>
          @if (peutSaisir) { <button class="ui-button" type="button" (click)="editerFournisseur()"><mat-icon aria-hidden="true">add</mat-icon> Ajouter un fournisseur</button> }</div>
        <table class="ui-table">
          <thead><tr><th>Nom</th><th>Téléphone</th><th>NIF</th><th>Compte de paiement</th><th></th></tr></thead>
          <tbody>
            @for (f of fournisseurs(); track f.id) {
              <tr [class.inactif]="!f.actif"><td><strong>{{ f.nom }}</strong> @if (f.adresse) { <small class="sous">{{ f.adresse }}</small> }</td>
                <td>{{ f.telephone || '—' }}</td><td>{{ f.nif || '—' }}</td><td>{{ f.comptePaiement || '—' }}</td>
                <td class="actions">@if (peutSaisir) { <button class="ui-button petit" type="button" (click)="editerFournisseur(f)" aria-label="Modifier"><mat-icon aria-hidden="true">edit</mat-icon></button> }</td></tr>
            } @empty { <tr><td colspan="5" class="vide">Aucun fournisseur enregistré.</td></tr> }
          </tbody>
        </table>
      </section>
    }

    @case ('categories') {
      @if (auth.isUserAdmin()) {
        <section class="ui-panel seuil">
          <h2>Validation par la direction</h2>
          <form class="formulaire compact" (ngSubmit)="fixerSeuil()">
            <label>Les dépenses jusqu’à (FCFA) <input type="number" name="seuil" [(ngModel)]="seuil" min="0"></label>
            <p class="aide">… sont validées d’office (petites dépenses). Au-delà, la direction doit les valider. 0 = tout passe par la validation.</p>
            <div class="boutons"><button class="ui-button primary" type="submit" [disabled]="occupe()">Enregistrer</button></div>
          </form>
        </section>
      }
      <section class="ui-panel">
        <div class="entete"><h2>Catégories de dépenses et budgets mensuels</h2>
          @if (peutValider) { <button class="ui-button" type="button" (click)="editerCategorie()"><mat-icon aria-hidden="true">add</mat-icon> Ajouter une catégorie</button> }</div>
        <p class="aide">Les catégories suivent le plan comptable SYSCOHADA et ont été préparées selon les services de votre structure. Fixez un budget pour être alerté en cas de dépassement.</p>
        <table class="ui-table">
          <thead><tr><th>Compte</th><th>Catégorie</th><th>Famille</th><th class="num">Budget mensuel</th><th></th></tr></thead>
          <tbody>
            @for (c of categories(); track c.id) {
              <tr [class.inactif]="!c.actif"><td>{{ c.compte || '—' }}</td><td><strong>{{ c.libelle }}</strong></td><td>{{ c.groupeLibelle }}</td>
                <td class="num">{{ c.budgetMensuel ? fcfa(c.budgetMensuel) : '—' }}</td>
                <td class="actions">@if (peutValider) { <button class="ui-button petit" type="button" (click)="editerCategorie(c)" aria-label="Modifier"><mat-icon aria-hidden="true">edit</mat-icon></button> }</td></tr>
            }
          </tbody>
        </table>
      </section>
    }
  }
  </div>

</main>

<!-- Saisie ou modification d'une dépense -->
<app-modale [ouverte]="modale() === 'form'" [titre]="formulaire.id ? 'Modifier la dépense' : 'Nouvelle dépense'" icone="request_quote" largeur="44rem"
  [sousTitre]="formulaire.id ? 'Après modification, elle repart à la validation.' : 'Joignez la facture : la direction la verra pour valider.'"
  [occupee]="occupe()" (fermee)="fermerModale()">
  <form id="form-depense" class="ui-grille" (ngSubmit)="enregistrer()">
    <label class="ui-field large">Objet de la dépense *
      <input name="libelle" [(ngModel)]="formulaire.demande.libelle" required maxlength="200" placeholder="Ex. Facture d’électricité de novembre"></label>
    <label class="ui-field">Montant (FCFA) *
      <input type="number" name="montant" [(ngModel)]="formulaire.demande.montant" min="1" required inputmode="numeric"></label>
    <label class="ui-field">Date de la dépense *
      <app-calendrier mode="champ" name="date" [(ngModel)]="formulaire.demande.dateDepense" required></app-calendrier></label>
    <label class="ui-field">Catégorie *
      <select name="categorie" [(ngModel)]="formulaire.demande.categorieId" required>
        <option [ngValue]="null" disabled>Choisir…</option>
        @for (g of categoriesParGroupe(); track g.libelle) {
          <optgroup [label]="g.libelle">
            @for (c of g.categories; track c.id) { <option [ngValue]="c.id">{{ c.libelle }}@if (c.compte) { ({{ c.compte }}) }</option> }
          </optgroup>
        }
      </select></label>
    <label class="ui-field">Service concerné
      <select name="service" [(ngModel)]="formulaire.demande.service">
        @for (s of services(); track s) { <option [value]="s">{{ service(s) }}</option> }</select></label>
    <label class="ui-field">Fournisseur
      <select name="fournisseur" [(ngModel)]="formulaire.demande.fournisseurId">
        <option [ngValue]="null">— Autre bénéficiaire —</option>
        @for (f of fournisseursActifs(); track f.id) { <option [ngValue]="f.id">{{ f.nom }}</option> }</select></label>
    @if (!formulaire.demande.fournisseurId) {
      <label class="ui-field">Bénéficiaire
        <input name="beneficiaire" [(ngModel)]="formulaire.demande.beneficiaire" maxlength="120" placeholder="Personne ou entreprise payée"></label>
    } @else { <span></span> }
    <label class="ui-field">N° de facture ou de bon
      <input name="piece" [(ngModel)]="formulaire.demande.pieceReference" maxlength="60"></label>
    <label class="ui-field depot large" [class.rempli]="fichier">
      <mat-icon aria-hidden="true">{{ fichier ? 'task' : 'upload_file' }}</mat-icon>
      <span>{{ fichier ? fichier.name : 'Joindre la facture ou le reçu (photo ou PDF, 5 Mo maximum)' }}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="fichierChoisi($event)"></label>
    <label class="ui-field large">Note
      <textarea name="note" [(ngModel)]="formulaire.demande.note" maxlength="500" rows="2"></textarea></label>
    @if (seuilInfo(); as info) { <p class="ui-info large">{{ info }}</p> }
    @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
  </form>
  <ng-container actions>
    <button class="ui-button" type="button" (click)="fermerModale()" [disabled]="occupe()">Annuler</button>
    <button class="ui-button primary" type="submit" form="form-depense" [disabled]="occupe()">
      <mat-icon aria-hidden="true">save</mat-icon> {{ formulaire.id ? 'Enregistrer et renvoyer' : 'Enregistrer la dépense' }}</button>
  </ng-container>
</app-modale>

<!-- Fiche d'une dépense -->
<app-modale [ouverte]="modale() === 'detail'" [titre]="courante()?.numero ?? ''" [sousTitre]="courante()?.libelle ?? ''" icone="receipt_long"
  largeur="48rem" (fermee)="fermerModale()">
  @if (courante(); as d) {
    <div class="fiche">
      <div class="fiche-tete">
        <span [class]="'statut ' + d.statut"><mat-icon aria-hidden="true">{{ statutsInfo[d.statut].icone }}</mat-icon>{{ statutsInfo[d.statut].libelle }}</span>
        <strong class="gros">{{ fcfa(d.montant) }}</strong>
      </div>
      <dl class="details-fiche">
        <div><dt>Date</dt><dd>{{ d.dateDepense | date:'dd/MM/yyyy' }}</dd></div>
        <div><dt>Catégorie</dt><dd>{{ d.categorie }} @if (d.compte) { <small>({{ d.compte }})</small> }</dd></div>
        <div><dt>Service</dt><dd>{{ service(d.service) }}</dd></div>
        <div><dt>Payé à</dt><dd>{{ d.fournisseur || d.beneficiaire || '—' }}</dd></div>
        @if (d.pieceReference) { <div><dt>Facture n°</dt><dd>{{ d.pieceReference }}</dd></div> }
        @if (d.note) { <div class="large"><dt>Note</dt><dd>{{ d.note }}</dd></div> }
      </dl>
      <ol class="circuit">
        <li class="fait"><strong>Saisie</strong> par {{ d.demandeurNom || '—' }} le {{ d.creeLe | date:'dd/MM/yyyy à HH:mm' }}</li>
        @if (d.valideLe) {
          <li [class.fait]="d.statut !== 'REJETEE'" [class.refus]="d.statut === 'REJETEE'">
            <strong>{{ d.statut === 'REJETEE' ? 'Rejetée' : 'Validée' }}</strong> {{ d.validationOffice ? 'd’office (petite dépense)' : 'par ' + d.valideParNom }}
            le {{ d.valideLe | date:'dd/MM/yyyy à HH:mm' }} @if (d.motifRejet) { <em>— {{ d.motifRejet }}</em> }</li>
        } @else if (d.statut === 'A_VALIDER') { <li class="attente"><strong>En attente de validation</strong></li> }
        @if (d.payeLe) {
          <li class="fait"><strong>Payée</strong> par {{ d.payeParNom }} le {{ d.payeLe | date:'dd/MM/yyyy à HH:mm' }} — {{ mode(d.modePaiement) }}
            @if (d.referencePaiement) { <small>réf. {{ d.referencePaiement }}</small> }</li>
        } @else if (d.statut === 'VALIDEE') { <li class="attente"><strong>En attente de paiement</strong></li> }
        @if (d.annuleLe) { <li class="refus"><strong>Annulée</strong> le {{ d.annuleLe | date:'dd/MM/yyyy à HH:mm' }} — {{ d.motifAnnulation }}</li> }
      </ol>
      <div class="piece">
        @if (d.justificatifNom) {
          <button class="ui-button" type="button" (click)="voirPiece(d)"><mat-icon aria-hidden="true">attach_file</mat-icon> Voir la facture jointe</button>
        } @else { <p class="ui-alerte petit"><mat-icon aria-hidden="true">warning_amber</mat-icon> Aucune facture jointe.</p> }
        @if (d.statut !== 'ANNULEE' && peutSaisir) {
          <label class="ui-button"><mat-icon aria-hidden="true">upload_file</mat-icon> {{ d.justificatifNom ? 'Remplacer' : 'Joindre' }} la pièce
            <input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" (change)="joindre(d, $event)"></label>
        }
      </div>
    </div>
  }
  <ng-container actions>
    @if (courante(); as d) {
      <a class="ui-button" [routerLink]="['/depenses', d.id, 'bon']"><mat-icon aria-hidden="true">print</mat-icon> Bon de dépense</a>
      @if (modifiable(d)) { <button class="ui-button" type="button" (click)="modifier(d)"><mat-icon aria-hidden="true">edit</mat-icon> Modifier</button> }
      @if (d.statut !== 'ANNULEE' && peutValider && (d.statut !== 'PAYEE' || auth.isUserAdmin())) {
        <button class="ui-button danger" type="button" (click)="demander('annuler', d)"><mat-icon aria-hidden="true">cancel</mat-icon> Annuler</button>
      }
      @if ((d.statut === 'A_VALIDER' || d.statut === 'VALIDEE') && peutValider) {
        <button class="ui-button" type="button" (click)="demander('rejeter', d)"><mat-icon aria-hidden="true">block</mat-icon> Rejeter</button>
      }
      @if (d.statut === 'A_VALIDER' && peutValider) {
        <button class="ui-button primary" type="button" (click)="valider(d)" [disabled]="occupe()"><mat-icon aria-hidden="true">thumb_up</mat-icon> Valider</button>
      }
      @if (d.statut === 'VALIDEE' && peutPayer) {
        <button class="ui-button primary" type="button" (click)="demander('payer', d)"><mat-icon aria-hidden="true">payments</mat-icon> Payer</button>
      }
    }
  </ng-container>
</app-modale>

<!-- Paiement -->
<app-modale [ouverte]="modale() === 'payer'" titre="Payer la dépense" [sousTitre]="(courante()?.numero ?? '') + ' · ' + fcfa(courante()?.montant)"
  icone="payments" [occupee]="occupe()" (fermee)="retourFiche()">
  @if (courante(); as d) {
    <form id="form-payer" class="ui-grille" (ngSubmit)="payer(d)">
      <p class="large recap">{{ d.libelle }} — payé à <strong>{{ d.fournisseur || d.beneficiaire || '—' }}</strong></p>
      <fieldset class="ui-choix-groupe large"><legend>Mode de paiement</legend>
        @for (m of modes; track m.cle) {
          <label class="ui-choix"><input type="radio" name="mode" [value]="m.cle" [(ngModel)]="paiement.mode">
            <mat-icon aria-hidden="true">{{ m.icone }}</mat-icon>{{ m.libelle }}</label>
        }
      </fieldset>
      @if (paiement.mode !== 'ESPECES') {
        <label class="ui-field large">Référence (n° de chèque, de virement ou de transaction) *
          <input name="ref" [(ngModel)]="paiement.reference" required maxlength="80"></label>
      } @else if (tableau() && d.montant > tableau()!.tresorerie.solde) {
        <p class="ui-alerte large">Attention : la caisse n’a que {{ fcfa(tableau()!.tresorerie.solde) }} en espèces aujourd’hui d’après les reçus.
          Vérifiez le tiroir ou payez autrement.</p>
      } @else { <p class="ui-info large">L’argent sort de la caisse du jour : il sera déduit des espèces à garder dans le tiroir.</p> }
      @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
    </form>
  }
  <ng-container actions>
    @if (courante(); as d) {
      <button class="ui-button" type="button" (click)="retourFiche()" [disabled]="occupe()">Retour</button>
      <button class="ui-button primary" type="submit" form="form-payer" [disabled]="occupe()">
        <mat-icon aria-hidden="true">check</mat-icon> Confirmer le paiement de {{ fcfa(d.montant) }}</button>
    }
  </ng-container>
</app-modale>

<!-- Rejet ou annulation -->
<app-modale [ouverte]="modale() === 'rejeter' || modale() === 'annuler'" ton="danger" [occupee]="occupe()" (fermee)="retourFiche()"
  [titre]="modale() === 'rejeter' ? 'Rejeter la dépense' : 'Annuler la dépense'" [icone]="modale() === 'rejeter' ? 'block' : 'cancel'"
  [sousTitre]="(courante()?.numero ?? '') + ' · ' + fcfa(courante()?.montant)">
  @if (courante(); as d) {
    <form id="form-motif" class="ui-grille" (ngSubmit)="modale() === 'rejeter' ? rejeter(d) : annuler(d)">
      <p class="large recap">{{ modale() === 'rejeter'
        ? 'Le demandeur verra le motif et pourra corriger puis renvoyer sa dépense.'
        : (d.statut === 'PAYEE' ? 'Cette dépense est déjà payée : l’annulation reste tracée avec son motif.' : 'La dépense sortira du circuit ; l’annulation reste tracée.') }}</p>
      <label class="ui-field large">Motif *
        <textarea name="motif" [(ngModel)]="motif" required maxlength="300" rows="3"
          [placeholder]="modale() === 'rejeter' ? 'Ex. Facture manquante, montant à revoir' : 'Ex. Saisie en double'"></textarea></label>
      @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
    </form>
  }
  <ng-container actions>
    @if (courante(); as d) {
      <button class="ui-button" type="button" (click)="retourFiche()" [disabled]="occupe()">Retour</button>
      <button class="ui-button danger" type="submit" form="form-motif" [disabled]="occupe() || !motif.trim()">
        {{ modale() === 'rejeter' ? 'Rejeter' : 'Annuler la dépense' }}</button>
    }
  </ng-container>
</app-modale>

<!-- Charge mensuelle -->
<app-modale [ouverte]="!!recurrenteEditee" [titre]="recurrenteEditee?.id ? 'Modifier la charge mensuelle' : 'Nouvelle charge mensuelle'" icone="event_repeat"
  sousTitre="Elle sera proposée chaque mois à son échéance." largeur="40rem" [occupee]="occupe()" (fermee)="recurrenteEditee = null">
  @if (recurrenteEditee; as r) {
    <form id="form-recurrente" class="ui-grille" (ngSubmit)="enregistrerRecurrente()">
      <label class="ui-field large">Objet * <input name="libelle" [(ngModel)]="r.libelle" required maxlength="200" placeholder="Ex. Loyer du bâtiment"></label>
      <label class="ui-field">Catégorie *
        <select name="categorieId" [(ngModel)]="r.categorieId" required>
          @for (g of categoriesParGroupe(); track g.libelle) {
            <optgroup [label]="g.libelle">@for (c of g.categories; track c.id) { <option [ngValue]="c.id">{{ c.libelle }}</option> }</optgroup>
          }
        </select></label>
      <label class="ui-field">Fournisseur
        <select name="fournisseurId" [(ngModel)]="r.fournisseurId">
          <option [ngValue]="null">—</option>
          @for (f of fournisseursActifs(); track f.id) { <option [ngValue]="f.id">{{ f.nom }}</option> }</select></label>
      <label class="ui-field">Montant (FCFA) * <input type="number" name="montant" [(ngModel)]="r.montant" min="1" required></label>
      <label class="ui-field">Jour d’échéance (1 à 28) * <input type="number" name="jour" [(ngModel)]="r.jour" min="1" max="28" required></label>
      <label class="ui-field">Service
        <select name="service" [(ngModel)]="r.service">@for (s of services(); track s) { <option [value]="s">{{ service(s) }}</option> }</select></label>
      @if (r.id) { <label class="ui-choix"><input type="checkbox" name="actif" [(ngModel)]="r.actif"> Charge active</label> }
      @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
    </form>
  }
  <ng-container actions>
    @if (recurrenteEditee; as r) {
      <button class="ui-button" type="button" (click)="recurrenteEditee = null" [disabled]="occupe()">Annuler</button>
      <button class="ui-button primary" type="submit" form="form-recurrente" [disabled]="occupe()">Enregistrer</button>
    }
  </ng-container>
</app-modale>

<!-- Fournisseur -->
<app-modale [ouverte]="!!fournisseurEdite" [titre]="fournisseurEdite?.id ? 'Modifier le fournisseur' : 'Nouveau fournisseur'" icone="storefront"
  largeur="40rem" [occupee]="occupe()" (fermee)="fournisseurEdite = null">
  @if (fournisseurEdite; as f) {
    <form id="form-fournisseur" class="ui-grille" (ngSubmit)="enregistrerFournisseur()">
      <label class="ui-field large">Nom * <input name="nom" [(ngModel)]="f.nom" required maxlength="120" placeholder="Ex. Grossiste, EDM, propriétaire"></label>
      <label class="ui-field">Téléphone <input name="telephone" [(ngModel)]="f.telephone" maxlength="30" inputmode="tel"></label>
      <label class="ui-field">NIF <input name="nif" [(ngModel)]="f.nif" maxlength="40"></label>
      <label class="ui-field large">Adresse <input name="adresse" [(ngModel)]="f.adresse" maxlength="160"></label>
      <label class="ui-field large">Compte bancaire ou n° Mobile Money <input name="comptePaiement" [(ngModel)]="f.comptePaiement" maxlength="80"></label>
      <label class="ui-field large">Note <input name="note" [(ngModel)]="f.note" maxlength="300"></label>
      @if (f.id) { <label class="ui-choix"><input type="checkbox" name="actif" [(ngModel)]="f.actif"> Fournisseur actif</label> }
      @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
    </form>
  }
  <ng-container actions>
    @if (fournisseurEdite; as f) {
      <button class="ui-button" type="button" (click)="fournisseurEdite = null" [disabled]="occupe()">Annuler</button>
      <button class="ui-button primary" type="submit" form="form-fournisseur" [disabled]="occupe()">Enregistrer</button>
    }
  </ng-container>
</app-modale>

<!-- Catégorie -->
<app-modale [ouverte]="!!categorieEditee" [titre]="categorieEditee?.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'" icone="category"
  sousTitre="Un budget mensuel permet d’être alerté en cas de dépassement." [occupee]="occupe()" (fermee)="categorieEditee = null">
  @if (categorieEditee; as c) {
    <form id="form-categorie" class="ui-grille" (ngSubmit)="enregistrerCategorie()">
      <label class="ui-field large">Nom * <input name="libelle" [(ngModel)]="c.libelle" required maxlength="100"></label>
      <label class="ui-field">Compte SYSCOHADA <input name="compte" [(ngModel)]="c.compte" maxlength="12" placeholder="Ex. 6052"></label>
      <label class="ui-field">Budget mensuel (FCFA) <input type="number" name="budget" [(ngModel)]="c.budgetMensuel" min="0"></label>
      <label class="ui-field large">Famille
        <select name="groupe" [(ngModel)]="c.groupe">@for (g of groupes; track g.cle) { <option [value]="g.cle">{{ g.libelle }}</option> }</select></label>
      @if (c.id) { <label class="ui-choix"><input type="checkbox" name="actif" [(ngModel)]="c.actif"> Catégorie active</label> }
      @if (erreurModale()) { <p class="ui-alerte large" role="alert">{{ erreurModale() }}</p> }
    </form>
  }
  <ng-container actions>
    @if (categorieEditee; as c) {
      <button class="ui-button" type="button" (click)="categorieEditee = null" [disabled]="occupe()">Annuler</button>
      <button class="ui-button primary" type="submit" form="form-categorie" [disabled]="occupe()">Enregistrer</button>
    }
  </ng-container>
</app-modale>


<ng-template #tableauDepenses let-elements let-actions="actions">
  @if (elements.length || !actions) {
  <div class="defilement">
  <table class="ui-table">
    <thead><tr><th>Date</th><th>N°</th><th>Objet</th><th>Catégorie</th><th>Payé à</th><th class="num">Montant</th><th>Statut</th>
      @if (actions) { <th></th> }</tr></thead>
    <tbody>
      @for (d of $any(portion.de(elements)); track d.id) {
        <tr class="cliquable" [class.choisie]="courante()?.id === d.id" (click)="ouvrir(d)">
          <td>{{ d.dateDepense | date:'dd/MM/yy' }}</td>
          <td class="numero">{{ d.numero }}</td>
          <td><strong>{{ d.libelle }}</strong>
            @if (!d.justificatifNom) { <mat-icon class="sans-piece" aria-label="Sans facture jointe" title="Sans facture jointe">receipt_long</mat-icon> }
            <small class="sous">{{ service(d.service) }} · saisie par {{ d.demandeurNom || '—' }}</small></td>
          <td>{{ d.categorie }}</td>
          <td>{{ d.fournisseur || d.beneficiaire || '—' }}</td>
          <td class="num"><strong>{{ fcfa(d.montant) }}</strong></td>
          <td><span [class]="'statut ' + d.statut">{{ libelleStatut(d.statut) }}</span></td>
          @if (actions === 'valider') {
            <td class="actions" (click)="$event.stopPropagation()">
              <button class="ui-button primary petit" type="button" (click)="valider(d)" [disabled]="occupe()">Valider</button>
              <button class="ui-button petit" type="button" (click)="demander('rejeter', d)">Rejeter</button></td>
          }
          @if (actions === 'payer') {
            <td class="actions" (click)="$event.stopPropagation()">
              <button class="ui-button primary petit" type="button" (click)="demander('payer', d)">Payer</button></td>
          }
        </tr>
      } @empty { @if (!actions) { <tr><td colspan="7" class="vide">Aucune dépense sur cette période.</td></tr> } }
    </tbody>
  </table>
  </div>
  @if (portion.reste(elements); as reste) {
    <button type="button" class="ui-button no-print" (click)="portion.suite()"><mat-icon aria-hidden="true">expand_more</mat-icon> Afficher la suite ({{ reste }})</button>
  }
  }
</ng-template>
  `,
  styles: [`
    .ui-onglets { margin-bottom: 1rem; flex-wrap: wrap; }
    .notice { display: flex; align-items: center; gap: .5rem; padding: .65rem .9rem; border-radius: 10px; border: 1px solid var(--line); margin: 0 0 .9rem; }
    .notice.erreur { color: #842637; background: #fff1f3; border-color: #ebbec7; }
    .notice.succes { color: #14564e; background: var(--accent-soft); border-color: #b5dcd1; }
    .contenu { display: grid; gap: 1rem; min-width: 0; }
    h2 { margin: 0 0 .6rem; font: 700 1.08rem/1.3 var(--title-font); }
    h3 { margin: 1rem 0 .4rem; font-size: .9rem; }
    .entete { display: flex; justify-content: space-between; align-items: center; gap: .6rem; flex-wrap: wrap; margin-bottom: .4rem; }
    .entete h2 { margin: 0; }
    .aide { color: var(--muted); font-size: .84rem; margin: 0 0 .8rem; display: flex; gap: .35rem; align-items: center; }
    .aide mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; color: #b7791f; }
    .vide { color: var(--muted); text-align: center; padding: 1.2rem; display: grid; justify-items: center; gap: .3rem; }
    .vide mat-icon { font-size: 2rem; width: 2rem; height: 2rem; color: #9ccabf; }
    .vide p { margin: 0; }
    .barre-mois { display: flex; align-items: end; gap: 1rem; flex-wrap: wrap; }
    .barre-mois label { display: grid; gap: .2rem; font-size: .8rem; font-weight: 600; color: var(--muted); }
    .alerte-lien { display: inline-flex; align-items: center; gap: .35rem; padding: .5rem .8rem; border-radius: 10px; border: 1px solid #f1d39a;
      background: #fff7e8; color: #7a4a00; font: inherit; font-weight: 600; cursor: pointer; }
    .indicateurs { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr)); gap: .7rem; }
    .carte { display: grid; gap: .15rem; padding: .85rem 1rem; border-radius: 14px; background: #fff; border: 1px solid var(--line); text-align: left; font: inherit; color: var(--ink); }
    .carte span { display: inline-flex; align-items: center; gap: .35rem; color: var(--muted); font-size: .8rem; font-weight: 600; }
    .carte span mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
    .carte strong { font: 700 1.3rem/1.2 var(--title-font); font-variant-numeric: tabular-nums; }
    .carte small { color: var(--muted); font-size: .76rem; }
    .carte.action { cursor: pointer; }
    .carte.action:hover:not(:disabled) { border-color: #9ccabf; }
    .carte.action:disabled { cursor: default; }
    .carte.resultat-pos { background: var(--nav, #0f3d36); border-color: transparent; color: #fff; }
    .carte.resultat-pos span, .carte.resultat-pos small { color: #cfe6e1; }
    .carte.resultat-neg { background: #fff1f3; border-color: #ebbec7; }
    .carte.resultat-neg strong { color: #842637; }
    .pos { color: #14564e; }
    .neg { color: #842637; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr)); gap: 1rem; }
    .tresorerie { display: grid; gap: .4rem; margin: 0 0 .5rem; }
    .tresorerie div { display: flex; justify-content: space-between; gap: 1rem; padding: .45rem 0; border-bottom: 1px dashed var(--line); }
    .tresorerie dt { color: var(--muted); }
    .tresorerie dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; }
    .tresorerie .total { border-bottom: 0; font-size: 1.08rem; }
    .tresorerie .total dt { color: var(--ink); font-weight: 600; }
    .histogramme { display: grid; grid-template-columns: repeat(12, 1fr); gap: .3rem; height: 10rem; align-items: end; }
    .colonne { display: grid; grid-template-rows: 1fr auto; height: 100%; gap: .2rem; }
    .barres { display: flex; align-items: end; justify-content: center; gap: 2px; }
    .barres i { display: block; width: 40%; min-height: 2px; border-radius: 3px 3px 0 0; }
    i.rec { background: #0f766e; }
    i.dep { background: #d97706; }
    .colonne small { text-align: center; font-size: .66rem; color: var(--muted); }
    .legende { display: flex; align-items: center; gap: .4rem; font-size: .78rem; color: var(--muted); margin: .5rem 0 0; }
    .legende i { display: inline-block; width: .7rem; height: .7rem; border-radius: 2px; margin-left: .4rem; }
    .budgets { list-style: none; padding: 0; margin: 0; display: grid; gap: .6rem; }
    .ligne-budget { display: flex; justify-content: space-between; gap: .6rem; font-size: .88rem; }
    .ligne-budget small { color: var(--muted); font-weight: 400; }
    .ligne-budget strong { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .jauge { height: .45rem; border-radius: 99px; background: #eef2f1; overflow: hidden; margin-top: .25rem; }
    .jauge i { display: block; height: 100%; background: #0f766e; border-radius: 99px; }
    .jauge.proche i { background: #d97706; }
    .jauge.depasse i { background: #c2410c; }
    .jauge.neutre i { background: #64748b; }
    .conso { color: var(--muted); font-size: .72rem; }
    .modes-payes { list-style: none; padding: 0; margin: 0; display: grid; gap: .3rem; font-size: .88rem; }
    .modes-payes li { display: flex; justify-content: space-between; }
    .filtres { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: .6rem; align-items: end; margin-bottom: .8rem; }
    .filtres label, .formulaire label { display: grid; gap: .2rem; font-size: .8rem; font-weight: 600; color: var(--muted); }
    .filtres .large { grid-column: span 2; }
    .boutons { display: flex; gap: .4rem; flex-wrap: wrap; grid-column: 1 / -1; }
    .resume-liste { margin: 0 0 .6rem; font-size: .88rem; }
    .defilement { overflow-x: auto; }
    .ui-table { width: 100%; }
    .ui-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .ui-table .numero { font-size: .76rem; color: var(--muted); white-space: nowrap; }
    .ui-table .sous { display: block; color: var(--muted); font-size: .74rem; font-weight: 400; }
    .ui-table .actions { white-space: nowrap; text-align: right; }
    .ui-table tr.inactif { opacity: .55; }
    .cliquable { cursor: pointer; }
    .cliquable:hover { background: #f6faf9; }
    .choisie { background: #eef7f4; }
    .sans-piece { font-size: .95rem; width: .95rem; height: .95rem; color: #b7791f; vertical-align: middle; margin-left: .2rem; }
    .statut { display: inline-flex; align-items: center; gap: .25rem; padding: .15rem .55rem; border-radius: 99px; font-size: .74rem; font-weight: 700;
      background: #eef2f1; color: #3c5652; white-space: nowrap; }
    .statut mat-icon { font-size: .95rem; width: .95rem; height: .95rem; }
    .statut.A_VALIDER { background: #fff7e8; color: #7a4a00; }
    .statut.VALIDEE { background: #eef2fd; color: #2f4fa8; }
    .statut.PAYEE { background: var(--accent-soft); color: #14564e; }
    .statut.REJETEE, .statut.ANNULEE { background: #fff1f3; color: #842637; }
    .pagination { display: flex; align-items: center; justify-content: center; gap: .8rem; margin-top: .8rem; }
    .formulaire { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
    .formulaire .large { grid-column: 1 / -1; }
    .formulaire.compact { grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); margin-bottom: 1rem; padding: .8rem; border-radius: 12px;
      background: #f7faf9; border: 1px solid var(--line); }
    .formulaire .case { display: flex; align-items: center; gap: .4rem; }
    .formulaire textarea { resize: vertical; }
    .seuil .aide { grid-column: 1 / -1; margin: 0; }
    .fiche { display: grid; gap: .6rem; }
    .fiche .gros { margin: 0; font: 700 1.7rem/1.1 var(--title-font); font-variant-numeric: tabular-nums; }
    .fiche .objet { margin: 0; font-weight: 600; }
    .fiche dl { margin: 0; display: grid; gap: .25rem; font-size: .86rem; }
    .fiche dl div { display: grid; grid-template-columns: 6.5rem 1fr; gap: .4rem; }
    .fiche dt { color: var(--muted); }
    .fiche dd { margin: 0; }
    .circuit { margin: 0; padding-left: 1.1rem; display: grid; gap: .35rem; font-size: .84rem; color: var(--muted); }
    .circuit .fait { color: var(--ink); }
    .circuit .fait::marker { color: #0f766e; }
    .circuit .refus { color: #842637; }
    .piece, .actions-fiche { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
    .piece .aide { margin: 0; }
    .sous-action { margin-top: .2rem; }
    .modes { display: flex; flex-wrap: wrap; gap: .4rem; border: 0; padding: 0; margin: 0; }
    .modes legend { font-weight: 600; margin-bottom: .4rem; font-size: .8rem; color: var(--muted); }
    .modes label { display: inline-flex; grid-auto-flow: column; align-items: center; gap: .3rem; padding: .45rem .7rem; border-radius: 10px;
      border: 1px solid var(--line); background: #fff; cursor: pointer; font-weight: 600; color: var(--ink); }
    .modes label.actif { border-color: var(--accent); background: var(--accent-soft); color: #14564e; }
    .ui-button.petit { padding: .3rem .6rem; min-height: 0; font-size: .8rem; }
    @media (pointer: coarse) { .ui-button.petit { min-height: 2.25rem; } }
    .ui-button.danger { color: #842637; border-color: #ebbec7; }
    app-modale .ui-button.danger[type=submit] { background: #b42335; border-color: #b42335; color: #fff; }
    .fiche-tete { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .details-fiche { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: .55rem 1.2rem; padding: .8rem 1rem; border-radius: 14px;
      background: #f7faf9; border: 1px solid var(--line); }
    .details-fiche div { display: grid; gap: .1rem; }
    .details-fiche .large { grid-column: 1 / -1; }
    .details-fiche dt { color: var(--muted); font-size: .74rem; text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
    .details-fiche dd { margin: 0; font-weight: 600; }
    .circuit .attente { color: #7a4a00; }
    .circuit .attente::marker { color: #d97706; }
    .ui-alerte.petit { display: inline-flex; align-items: center; gap: .35rem; padding: .45rem .7rem; font-size: .85rem; }
    .ui-alerte.petit mat-icon { font-size: 1.1rem; width: 1.1rem; height: 1.1rem; }
    .recap { margin: 0; color: var(--muted); }
    .recap strong { color: var(--ink); }
    .depot { display: flex !important; align-items: center; gap: .7rem; padding: .9rem 1rem; border: 2px dashed #b5dcd1; border-radius: 14px;
      background: #f6fbf9; cursor: pointer; color: #14564e !important; font-weight: 600; position: relative; }
    .depot:hover { border-color: var(--accent); background: var(--accent-soft); }
    .depot.rempli { border-style: solid; border-color: var(--accent); background: var(--accent-soft); }
    .depot input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .ui-choix mat-icon { font-size: 1.15rem; width: 1.15rem; height: 1.15rem; }
    @media (max-width: 560px) { .details-fiche { grid-template-columns: 1fr; } }
    @media print {
      .ui-heading, .ui-onglets, .filtres, .pagination, app-guide { display: none !important; }
      .ui-panel { border: 0; padding: 0; }
      th, td { padding: .3rem .4rem !important; font-size: 8.8pt; border-bottom: 1px solid #c9d6d3; }
      th { white-space: nowrap !important; }
      th:not(.num) { text-align: left; }
      td:first-child { white-space: nowrap !important; }
      .sans-piece { display: none; }
      .num { white-space: nowrap !important; }
    }
  `],
})
export class DepensesComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(DepensesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly statutsInfo = STATUTS_DEPENSE;
  readonly statuts = (Object.keys(STATUTS_DEPENSE) as StatutDepense[]).map(cle => ({cle, libelle: STATUTS_DEPENSE[cle].libelle}));
  readonly modes = MODES_DEPENSE;
  readonly groupes = GROUPES_CATEGORIE;
  readonly peutSaisir = this.auth.isUserAdmin() || this.auth.hasPermission('DEPENSES.CREATE');
  readonly peutValider = this.auth.isUserAdmin() || this.auth.hasPermission('DEPENSES.VALIDER');
  readonly peutPayer = this.auth.isUserAdmin() || this.auth.hasPermission('DEPENSES.PAYER');
  readonly moisCourant = this.aujourdhui().slice(0, 7);

  readonly onglet = signal<Onglet>('tableau');
  readonly tableau = signal<TableauDepenses | null>(null);
  readonly liste = signal<Pagee | null>(null);
  readonly aValider = signal<Depense[]>([]);
  readonly aPayer = signal<Depense[]>([]);
  readonly recurrentes = signal<Recurrente[]>([]);
  readonly fournisseurs = signal<Fournisseur[]>([]);
  readonly portion = new ParPortions();
  readonly categories = signal<Categorie[]>([]);
  readonly services = signal<string[]>(['GENERAL']);
  readonly chargement = signal(false);
  readonly occupe = signal(false);
  readonly erreur = signal('');
  readonly message = signal('');
  /** Fenêtre ouverte : saisie, fiche d'une dépense, ou une action sur elle. */
  readonly modale = signal<'form' | 'detail' | 'payer' | 'rejeter' | 'annuler' | null>(null);
  readonly erreurModale = signal('');
  readonly courante = signal<Depense | null>(null);
  readonly seuilValidation = signal(0);

  readonly categoriesActives = computed(() => this.categories().filter(c => c.actif));
  readonly fournisseursActifs = computed(() => this.fournisseurs().filter(f => f.actif));
  /** Catégories rangées par famille, dans l'ordre du plan de charges. */
  readonly categoriesParGroupe = computed(() => GROUPES_CATEGORIE
    .map(g => ({libelle: g.libelle, categories: this.categoriesActives().filter(c => c.groupe === g.cle)
      .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'))}))
    .filter(g => g.categories.length));
  readonly onglets = computed(() => {
    const t = this.tableau();
    const liste: {cle: Onglet; libelle: string; icone: string; compte?: number}[] = [
      {cle: 'tableau', libelle: 'Tableau de bord', icone: 'monitoring'},
      {cle: 'liste', libelle: 'Toutes les dépenses', icone: 'list_alt'},
    ];
    if (this.peutValider) liste.push({cle: 'valider', libelle: 'À valider', icone: 'hourglass_top', compte: t?.nombreAValider || undefined});
    if (this.peutPayer) liste.push({cle: 'payer', libelle: 'À payer', icone: 'payments', compte: t?.nombreAPayer || undefined});
    liste.push({cle: 'recurrentes', libelle: 'Charges mensuelles', icone: 'event_repeat', compte: t?.recurrentesAEnregistrer || undefined},
      {cle: 'fournisseurs', libelle: 'Fournisseurs', icone: 'storefront'},
      {cle: 'categories', libelle: 'Catégories et budgets', icone: 'category'});
    return liste;
  });

  mois = this.moisCourant;
  /** Période écrite en tête de la liste imprimée ; la liste affichée est paginée, on le dit sur le papier. */
  periodeListe(): string {
    const j = (d: string) => d.split('-').reverse().join('/'), l = this.liste();
    return `${this.filtres.du ? 'Du ' + j(this.filtres.du) : 'Jusqu’ici'}${this.filtres.au ? ' au ' + j(this.filtres.au) : ''}${l && l.pages > 1 ? ` · feuille ${l.page + 1} sur ${l.pages}` : ''}`;
  }
  filtres = {du: this.moisCourant + '-01', au: this.aujourdhui(), statut: '' as StatutDepense | '', categorie: null as number | null, service: '', recherche: ''};
  formulaire: {id: number | null; demande: DemandeDepense} = {id: null, demande: this.vierge()};
  fichier: File | null = null;
  paiement: {mode: ModePaiementDepense; reference: string} = {mode: 'ESPECES', reference: ''};
  motif = '';
  seuil = 0;
  recurrenteEditee: Partial<Recurrente> | null = null;
  fournisseurEdite: Partial<Fournisseur> | null = null;
  categorieEditee: Partial<Categorie> | null = null;

  ngOnInit(): void {
    this.api.categories().subscribe({next: c => this.categories.set(c), error: e => this.echec(e)});
    this.api.fournisseurs().subscribe({next: f => this.fournisseurs.set(f)});
    this.api.services().subscribe({next: s => this.services.set(s)});
    this.api.parametres().subscribe({next: p => { this.seuilValidation.set(p.seuilValidation); this.seuil = p.seuilValidation; }});
    if (this.route.snapshot.queryParamMap.get('onglet') !== null) this.chargerTableau();
    // Le sous-menu change seulement l'adresse : la page suit les paramètres sans se recharger.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const action = params.get('action');
      const demande = params.get('onglet') as Onglet | null;
      const onglet: Onglet = action === 'charges' ? 'recurrentes'
        : demande && ONGLETS.includes(demande) ? demande : 'tableau';
      const statut = params.get('statut') as StatutDepense | null;
      if (onglet === 'liste') this.filtres.statut = statut && statut in STATUTS_DEPENSE ? statut : '';
      this.afficher(onglet);
      if (action === 'nouvelle' && this.peutSaisir) {
        this.nouvelle();
        this.router.navigate([], {queryParams: {action: null}, queryParamsHandling: 'merge', replaceUrl: true});
      }
      const id = Number(params.get('depense'));
      if (id) this.api.detail(id).subscribe({next: d => this.ouvrir(d)});
    });
  }

  /** Change d'onglet en passant par l'adresse, comme le sous-menu. */
  changer(onglet: Onglet): void {
    this.router.navigate([], {queryParams: {onglet: onglet === 'tableau' ? null : onglet, statut: null, action: null, depense: null}});
  }

  private afficher(onglet: Onglet): void {
    this.portion.debut();
    this.onglet.set(onglet);
    this.erreur.set('');
    switch (onglet) {
      case 'tableau': this.chargerTableau(); break;
      case 'liste': this.chercher(0); break;
      case 'valider': this.api.aValider().subscribe({next: l => this.aValider.set(l), error: e => this.echec(e)}); break;
      case 'payer': this.api.aPayer().subscribe({next: l => this.aPayer.set(l), error: e => this.echec(e)}); break;
      case 'recurrentes': this.api.recurrentes().subscribe({next: l => this.recurrentes.set(l), error: e => this.echec(e)}); break;
      case 'fournisseurs': this.api.fournisseurs().subscribe({next: l => this.fournisseurs.set(l), error: e => this.echec(e)}); break;
      case 'categories': this.api.categories().subscribe({next: l => this.categories.set(l), error: e => this.echec(e)}); break;
    }
  }

  chargerTableau(): void {
    this.chargement.set(true);
    this.api.tableau(this.mois || undefined).pipe(finalize(() => this.chargement.set(false)))
      .subscribe({next: t => this.tableau.set(t), error: e => this.echec(e)});
  }

  chercher(page: number): void {
    this.api.rechercher({...this.filtres, page, taille: 50}).subscribe({next: l => this.liste.set(l), error: e => this.echec(e)});
  }

  /** Après une action, tout ce qui peut avoir changé est rechargé. */
  private rafraichir(d?: Depense): void {
    if (d) this.courante.set(d);
    if (this.onglet() !== 'tableau') this.chargerTableau();
    this.afficher(this.onglet());
  }

  // ----- Saisie -----

  nouvelle(): void {
    this.formulaire = {id: null, demande: this.vierge()};
    this.fichier = null;
    this.courante.set(null);
    this.erreurModale.set('');
    this.modale.set('form');
  }

  modifier(d: Depense): void {
    this.formulaire = {id: d.id, demande: {dateDepense: d.dateDepense, categorieId: d.categorieId, fournisseurId: d.fournisseurId, beneficiaire: d.beneficiaire,
      libelle: d.libelle, montant: d.montant, service: d.service, pieceReference: d.pieceReference, note: d.note}};
    this.fichier = null;
    this.erreurModale.set('');
    this.modale.set('form');
  }

  modifiable(d: Depense): boolean {
    // Le serveur vérifie en plus que c'est le demandeur ou la direction.
    if (d.statut === 'A_VALIDER' || d.statut === 'REJETEE') return this.peutSaisir;
    return d.statut === 'VALIDEE' && this.peutValider;
  }

  fichierChoisi(evenement: Event): void {
    this.fichier = (evenement.target as HTMLInputElement).files?.[0] ?? null;
  }

  seuilInfo(): string {
    const s = this.seuilValidation();
    const m = this.formulaire.demande.montant ?? 0;
    if (!m) return '';
    return s > 0 && m <= s ? 'Petite dépense : elle sera validée d’office et pourra être payée tout de suite.'
      : 'Cette dépense devra être validée par la direction avant d’être payée.';
  }

  enregistrer(): void {
    const demande = this.formulaire.demande;
    const appel: Observable<Depense> = this.formulaire.id ? this.api.modifier(this.formulaire.id, demande) : this.api.creer(demande);
    this.occupe.set(true);
    this.erreur.set('');
    appel.pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: d => {
        const fichier = this.fichier;
        const fin = (x: Depense) => {
          this.message.set(`${x.numero} enregistrée : ${this.statutsInfo[x.statut].libelle.toLowerCase()}.`);
          this.ouvrir(x);
          this.rafraichir(x);
        };
        if (fichier) this.api.joindre(d.id, fichier).subscribe({next: fin, error: e => { this.echec(e); fin(d); }});
        else fin(d);
      },
      error: e => this.echec(e),
    });
  }

  joindre(d: Depense, evenement: Event): void {
    const input = evenement.target as HTMLInputElement;
    const fichier = input.files?.[0];
    if (!fichier) return;
    this.occupe.set(true);
    this.api.joindre(d.id, fichier).pipe(finalize(() => { this.occupe.set(false); input.value = ''; })).subscribe({
      next: x => { this.message.set('Pièce jointe enregistrée.'); this.rafraichir(x); }, error: e => this.echec(e),
    });
  }

  voirPiece(d: Depense): void {
    const fenetre = window.open('', '_blank');
    this.api.justificatif(d.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (fenetre) fenetre.location.href = url; else window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: e => { fenetre?.close(); this.echec(e); },
    });
  }

  // ----- Circuit -----

  ouvrir(d: Depense): void {
    this.courante.set(d);
    this.erreurModale.set('');
    this.modale.set('detail');
  }

  /** Ouvre la fenêtre d'une action (payer, rejeter, annuler) sur une dépense. */
  demander(action: 'payer' | 'rejeter' | 'annuler', d: Depense): void {
    this.courante.set(d);
    this.motif = '';
    this.paiement = {mode: 'ESPECES', reference: ''};
    this.erreurModale.set('');
    this.modale.set(action);
  }

  /** Depuis une action, revient à la fiche si elle était ouverte, sinon ferme. */
  retourFiche(): void {
    this.erreurModale.set('');
    this.modale.set(this.courante() ? 'detail' : null);
  }

  fermerModale(): void {
    this.modale.set(null);
    this.erreurModale.set('');
  }

  valider(d: Depense): void { this.executer(this.api.valider(d.id), `${d.numero} validée : elle peut être payée.`); }

  rejeter(d: Depense): void { this.executer(this.api.rejeter(d.id, this.motif), `${d.numero} rejetée.`); }

  payer(d: Depense): void {
    this.executer(this.api.payer(d.id, this.paiement.mode, this.paiement.mode === 'ESPECES' ? null : this.paiement.reference),
      `${d.numero} payée (${this.mode(this.paiement.mode)}).`);
  }

  annuler(d: Depense): void { this.executer(this.api.annuler(d.id, this.motif), `${d.numero} annulée.`); }

  private executer(appel: Observable<Depense>, texte: string): void {
    this.occupe.set(true);
    this.erreur.set('');
    this.erreurModale.set('');
    appel.pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: d => { this.message.set(texte); this.motif = ''; this.fermerModale(); this.rafraichir(d); },
      error: e => this.echec(e),
    });
  }

  // ----- Charges mensuelles, fournisseurs, catégories -----

  editerRecurrente(r?: Recurrente): void { this.erreurModale.set('');
    this.recurrenteEditee = r ? {...r} : {libelle: '', categorieId: this.categoriesActives()[0]?.id, fournisseurId: null, montant: 0, service: 'GENERAL', jour: 5, actif: true};
  }

  enregistrerRecurrente(): void {
    if (!this.recurrenteEditee) return;
    this.occupe.set(true);
    this.api.enregistrerRecurrente(this.recurrenteEditee).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: () => { this.recurrenteEditee = null; this.message.set('Charge mensuelle enregistrée.'); this.afficher('recurrentes'); this.chargerTableau(); },
      error: e => this.echec(e),
    });
  }

  genererRecurrente(r: Recurrente): void {
    this.occupe.set(true);
    this.api.genererRecurrente(r.id).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: d => { this.message.set(`${r.libelle} enregistrée pour ce mois (${d.numero}).`); this.ouvrir(d); this.rafraichir(d); },
      error: e => this.echec(e),
    });
  }

  editerFournisseur(f?: Fournisseur): void { this.erreurModale.set(''); this.fournisseurEdite = f ? {...f} : {nom: '', actif: true}; }

  enregistrerFournisseur(): void {
    if (!this.fournisseurEdite) return;
    this.occupe.set(true);
    this.api.enregistrerFournisseur(this.fournisseurEdite).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: () => { this.fournisseurEdite = null; this.message.set('Fournisseur enregistré.'); this.afficher('fournisseurs'); },
      error: e => this.echec(e),
    });
  }

  editerCategorie(c?: Categorie): void { this.erreurModale.set(''); this.categorieEditee = c ? {...c} : {libelle: '', compte: '', groupe: 'AUTRE', budgetMensuel: 0, actif: true}; }

  enregistrerCategorie(): void {
    if (!this.categorieEditee) return;
    this.occupe.set(true);
    this.api.enregistrerCategorie(this.categorieEditee).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: () => { this.categorieEditee = null; this.message.set('Catégorie enregistrée.'); this.afficher('categories'); },
      error: e => this.echec(e),
    });
  }

  fixerSeuil(): void {
    this.occupe.set(true);
    this.api.fixerParametres(Number(this.seuil) || 0).pipe(finalize(() => this.occupe.set(false))).subscribe({
      next: p => { this.seuilValidation.set(p.seuilValidation); this.message.set('Seuil de validation enregistré.'); },
      error: e => this.echec(e),
    });
  }

  // ----- Export et impression -----

  exporter(): void {
    this.api.rechercher({...this.filtres, page: 0, taille: 500}).subscribe({
      next: l => {
        const entetes = ['Numéro', 'Date', 'Objet', 'Catégorie', 'Compte', 'Service', 'Fournisseur / bénéficiaire', 'N° facture', 'Montant (FCFA)',
          'Statut', 'Saisie par', 'Validée par', 'Payée par', 'Payée le', 'Mode', 'Référence paiement'];
        const lignes = l.elements.map(d => [d.numero, d.dateDepense, d.libelle, d.categorie, d.compte ?? '', this.service(d.service),
          d.fournisseur ?? d.beneficiaire ?? '', d.pieceReference ?? '', String(d.montant), this.statutsInfo[d.statut].libelle, d.demandeurNom ?? '',
          d.validationOffice ? 'd’office' : d.valideParNom ?? '', d.payeParNom ?? '', d.payeLe ? d.payeLe.slice(0, 10) : '',
          d.modePaiement ? this.mode(d.modePaiement) : '', d.referencePaiement ?? '']);
        const csv = [entetes, ...lignes].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
        const url = URL.createObjectURL(new Blob(['﻿' + csv], {type: 'text/csv;charset=utf-8'}));
        const a = document.createElement('a');
        a.href = url;
        a.download = `depenses-${this.filtres.du}-au-${this.filtres.au}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: e => this.echec(e),
    });
  }

  imprimer(): void { window.print(); }

  // ----- Outils -----

  fcfa(n: number | null | undefined): string { return `${Math.round(n ?? 0).toLocaleString('fr-FR')} FCFA`; }
  service(cle: string): string { return LIBELLES_SERVICE[cle] ?? cle; }
  libelleStatut(statut: StatutDepense): string { return STATUTS_DEPENSE[statut]?.libelle ?? statut; }
  mode(cle: string | null): string { return MODES_DEPENSE.find(m => m.cle === cle)?.libelle ?? cle ?? ''; }
  min(a: number, b: number): number { return Math.min(a, b); }
  part(montant: number, liste: {montant: number}[]): number {
    const max = Math.max(...liste.map(l => l.montant), 1);
    return Math.round(montant * 100 / max);
  }
  hauteur(valeur: number): number {
    const t = this.tableau();
    const max = Math.max(1, ...(t?.douzeMois ?? []).flatMap(m => [m.recettes, m.depenses]));
    return Math.round(valeur * 100 / max);
  }
  moisCourt(mois: string): string {
    const [annee, m] = mois.split('-').map(Number);
    return new Date(annee, m - 1, 1).toLocaleDateString('fr-FR', {month: 'short'}).replace('.', '');
  }

  private vierge(): DemandeDepense {
    return {dateDepense: this.aujourdhui(), categorieId: null, fournisseurId: null, beneficiaire: null, libelle: '', montant: null, service: 'GENERAL',
      pieceReference: null, note: null};
  }

  private aujourdhui(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private echec(e: {status?: number; error?: {detail?: string}}): void {
    this.message.set('');
    const enFenetre = this.modale() !== null || !!this.recurrenteEditee || !!this.fournisseurEdite || !!this.categorieEditee;
    (enFenetre ? this.erreurModale : this.erreur).set(e?.error?.detail ?? (e?.status === 403 ? 'Vous n’avez pas le droit de faire cette action.' : 'Une erreur est survenue. Réessayez.'));
  }
}
