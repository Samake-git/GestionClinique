import { Component, inject, Injectable } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { map, Observable } from 'rxjs';

export interface OptionsConfirmation {
  titre: string;
  texte: string;
  /** Libellé du bouton de confirmation, par exemple « Supprimer ». */
  bouton?: string;
  /** Action destructive (suppression, annulation) : couleurs d'alerte. */
  danger?: boolean;
  icone?: string;
  /** Si renseigné, un motif est demandé et renvoyé (annulation d'un règlement par exemple). */
  motif?: string;
}

@Component({
  standalone: true,
  imports: [FormsModule, MatIconModule],
  template: `
    <form class="confirmation" [class.danger]="o.danger" (ngSubmit)="valider()">
      <span class="pastille"><mat-icon aria-hidden="true">{{ o.icone || (o.danger ? 'delete_outline' : 'help_outline') }}</mat-icon></span>
      <h2>{{ o.titre }}</h2>
      <p>{{ o.texte }}</p>
      @if (o.motif) {
        <label class="champ">{{ o.motif }}
          <textarea name="motif" [(ngModel)]="motif" required maxlength="300" rows="2" cdkFocusInitial></textarea></label>
      }
      <div class="boutons">
        <button type="button" class="ui-button" (click)="ref.close(null)">Retour</button>
        <button type="submit" class="ui-button" [class.danger]="o.danger" [class.primary]="!o.danger"
          [disabled]="!!o.motif && !motif.trim()">{{ o.bouton || 'Confirmer' }}</button>
      </div>
    </form>
  `,
  styles: [`
    .confirmation { display: grid; justify-items: center; gap: .6rem; padding: 1.6rem 1.6rem 1.3rem; text-align: center; width: min(26rem, 88vw); }
    .pastille { display: grid; place-items: center; width: 3.4rem; height: 3.4rem; border-radius: 50%;
      background: var(--accent-soft); color: var(--accent); box-shadow: 0 0 0 8px #e2f4ef70; margin-bottom: .3rem; }
    .danger .pastille { background: #fde9ec; color: #b42335; box-shadow: 0 0 0 8px #fde9ec80; }
    .pastille mat-icon { font-size: 1.7rem; width: 1.7rem; height: 1.7rem; }
    h2 { margin: 0; font: 700 1.2rem/1.25 var(--title-font); color: var(--ink); }
    p { margin: 0; color: var(--muted); line-height: 1.5; }
    .champ { display: grid; gap: .35rem; width: 100%; text-align: left; font-weight: 650; font-size: .9rem; }
    textarea { padding: .65rem .75rem; border: 1px solid var(--line); border-radius: 10px; font: inherit; resize: vertical; }
    .boutons { display: flex; gap: .6rem; width: 100%; margin-top: .6rem; }
    .boutons .ui-button { flex: 1; justify-content: center; min-height: 44px; white-space: nowrap; }
    .boutons .ui-button.danger { background: #b42335; border-color: #b42335; color: #fff; }
    .boutons .ui-button.danger:hover:not(:disabled) { background: #951b2b; border-color: #951b2b; color: #fff; }
    .boutons .ui-button.danger:disabled { opacity: .5; }
  `],
})
export class ConfirmationDialogComponent {
  readonly o = inject<OptionsConfirmation>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<ConfirmationDialogComponent, string | null>);
  motif = '';
  valider(): void { this.ref.close(this.o.motif ? this.motif.trim() : 'ok'); }
}

/** Confirmation en fenêtre modale, à la place de window.confirm. */
@Injectable({providedIn: 'root'})
export class ConfirmationService {
  private readonly dialog = inject(MatDialog);

  /** Renvoie true si l'utilisateur confirme. */
  confirmer(options: OptionsConfirmation): Observable<boolean> {
    return this.ouvrir(options).pipe(map(r => r !== null && r !== undefined));
  }

  /** Demande un motif ; renvoie le motif saisi, ou null si l'utilisateur renonce. */
  motif(options: OptionsConfirmation & {motif: string}): Observable<string | null> {
    return this.ouvrir(options).pipe(map(r => r ?? null));
  }

  private ouvrir(options: OptionsConfirmation): Observable<string | null | undefined> {
    return this.dialog.open<ConfirmationDialogComponent, OptionsConfirmation, string | null>(ConfirmationDialogComponent, {
      data: options, panelClass: 'keneyaso-confirmation', backdropClass: 'keneyaso-voile', autoFocus: options.motif ? 'textarea' : 'button.ui-button:not(.danger)',
      restoreFocus: true,
    }).afterClosed();
  }
}
