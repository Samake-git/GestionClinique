import { jetonWeb } from '../service/session-web';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, HostListener, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { libelleAge, libelleSexe } from './identite';

export interface IdentificationPatient {
  id: number; numeroDossier?: string | null; nom: string; prenom: string; sexe?: string | null; age?: number | null;
  ageEstime: boolean; dateNaissance?: string | null; telephone?: string | null; adresse?: string | null; profession?: string | null;
  contactUrgenceNom?: string | null; contactUrgenceTelephone?: string | null; contactUrgenceLien?: string | null;
  groupeSanguin?: string | null; derniereVisite?: string | null; derniereVisiteMotif?: string | null;
}

/**
 * Icône « ? » à côté d'un nom : un clic affiche de quoi être sûr que c'est la bonne personne (date de naissance,
 * téléphone, adresse, personne à prévenir, dernière visite). Rien n'est chargé tant qu'on ne clique pas.
 */
@Component({
  selector: 'app-fiche-identite',
  standalone: true,
  imports: [MatIconModule, DatePipe],
  template: `
    <button type="button" class="aide" (click)="basculer($event)" [attr.aria-expanded]="ouverte"
            [attr.aria-label]="'Autres informations pour reconnaître ' + (nom() || 'ce patient')" title="Est-ce bien cette personne ?">
      <mat-icon aria-hidden="true">help_outline</mat-icon></button>
    @if (ouverte) {
      <div class="bulle" role="dialog" aria-label="Fiche d'identification" [style.top.px]="haut" [style.left.px]="gauche"
           (click)="$event.stopPropagation()">
        @if (fiche; as f) {
          <header><strong>{{ f.prenom }} {{ f.nom }}</strong><span class="numero">{{ f.numeroDossier || 'Fiche nº ' + f.id }}</span></header>
          <dl>
            <dt>Sexe, âge</dt><dd>{{ sexe(f) || '—' }}{{ age(f) ? ' · ' + age(f) : '' }}</dd>
            <dt>Naissance</dt><dd>{{ f.dateNaissance ? (f.dateNaissance | date:'dd/MM/yyyy') : (f.ageEstime ? 'Date inconnue (âge estimé)' : '—') }}</dd>
            <dt>Téléphone</dt><dd>{{ f.telephone || '—' }}</dd>
            <dt>Adresse</dt><dd>{{ f.adresse || '—' }}</dd>
            @if (f.profession) { <dt>Profession</dt><dd>{{ f.profession }}</dd> }
            <dt>À prévenir</dt><dd>{{ f.contactUrgenceNom || '—' }}{{ f.contactUrgenceLien ? ' (' + f.contactUrgenceLien + ')' : '' }}{{ f.contactUrgenceTelephone ? ' · ' + f.contactUrgenceTelephone : '' }}</dd>
            @if (f.groupeSanguin) { <dt>Groupe sanguin</dt><dd class="sang">{{ f.groupeSanguin }}</dd> }
            <dt>Dernière visite</dt><dd>{{ f.derniereVisite ? (f.derniereVisite | date:'dd/MM/yyyy') : 'Aucune' }}{{ f.derniereVisiteMotif ? ' · ' + f.derniereVisiteMotif : '' }}</dd>
          </dl>
        } @else if (erreur) { <p role="alert">{{ erreur }}</p> } @else { <p role="status">Chargement…</p> }
      </div>
    }
  `,
  styles: [`
    :host { display: inline-flex; vertical-align: middle; }
    .aide { display: inline-grid; place-items: center; width: 1.6rem; height: 1.6rem; padding: 0; border: 1px solid var(--line, #d6e2df);
      border-radius: 50%; background: #fff; color: var(--accent, #0f766e); cursor: pointer; }
    .aide:hover, .aide[aria-expanded=true] { background: var(--accent-soft, #e6f4f1); border-color: var(--accent, #0f766e); }
    .aide mat-icon { font-size: 1.05rem; width: 1.05rem; height: 1.05rem; }
    @media (pointer: coarse) { .aide { width: 2.25rem; height: 2.25rem; } }
    .bulle { position: fixed; z-index: 950; width: min(22rem, 92vw); padding: .8rem .95rem; border: 1px solid var(--line, #d6e2df);
      border-radius: 14px; background: #fff; box-shadow: 0 18px 40px #0b2b2930; color: var(--ink, #12302c); font-size: .88rem; text-align: left; }
    header { display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem .6rem; margin-bottom: .5rem; }
    .numero { padding: .05rem .45rem; border-radius: 6px; background: #eef4f2; color: #36524e; font: 600 .76rem ui-monospace, Consolas, monospace; }
    dl { display: grid; grid-template-columns: 7.2rem 1fr; gap: .3rem .6rem; margin: 0; }
    dt { color: var(--muted, #5b716d); } dd { margin: 0; overflow-wrap: anywhere; }
    .sang { color: #a11c2f; font-weight: 700; }
    p { margin: 0; color: var(--muted, #5b716d); }
  `],
})
export class FicheIdentiteComponent {
  private readonly http = inject(HttpClient);
  private readonly hote = inject(ElementRef<HTMLElement>);
  readonly patientId = input.required<number>();
  readonly nom = input('');
  ouverte = false;
  fiche?: IdentificationPatient;
  erreur = '';
  haut = 0;
  gauche = 0;

  readonly sexe = (f: IdentificationPatient) => libelleSexe(f.sexe);
  readonly age = (f: IdentificationPatient) => libelleAge({dateNaissance: f.dateNaissance, age: f.age, ageEstime: f.ageEstime});

  basculer(evenement: MouseEvent): void {
    evenement.stopPropagation();
    evenement.preventDefault();
    this.ouverte = !this.ouverte;
    if (!this.ouverte) return;
    const cadre = (evenement.currentTarget as HTMLElement).getBoundingClientRect();
    const largeur = Math.min(352, window.innerWidth * .92);
    this.gauche = Math.max(8, Math.min(cadre.left, window.innerWidth - largeur - 8));
    this.haut = cadre.bottom + 300 > window.innerHeight ? Math.max(8, cadre.top - 300) : cadre.bottom + 6;
    if (this.fiche?.id === this.patientId()) return;
    this.fiche = undefined;
    this.erreur = '';
    const jeton = jetonWeb();
    this.http.get<IdentificationPatient>(`/api/medecin/patients/${this.patientId()}/identification`,
      {headers: jeton ? {Authorization: `Bearer ${jeton}`} : {}}).subscribe({
      next: fiche => this.fiche = fiche,
      error: () => this.erreur = 'Informations indisponibles.',
    });
  }

  @HostListener('document:click', ['$event'])
  clicAilleurs(evenement: Event): void {
    if (this.ouverte && !this.hote.nativeElement.contains(evenement.target as Node)) this.ouverte = false;
  }

  @HostListener('document:keydown.escape')
  echap(): void { this.ouverte = false; }

  constructor() {
    // La bulle est placée à l'écran : elle se ferme dès qu'une liste défile (dans la page ou dans un tableau).
    const fermer = () => { if (this.ouverte) this.ouverte = false; };
    document.addEventListener('scroll', fermer, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('scroll', fermer, true));
  }
}
