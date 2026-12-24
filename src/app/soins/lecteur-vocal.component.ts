import { Component, computed, inject, input, OnDestroy, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ConsignesService, minutage } from '../service/consignes.service';
import { messageErreur } from '../shared/message-erreur';
import { urlDuSon } from './enregistreur-vocal';

/** Lecteur d'un message vocal : un gros bouton, la barre qui avance, la durée. Le son n'est chargé qu'à l'écoute. */
@Component({
  selector: 'app-lecteur-vocal',
  standalone: true,
  imports: [MatIconModule],
  template: `
<button type="button" class="jouer" (click)="basculer()" [disabled]="chargement()"
        [attr.aria-label]="lecture() ? 'Mettre en pause' : 'Écouter le message'">
  <mat-icon aria-hidden="true">{{ chargement() ? 'hourglass_empty' : lecture() ? 'pause' : 'play_arrow' }}</mat-icon></button>
<div class="piste">
  <div class="barre" (click)="aller($event)"><span [style.width.%]="avance() * 100"></span></div>
  <small>{{ lecture() || position() ? minutes(position()) + ' / ' : '' }}{{ minutes(duree()) }}</small>
</div>
@if (position() > 0 && !lecture()) {
  <button type="button" class="ui-button ui-icone" (click)="reprendre()" title="Réécouter depuis le début" aria-label="Réécouter depuis le début">
    <mat-icon aria-hidden="true">replay</mat-icon></button>
}
@if (erreur()) { <p role="alert">{{ erreur() }}</p> }`,
  styles: [`
    :host { display: flex; align-items: center; flex-wrap: wrap; gap: .7rem; padding: .5rem .7rem; border-radius: 14px; background: var(--accent-soft, #e2f4ef); }
    .jouer { display: grid; place-items: center; flex: none; width: 3rem; height: 3rem; border: 0; border-radius: 50%; background: var(--accent);
      color: #fff; cursor: pointer; box-shadow: 0 4px 12px #0f2b2a26; }
    .jouer:hover:not(:disabled) { filter: brightness(.92); }
    .jouer:focus-visible { outline: 3px solid #0f766e66; outline-offset: 2px; }
    .jouer mat-icon { font-size: 1.8rem; width: 1.8rem; height: 1.8rem; }
    .piste { flex: 1; min-width: 7rem; display: grid; gap: .25rem; }
    .barre { height: 10px; border-radius: 6px; background: #fff; overflow: hidden; cursor: pointer; }
    .barre span { display: block; height: 100%; border-radius: 6px; background: var(--accent); transition: width .15s linear; }
    small { color: var(--muted); font-variant-numeric: tabular-nums; }
    p { flex-basis: 100%; margin: 0; color: #b42318; font-size: .88rem; }
  `],
})
export class LecteurVocalComponent implements OnDestroy {
  private readonly consignes = inject(ConsignesService);
  /** Consigne du serveur à écouter… */
  readonly consigneId = input<number | null>(null);
  /** …ou réponse à une consigne… */
  readonly messageId = input<number | null>(null);
  /** …ou son déjà présent sur le poste (relecture avant l'envoi, message gardé pendant une coupure). */
  readonly url = input<string | null>(null);
  readonly son = input<{type: string; contenu: string} | null>(null);
  readonly duree = input<number | null>(0);
  /** Le message a été écouté jusqu'au bout au moins une fois. */
  readonly ecoute = output<void>();

  readonly chargement = signal(false);
  readonly lecture = signal(false);
  readonly position = signal(0);
  readonly erreur = signal('');
  readonly avance = computed(() => Math.min(1, this.position() / Math.max(1, this.duree() ?? 1)));
  readonly minutes = minutage;
  private audio?: HTMLAudioElement;
  private urlCreee?: string;

  async basculer(): Promise<void> {
    if (this.lecture()) { this.audio?.pause(); return; }
    this.erreur.set('');
    try {
      const audio = await this.preparer();
      if (audio) await audio.play();
    } catch (e) {
      this.chargement.set(false);
      this.erreur.set(messageErreur(e, (e as {status?: number})?.status === 0
        ? 'Hors connexion : ce message n’avait pas encore été reçu sur ce poste.' : 'Ce message ne peut pas être lu ici.'));
    }
  }

  async reprendre(): Promise<void> {
    if (this.audio) this.audio.currentTime = 0;
    this.position.set(0);
    await this.basculer();
  }

  aller(e: MouseEvent): void {
    const largeur = (e.currentTarget as HTMLElement).clientWidth;
    if (!this.audio || !largeur) return;
    this.audio.currentTime = Math.max(0, Math.min(1, e.offsetX / largeur)) * (this.duree() ?? 0);
    this.position.set(this.audio.currentTime);
  }

  ngOnDestroy(): void {
    this.audio?.pause();
    if (this.urlCreee) URL.revokeObjectURL(this.urlCreee);
  }

  private async preparer(): Promise<HTMLAudioElement | null> {
    if (this.audio) return this.audio;
    let url = this.url();
    if (!url) {
      let son = this.son();
      if (!son) {
        const id = this.consigneId(), message = this.messageId();
        if (id === null && message === null) return null;
        this.chargement.set(true);
        son = await firstValueFrom(message !== null ? this.consignes.audioMessage(message) : this.consignes.audio(id!));
        this.chargement.set(false);
      }
      url = this.urlCreee = urlDuSon(son.type, son.contenu);
    }
    const audio = new Audio(url);
    audio.onplay = () => this.lecture.set(true);
    audio.onpause = () => this.lecture.set(false);
    audio.ontimeupdate = () => this.position.set(audio.currentTime);
    audio.onended = () => { this.lecture.set(false); this.position.set(this.duree() ?? audio.currentTime); this.ecoute.emit(); };
    return this.audio = audio;
  }
}
