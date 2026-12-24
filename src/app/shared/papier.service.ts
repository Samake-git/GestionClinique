import { inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';
import { jetonWeb } from '../service/session-web';
import { StructureOfficielle, StructureService } from '../service/structure.service';

/**
 * L'identité de la structure telle qu'elle s'imprime sur tous les papiers : coordonnées, logo et cachet.
 * Gardée une minute pour ne pas la redemander à chaque reçu ; effacée dès que le compte connecté change.
 */
@Injectable({providedIn: 'root'})
export class PapierService {
  private readonly structures = inject(StructureService);
  readonly structure = signal<StructureOfficielle | null>(null);
  readonly logo = signal<string | null>(null);
  readonly cachet = signal<string | null>(null);
  private jeton: string | null = null;
  private lueA = 0;
  private lecture: Promise<void> = Promise.resolve();

  /** À appeler par chaque document affiché ; la promesse se termine quand tout est prêt à imprimer. */
  charger(): Promise<void> {
    const jeton = jetonWeb() ?? null;
    if (jeton !== this.jeton) this.oublier();
    if (Date.now() - this.lueA < 60_000) return this.lecture;
    this.jeton = jeton;
    this.lueA = Date.now();
    return this.lecture = this.lire(jeton);
  }

  /** Après une modification des paramètres : le prochain document relit tout. */
  oublier(): void {
    this.lueA = 0;
    this.structure.set(null);
    this.remplacer('logo', null);
    this.remplacer('cachet', null);
  }

  private async lire(jeton: string | null): Promise<void> {
    const s = await firstValueFrom(this.structures.lire().pipe(timeout(8000), catchError(() => of(null))));
    if (jeton !== this.jeton) return;
    if (!s) { this.lueA = 0; return; }
    this.structure.set(s);
    await Promise.all((['logo', 'cachet'] as const).map(async type => {
      const image = s[type] ? await firstValueFrom(this.structures.image(type).pipe(timeout(8000), catchError(() => of(null)))) : null;
      if (jeton === this.jeton) this.remplacer(type, image);
    }));
  }

  private remplacer(type: 'logo' | 'cachet', image: Blob | null): void {
    const ancienne = this[type]();
    this[type].set(image ? URL.createObjectURL(image) : null);
    if (ancienne) URL.revokeObjectURL(ancienne);
  }
}

/** Adresse, téléphone et e-mail, puis agrément, NIF et RCCM : seules les informations renseignées. Un numéro n'est jamais coupé en fin de ligne. */
export function coordonnees(s: StructureOfficielle | null | undefined): string[] {
  if (!s) return [];
  return [
    s.adresse ?? '',
    [s.telephone && `Tél. ${s.telephone}`, s.email].filter(Boolean).join(' · '),
    [s.agrement && `Agrément ${s.agrement}`, s.nif && `NIF ${s.nif}`, s.rccm && `RCCM ${s.rccm}`].filter((m): m is string => !!m)
      .map(m => m.replace(/ /g, '\u00a0').replace(/-/g, '\u2011')).join(' · '),
  ].filter(l => l.trim());
}

/** « Clinique » sous « Clinique du Fleuve » n'apprend rien : le type ne s'imprime que si le nom ne le dit pas déjà. */
export function typeUtile(s: StructureOfficielle | null | undefined): string {
  const type = s?.typeStructure?.trim() ?? '';
  return s?.nom?.toLowerCase().includes(type.toLowerCase()) ? '' : type;
}
