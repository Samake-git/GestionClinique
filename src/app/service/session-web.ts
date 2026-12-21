/**
 * Jeton de connexion de l'onglet.
 * Gardé dans le sessionStorage : il survit à l'actualisation (F5) de l'onglet, mais pas à sa fermeture,
 * et il n'est pas partagé avec les autres onglets ni conservé sur le poste (contrairement au localStorage).
 */
const CLE = 'keneyaso.session';

function stockage(): Storage | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}

let jeton: string | null = (() => { try { return stockage()?.getItem(CLE) ?? null; } catch { return null; } })();

export function jetonWeb(): string | null { return jeton; }

export function memoriserJetonWeb(valeur: string | null): void {
  jeton = valeur;
  try {
    if (valeur) stockage()?.setItem(CLE, valeur);
    else stockage()?.removeItem(CLE);
  } catch { /* Stockage désactivé : la session reste en mémoire seulement. */ }
}
