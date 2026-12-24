import { Pipe, PipeTransform } from '@angular/core';
import { estProvisoire } from './regles-hors-ligne';

/** « nº 128 », ou « nº à venir » tant que le serveur n'a pas donné le vrai numéro. */
@Pipe({name: 'numero', standalone: true})
export class NumeroPipe implements PipeTransform {
  transform(id: number | null | undefined, numero?: number | null): string { return numeroLisible(id, numero); }
}
export function numeroLisible(id: number | null | undefined, numero?: number | null): string {
  return estProvisoire(id) ? 'nº à venir' : `nº ${numero ?? id}`;
}
/** Repère court imprimé sur un reçu ou une ordonnance faits pendant une coupure. */
export function repereProvisoire(id: number): string { return 'P-' + Math.abs(id).toString(36).slice(-6).toUpperCase(); }
