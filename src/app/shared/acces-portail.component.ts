import { coordonnees } from './papier.service';
import { Component, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { StructureService } from '../service/structure.service';
import { ModaleComponent } from './modale.component';

export interface AccesPortail { identifiant: string; motDePasse: string; }
export interface TitulaireAcces { prenom: string; nom: string; numeroDossier?: string | null; }

/**
 * Identifiant et mot de passe provisoire du portail patient, montrés une seule fois après la création de la fiche
 * (ou une réinitialisation), avec une fiche à imprimer et à remettre au patient.
 */
@Component({
  selector: 'app-acces-portail',
  standalone: true,
  imports: [ModaleComponent, MatIconModule],
  template: `
    <app-modale [ouverte]="!!acces()" titre="Accès au portail du patient" icone="key" largeur="32rem"
      [sousTitre]="titulaire() ? titulaire()!.prenom + ' ' + titulaire()!.nom + (titulaire()!.numeroDossier ? ' · ' + titulaire()!.numeroDossier : '') : ''"
      (fermee)="fermee.emit()">
      @if (acces(); as a) {
        <div class="acces">
          <p class="ligne"><span>Identifiant</span><strong>{{ a.identifiant }}</strong></p>
          <p class="ligne"><span>Mot de passe provisoire</span><strong>{{ a.motDePasse }}</strong></p>
        </div>
        <p class="note"><mat-icon aria-hidden="true">info</mat-icon>
          Imprimez cette fiche et remettez-la au patient. Il pourra aussi se connecter avec son numéro de téléphone.
          À sa première connexion, il devra choisir son propre mot de passe. Ce mot de passe provisoire ne sera plus affiché.</p>
      }
      <ng-container actions>
        <button class="ui-button" type="button" (click)="fermee.emit()">Fermer</button>
        <button class="ui-button primary" type="button" (click)="imprimer()">
          <mat-icon aria-hidden="true">print</mat-icon> Imprimer la fiche d'accès</button>
      </ng-container>
    </app-modale>
  `,
  styles: [`
    .acces { display: grid; gap: .5rem; padding: .9rem 1rem; border: 1px dashed var(--accent, #0f766e); border-radius: 14px; background: var(--accent-soft, #e6f4f1); }
    .ligne { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; margin: 0; }
    .ligne span { color: var(--muted, #5b716d); }
    .ligne strong { font: 700 1.25rem ui-monospace, Consolas, monospace; letter-spacing: .04em; }
    .note { display: flex; gap: .5rem; margin: .9rem 0 0; color: var(--muted, #5b716d); font-size: .9rem; }
    .note mat-icon { flex: none; color: var(--accent, #0f766e); }
  `],
})
export class AccesPortailComponent {
  private readonly structures = inject(StructureService);
  readonly acces = input<AccesPortail | null>(null);
  readonly titulaire = input<TitulaireAcces | null>(null);
  readonly fermee = output<void>();
  private etablissement = '';
  private contact = '';

  constructor() {
    this.structures.lire().subscribe({next: s => { this.etablissement = s.nom ?? ''; this.contact = coordonnees(s).slice(0, 2).join(' · '); }, error: () => {}});
  }

  /** Imprime une fiche autonome (dans un cadre caché) : ni menus ni reste de la page. */
  imprimer(): void {
    const a = this.acces(), t = this.titulaire();
    if (!a) return;
    const e = (texte: string) => texte.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]!));
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche d'accès</title><style>
      @page { size: A5; margin: 14mm; } body { font: 12pt system-ui, Arial, sans-serif; color: #12302c; }
      h1 { font-size: 15pt; margin: 0 0 2mm; } .etab { color: #5b716d; margin: 0 0 8mm; }
      .cadre { border: 1.5pt dashed #0f766e; border-radius: 4mm; padding: 6mm; margin: 6mm 0; }
      .l { display: flex; justify-content: space-between; margin: 3mm 0; } .l b { font: 700 16pt Consolas, monospace; letter-spacing: .5pt; }
      ol { padding-left: 5mm; line-height: 1.5; } small { color: #5b716d; }</style></head><body>
      <h1>Votre accès au portail patient</h1><p class="etab">${e(this.etablissement || 'Keneyaso')}${this.contact ? '<br>' + e(this.contact) : ''}</p>
      <p><b>${e(t ? t.prenom + ' ' + t.nom : '')}</b>${t?.numeroDossier ? ' · Dossier ' + e(t.numeroDossier) : ''}</p>
      <div class="cadre"><div class="l"><span>Identifiant</span><b>${e(a.identifiant)}</b></div>
        <div class="l"><span>Mot de passe provisoire</span><b>${e(a.motDePasse)}</b></div></div>
      <ol><li>Ouvrez l'application Keneyaso et choisissez « Espace patient ».</li>
        <li>Saisissez l'identifiant ci-dessus (ou votre numéro de téléphone) et le mot de passe provisoire.</li>
        <li>Choisissez tout de suite votre propre mot de passe : il vous sera demandé à la première connexion.</li></ol>
      <p><small>Gardez cette fiche pour vous. Mot de passe oublié : demandez un nouvel accès à l'accueil.</small></p>
      <p><small>Remise le ${e(new Date().toLocaleDateString('fr-FR'))}</small></p></body></html>`;
    const cadre = document.createElement('iframe');
    cadre.setAttribute('aria-hidden', 'true');
    cadre.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(cadre);
    const doc = cadre.contentDocument!;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      cadre.contentWindow?.focus();
      cadre.contentWindow?.print();
      setTimeout(() => cadre.remove(), 1000);
    }, 150);
  }
}
