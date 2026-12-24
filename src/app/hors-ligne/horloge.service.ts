import { Injectable, signal } from '@angular/core';

/** Écart gardé sur le poste (heure du serveur moins heure du poste) : il sert encore pendant la coupure. */
const CLE = 'keneyaso.horloge';
/** En dessous, l'écart vient du réseau ou d'une horloge un peu décalée : rien à corriger. */
const TOLERANCE_MS = 3 * 60_000;

/**
 * Heure du poste. Une pile usée ou un fuseau mal choisi (Paris au lieu de Bamako) donne une heure fausse aux saisies gardées
 * pendant une coupure, aux reçus et aux fiches imprimés. L'écart avec le serveur est mesuré à chaque réponse : l'heure des
 * saisies est corrigée toute seule, et un bandeau demande de régler l'appareil.
 */
@Injectable({providedIn: 'root'})
export class HorlogeService {
  private readonly ecart = signal(ecartGarde());
  private fuseau = 'Africa/Bamako';
  /** Ce que l'appareil affiche et ce qu'il devrait afficher ; nul quand tout va bien. */
  readonly fausse = signal<{affichee: string; vraie: string} | null>(null);
  private masquee = false;

  /** Heure réelle de maintenant, même si celle de l'appareil est fausse. */
  maintenant(): Date { return new Date(Date.now() + this.ecart()); }

  /** En-tête « Date » d'une réponse qui vient du serveur (jamais d'une copie gardée) à une demande partie à l'heure {@code debut}. */
  mesurer(date: string | null, debut: number): void {
    const serveur = date ? Date.parse(date) : NaN;
    // Réponse lente, ou lue au réveil d'un téléphone qui dormait : son heure ne dit plus rien.
    if (Number.isNaN(serveur) || Math.abs(Date.now() - debut) > 60_000) return;
    const mesure = serveur - Date.now(), ecart = Math.abs(mesure) > TOLERANCE_MS ? mesure : 0;
    if (Math.abs(ecart - this.ecart()) > 60_000) { this.ecart.set(ecart); garder(ecart); }
    this.comparer();
  }

  regler(fuseau: string | undefined): void {
    if (fuseau && fuseau !== this.fuseau && heure(new Date(), fuseau)) { this.fuseau = fuseau; this.comparer(); }
  }

  masquer(): void { this.masquee = true; this.fausse.set(null); }

  private comparer(): void {
    if (this.masquee) return;
    const poste = new Date(), affichee = heure(poste), vraie = heure(new Date(poste.getTime() + this.ecart()), this.fuseau);
    this.fausse.set(affichee !== vraie ? {affichee, vraie} : null);
  }
}

function heure(d: Date, timeZone?: string): string {
  try { return new Intl.DateTimeFormat('fr-FR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone}).format(d); } catch { return ''; }
}

function ecartGarde(): number {
  try { return Number(localStorage.getItem(CLE) ?? 0) || 0; } catch { return 0; }
}
function garder(ecart: number): void {
  try { if (ecart) localStorage.setItem(CLE, String(ecart)); else localStorage.removeItem(CLE); } catch { /* Stockage désactivé. */ }
}
