import { ChangeDetectorRef, DestroyRef, inject, signal, WritableSignal } from '@angular/core';

/**
 * Longue liste : les premières lignes tout de suite (un petit téléphone met vingt secondes à en dessiner cinq cents), la suite à la
 * demande, et tout pour imprimer. À créer dans un champ du composant ; le tableau parcourt `portion.de(liste)`.
 */
export class ParPortions {
  private readonly montres: WritableSignal<number>;

  constructor(private readonly pas = 60) {
    this.montres = signal(pas);
    if (typeof window === 'undefined') return;
    const vue = inject(ChangeDetectorRef);
    let avant = pas;
    const tout = () => { avant = this.montres(); this.montres.set(Infinity); vue.detectChanges(); };
    const retour = () => this.montres.set(avant);
    window.addEventListener('beforeprint', tout);
    window.addEventListener('afterprint', retour);
    inject(DestroyRef).onDestroy(() => { window.removeEventListener('beforeprint', tout); window.removeEventListener('afterprint', retour); });
  }

  de<T>(liste: readonly T[]): readonly T[] { return liste.length > this.montres() ? liste.slice(0, this.montres()) : liste; }
  reste(liste: readonly unknown[]): number { return Math.max(0, liste.length - this.montres()); }
  suite(): void { this.montres.update(n => n + 4 * this.pas); }
  debut(): void { this.montres.set(this.pas); }
}
