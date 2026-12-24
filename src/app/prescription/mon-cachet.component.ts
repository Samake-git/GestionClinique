import { Component, DestroyRef, inject, input, output, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';
import { PrescriptionService } from '../service/prescription.service';
import { ModaleComponent } from '../shared/modale.component';
import { messageErreur } from '../shared/message-erreur';

/** Le médecin dépose son propre cachet, imprimé sous sa signature ; celui de la clinique reste à part. */
@Component({
  selector: 'app-mon-cachet',
  standalone: true,
  imports: [MatIconModule, ModaleComponent],
  template: `
    <app-modale [ouverte]="ouverte()" titre="Mon cachet" sousTitre="Imprimé sous votre signature, sur vos ordonnances"
      icone="approval" largeur="34rem" [occupee]="occupe" (fermee)="fermee.emit()">
      <div class="cachet">
        <div class="apercu" [class.vide]="!image">
          @if (image) { <img [src]="image" alt="Votre cachet actuel"> }
          @else if (chargement) { <span>Chargement…</span> }
          @else { <mat-icon aria-hidden="true">approval</mat-icon><span>Aucun cachet personnel.<br>Le cachet de la clinique est utilisé.</span> }
        </div>
        <p class="ui-info">Photographiez ou scannez votre cachet sur fond blanc, recadrez-le, puis enregistrez-le en PNG (2 Mo au plus).
          Sur l’ordonnance, votre cachet apparaît sous votre signature et celui de la clinique à côté.</p>
        <label class="ui-button primary choisir">
          <mat-icon aria-hidden="true">upload</mat-icon> {{ image ? 'Remplacer mon cachet' : 'Ajouter mon cachet' }}
          <input type="file" accept="image/png" (change)="deposer($event)" [disabled]="occupe">
        </label>
        @if (erreur) { <p class="ui-alerte" role="alert">{{ erreur }}</p> }
        @if (message) { <p class="ok" role="status">{{ message }}</p> }
      </div>
      <ng-container actions>
        @if (image) {
          <button class="ui-button danger" type="button" (click)="retirer()" [disabled]="occupe">Retirer</button>
        }
        <button class="ui-button" type="button" (click)="fermee.emit()" [disabled]="occupe">Fermer</button>
      </ng-container>
    </app-modale>`,
  styles: [`
    .cachet { display: grid; gap: .9rem; }
    .apercu { display: grid; place-items: center; min-height: 10rem; padding: 1rem; border: 1px dashed var(--line); border-radius: 14px; background: #fff; }
    .apercu img { max-width: 100%; max-height: 12rem; object-fit: contain; }
    .apercu.vide { gap: .4rem; color: var(--muted); text-align: center; background: var(--surface-muted); }
    .apercu.vide mat-icon { font-size: 2.2rem; width: 2.2rem; height: 2.2rem; }
    .choisir { position: relative; justify-self: start; cursor: pointer; }
    .choisir input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .ok { margin: 0; color: #0d5c52; font-weight: 600; }
  `],
})
export class MonCachetComponent {
  private readonly prescriptions = inject(PrescriptionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ouverte = input(false);
  readonly fermee = output<void>();

  image: string | null = null;
  chargement = false;
  occupe = false;
  erreur = '';
  message = '';

  constructor() {
    effect(() => { if (this.ouverte()) this.charger(); }, {allowSignalWrites: true});
    this.destroyRef.onDestroy(() => this.liberer());
  }

  charger(): void {
    this.erreur = '';
    this.message = '';
    this.chargement = true;
    this.prescriptions.monCachet().pipe(finalize(() => this.chargement = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: image => { this.liberer(); this.image = URL.createObjectURL(image); },
      error: () => this.liberer(),
    });
  }

  deposer(evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (!fichier) return;
    if (fichier.type !== 'image/png' || fichier.size > 2_000_000) {
      this.erreur = 'Choisissez une image PNG de 2 Mo au plus.';
      return;
    }
    this.occupe = true;
    this.erreur = '';
    this.prescriptions.deposerCachet(fichier).pipe(finalize(() => this.occupe = false)).subscribe({
      next: () => { this.charger(); this.message = 'Cachet enregistré. Il figurera sur vos prochaines impressions.'; },
      error: erreur => this.erreur = erreur?.error?.detail ?? 'Enregistrement impossible. Vérifiez le fichier et réessayez.',
    });
  }

  retirer(): void {
    this.occupe = true;
    this.prescriptions.retirerCachet().pipe(finalize(() => this.occupe = false)).subscribe({
      next: () => { this.liberer(); this.message = 'Cachet retiré : celui de la clinique sera utilisé.'; },
      error: e => this.erreur = messageErreur(e, 'Impossible de retirer le cachet.'),
    });
  }

  private liberer(): void {
    if (this.image) URL.revokeObjectURL(this.image);
    this.image = null;
  }
}
