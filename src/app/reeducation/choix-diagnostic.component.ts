import { Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap } from 'rxjs';
import { CodeCim10, DossierService } from '../service/dossier.service';

/** Recherche d'un diagnostic dans la CIM-10 de l'OMS (code ou mots), pour la prescription et le programme de rééducation. */
@Component({
  selector: 'app-choix-diagnostic',
  standalone: true,
  imports: [FormsModule, MatIconModule],
  template: `
    @if (code) {
      <div class="choisi">
        <b>{{ code }}</b><span>{{ libelle }}</span>
        <button type="button" (click)="effacer()" aria-label="Changer de diagnostic"><mat-icon aria-hidden="true">close</mat-icon></button>
      </div>
    } @else {
      <div class="recherche">
        <mat-icon aria-hidden="true">search</mat-icon>
        <input type="search" [(ngModel)]="terme" (ngModelChange)="frappe.next($event)" name="cim10" autocomplete="off"
          placeholder="Diagnostic CIM-10 : code ou mots (ex. M17, hémiplégie, lombalgie)" aria-label="Rechercher un diagnostic CIM-10">
      </div>
      @if (resultats.length) {
        <ul role="listbox">
          @for (r of resultats; track r.code) {
            <li><button type="button" role="option" (click)="choisir(r)"><b>{{ r.code }}</b><span>{{ r.libelle }}</span></button></li>
          }
        </ul>
      } @else if (terme.trim().length >= 2 && !recherche) {
        <p class="vide">Aucun code trouvé. Essayez un autre mot.</p>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: .3rem; position: relative; }
    .recherche { display: flex; align-items: center; gap: .4rem; padding: 0 .6rem; border: 1px solid var(--control-line); border-radius: 10px; background: #fff; }
    .recherche mat-icon { color: var(--muted); font-size: 1.2rem; width: 1.2rem; height: 1.2rem; }
    .recherche input { flex: 1; min-width: 0; padding: .55rem 0; border: 0; outline: 0; font: inherit; background: none; }
    .recherche:focus-within { border-color: #0e7490; box-shadow: 0 0 0 3px #0e749024; }
    ul { display: grid; max-height: 14rem; margin: 0; padding: .25rem; overflow: auto; list-style: none; border: 1px solid var(--line); border-radius: 10px;
      background: #fff; box-shadow: 0 8px 24px #0f2b2a1a; }
    li button { display: flex; gap: .6rem; width: 100%; padding: .45rem .55rem; border: 0; border-radius: 8px; background: none; font: inherit;
      font-size: .86rem; text-align: left; cursor: pointer; }
    li button:hover, li button:focus-visible { background: #e9f6f8; }
    b { flex: none; min-width: 3.6rem; color: #0e7490; font-family: ui-monospace, monospace; }
    .choisi { display: flex; align-items: center; gap: .6rem; padding: .5rem .6rem .5rem .8rem; border: 1px solid #bfe0e7; border-radius: 10px; background: #eef8fa; }
    .choisi span { flex: 1; font-weight: 600; font-size: .9rem; }
    .choisi button { display: grid; place-items: center; padding: .2rem; border: 0; border-radius: 50%; background: none; color: var(--muted); cursor: pointer; }
    .vide { margin: 0; color: var(--muted); font-size: .82rem; }
  `,
})
export class ChoixDiagnosticComponent {
  private readonly dossiers = inject(DossierService);
  @Input() code: string | null = null;
  @Input() libelle: string | null = null;
  @Output() readonly choisi = new EventEmitter<CodeCim10 | null>();

  readonly frappe = new Subject<string>();
  terme = '';
  resultats: CodeCim10[] = [];
  recherche = false;

  constructor() {
    this.frappe.pipe(debounceTime(250), distinctUntilChanged(), switchMap(t => {
      if (t.trim().length < 2) return of([] as CodeCim10[]);
      this.recherche = true;
      return this.dossiers.rechercherCim10(t.trim()).pipe(catchError(() => of([] as CodeCim10[])));
    }), takeUntilDestroyed(inject(DestroyRef))).subscribe(r => { this.recherche = false; this.resultats = r.slice(0, 12); });
  }

  choisir(r: CodeCim10): void {
    this.code = r.code;
    this.libelle = r.libelle;
    this.resultats = [];
    this.terme = '';
    this.choisi.emit(r);
  }

  effacer(): void { this.code = null; this.libelle = null; this.choisi.emit(null); }
}
