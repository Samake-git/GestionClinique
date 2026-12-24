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

const CLE_PROFIL = 'keneyaso.session.profil';

/** Droits déjà connus de l'onglet : après un F5 pendant une coupure, on continue avec eux au lieu de déconnecter. */
export function profilWeb<P>(): P | null {
  try { const v = stockage()?.getItem(CLE_PROFIL); return v ? JSON.parse(v) as P : null; } catch { return null; }
}

export function memoriserProfilWeb(valeur: unknown): void {
  try {
    if (valeur) stockage()?.setItem(CLE_PROFIL, JSON.stringify(valeur));
    else stockage()?.removeItem(CLE_PROFIL);
  } catch { /* Stockage désactivé. */ }
}

/** Session ouverte sans le serveur (coupure) : affiché dans le bandeau, une vraie connexion sera redemandée au retour. */
const CLE_COUPURE = 'keneyaso.session.coupure';
export function ouverteHorsConnexion(): boolean { try { return stockage()?.getItem(CLE_COUPURE) === '1'; } catch { return false; } }
export function marquerHorsConnexion(oui: boolean): void {
  try { if (oui) stockage()?.setItem(CLE_COUPURE, '1'); else stockage()?.removeItem(CLE_COUPURE); } catch { /* Stockage désactivé. */ }
}
