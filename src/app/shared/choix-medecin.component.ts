import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AgendaService, Medecin, metierMedecin, nomMedecin } from '../service/agenda.service';

/**
 * Choix d'un médecin en voyant qui il est : spécialité, service, et combien de patients il a déjà aujourd'hui.
 * Au-delà de six, une recherche (nom, spécialité ou service) apparaît.
 */
@Component({
  selector: 'app-choix-medecin',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <fieldset>
      <legend>{{ libelle() }}</legend>
      @if (medecins().length > 6) {
        <span class="saisie"><mat-icon aria-hidden="true">search</mat-icon>
          <input type="search" [value]="terme()" (input)="terme.set($any($event.target).value)" maxlength="80"
                 placeholder="Nom, spécialité ou service" aria-label="Rechercher un médecin" autocomplete="off"></span>
      }
      <div class="cartes" role="radiogroup" [attr.aria-label]="libelle()">
        @if (facultatif()) {
          <button type="button" role="radio" class="carte" [class.actif]="!medecinId()" [attr.aria-checked]="!medecinId()" (click)="medecinChange.emit(null)">
            <span class="avatar neutre"><mat-icon aria-hidden="true">groups</mat-icon></span>
            <span class="qui"><strong>{{ facultatif() }}</strong>@if (aideFacultatif()) { <small>{{ aideFacultatif() }}</small> }</span></button>
        }
        @for (m of visibles(); track m.id) {
          <button type="button" role="radio" class="carte" [class.actif]="medecinId() === m.id" [attr.aria-checked]="medecinId() === m.id" (click)="medecinChange.emit(m)">
            <span class="avatar" aria-hidden="true">{{ (m.prenom || '')[0] }}{{ (m.nom || '')[0] }}</span>
            <span class="qui"><strong>{{ nom(m) }}{{ m.moi ? ' (moi)' : '' }}</strong>
              <small>{{ metier(m) }}</small>
              <small class="charge" [class.libre]="!m.enAttente && !m.enCharge">{{ charge(m) }}</small></span></button>
        }
      </div>
      @if (etat()) { <p class="etat" role="status">{{ etat() }}</p> }
    </fieldset>`,
  styles: [`
    :host { display: block; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; display: grid; gap: .5rem; }
    legend { padding: 0; margin-bottom: .35rem; font-weight: 600; font-size: .875rem; }
    .saisie { position: relative; display: block; }
    .saisie mat-icon { position: absolute; left: .7rem; top: 50%; transform: translateY(-50%); color: var(--muted); font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .saisie input { width: 100%; padding-left: 2.3rem; }
    .cartes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: .45rem; max-height: 16rem; overflow: auto; padding: 2px; }
    .carte { display: flex; align-items: center; gap: .6rem; padding: .55rem .65rem; border: 1px solid var(--line); border-radius: 12px; background: #fff;
      font: inherit; color: var(--ink); text-align: left; cursor: pointer; }
    .carte:hover { border-color: var(--accent); }
    .carte:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .carte.actif { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
    .avatar { display: grid; place-items: center; flex: none; width: 2.3rem; height: 2.3rem; border-radius: 50%; background: var(--accent); color: #fff;
      font-weight: 700; font-size: .8rem; text-transform: uppercase; }
    .avatar.neutre { background: #e6eeec; color: #36524e; }
    .qui { display: grid; min-width: 0; line-height: 1.3; }
    .qui strong { font-size: .92rem; }
    .qui small { color: var(--muted); font-size: .78rem; }
    .qui .charge { color: #7a5200; font-weight: 600; }
    .qui .charge.libre { color: #1c5d34; }
    .etat { margin: 0; color: var(--muted); font-size: .88rem; }
  `],
})
export class ChoixMedecinComponent implements OnInit {
  private readonly agenda = inject(AgendaService);
  readonly libelle = input('Médecin');
  readonly medecinId = input<number | null>(null);
  /** Libellé du choix « aucun médecin précis » ; vide : un médecin est obligatoire. */
  readonly facultatif = input('');
  /** Précision sous le choix « aucun médecin ». */
  readonly aideFacultatif = input('');
  readonly sagesFemmes = input(false);
  /** « jour » : patients et rendez-vous du jour de chaque médecin ; « rien » : quand on choisit pour une autre date. */
  readonly montre = input<'jour' | 'rien'>('jour');
  readonly medecinChange = output<Medecin | null>();
  readonly nom = nomMedecin;
  readonly medecins = signal<Medecin[]>([]);
  readonly terme = signal('');
  readonly chargement = signal(true);
  readonly echec = signal(false);
  readonly visibles = computed(() => {
    const t = simple(this.terme());
    return this.medecins().filter(m => !t || simple(`${m.prenom} ${m.nom} ${m.specialite ?? ''} ${m.service ?? ''} ${this.metier(m)}`).includes(t));
  });
  readonly etat = computed(() => this.chargement() ? 'Chargement des médecins…' : this.echec() ? 'La liste des médecins n’a pas pu être chargée.'
    : !this.medecins().length ? 'Aucun compte de médecin n’est actif. La direction en crée dans « Comptes du personnel ».'
    : !this.visibles().length ? 'Aucun médecin ne correspond.' : '');

  ngOnInit(): void {
    this.agenda.medecins(this.sagesFemmes()).subscribe({
      next: liste => { this.medecins.set(liste); this.chargement.set(false); },
      error: () => { this.echec.set(true); this.chargement.set(false); },
    });
  }

  metier(m: Medecin): string {
    const metier = metierMedecin(m);
    return m.service && simple(m.service) !== simple(metier) ? `${metier} · ${m.service}` : metier;
  }

  charge(m: Medecin): string {
    if (this.montre() === 'rien') return '';
    const parties = [];
    if (m.enCharge) parties.push(`${m.enCharge} en consultation`);
    if (m.enAttente) parties.push(`${m.enAttente} en attente`);
    if (m.rendezVous) parties.push(`${m.rendezVous} rendez-vous`);
    return parties.length ? parties.join(' · ') + ' aujourd’hui' : 'Libre pour le moment';
  }
}

function simple(t: string): string { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
