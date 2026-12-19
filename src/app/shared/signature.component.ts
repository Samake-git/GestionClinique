import { afterNextRender, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Cadre de signature au doigt, au stylet ou à la souris. Émet l'image (PNG) à chaque trait, ou '' quand on efface. */
@Component({
  selector: 'app-signature',
  standalone: true,
  imports: [MatIconModule],
  template: `
<div class="cadre" [class.vide]="vide()">
  <canvas #toile (pointerdown)="debut($event)" (pointermove)="trait($event)" (pointerup)="fin()" (pointerleave)="fin()" (pointercancel)="fin()"
          role="img" [attr.aria-label]="libelle()"></canvas>
  @if (vide()) { <span class="invite">{{ libelle() }}</span> }
  <span class="ligne" aria-hidden="true"></span>
  <button type="button" class="effacer" (click)="effacer()" [disabled]="vide()"><mat-icon aria-hidden="true">ink_eraser</mat-icon> Effacer</button>
</div>`,
  styles: [`
    :host { display: block; }
    .cadre { position: relative; height: 10rem; border: 1.5px dashed var(--control-line, #829b98); border-radius: 12px; background: #fff; touch-action: none; }
    .cadre:not(.vide) { border-style: solid; border-color: var(--accent, #09665c); }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; border-radius: 12px; }
    .invite { position: absolute; inset: 0; display: grid; place-items: center; color: #8a9a98; pointer-events: none; font-size: .9rem; }
    .ligne { position: absolute; left: 1.2rem; right: 1.2rem; bottom: 2.2rem; border-bottom: 1px solid #d5dfdc; pointer-events: none; }
    .effacer { position: absolute; right: .4rem; top: .4rem; display: inline-flex; align-items: center; gap: .25rem; border: 1px solid var(--line, #d8e3e0);
      background: #fff; border-radius: 8px; padding: .25rem .5rem; font-size: .8rem; cursor: pointer; color: var(--muted, #4b6264); }
    .effacer:disabled { opacity: .4; cursor: default; }
    .effacer mat-icon { font-size: 1rem; width: 1rem; height: 1rem; }
  `],
})
export class SignatureComponent {
  readonly libelle = input('Signez ici');
  readonly signee = output<string>();
  readonly vide = signal(true);
  private readonly toile = viewChild.required<ElementRef<HTMLCanvasElement>>('toile');
  private dessin = false;
  private dernier: {x: number; y: number} | null = null;

  constructor() { afterNextRender(() => this.preparer()); }

  private preparer(): void {
    const c = this.toile().nativeElement;
    const r = c.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(r.width * ratio));
    c.height = Math.max(1, Math.round(r.height * ratio));
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b2b4a';
  }

  private point(e: PointerEvent) {
    const r = this.toile().nativeElement.getBoundingClientRect();
    return {x: e.clientX - r.left, y: e.clientY - r.top};
  }

  debut(e: PointerEvent): void {
    if (this.toile().nativeElement.width <= 1) this.preparer();
    this.dessin = true;
    this.dernier = this.point(e);
    this.toile().nativeElement.setPointerCapture?.(e.pointerId);
  }

  trait(e: PointerEvent): void {
    if (!this.dessin || !this.dernier) return;
    const p = this.point(e);
    const ctx = this.toile().nativeElement.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(this.dernier.x, this.dernier.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    this.dernier = p;
    this.vide.set(false);
  }

  fin(): void {
    if (!this.dessin) return;
    this.dessin = false;
    this.dernier = null;
    if (!this.vide()) this.signee.emit(this.toile().nativeElement.toDataURL('image/png'));
  }

  effacer(): void {
    const c = this.toile().nativeElement;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    this.vide.set(true);
    this.signee.emit('');
  }
}
