let jeton: string | null = null;

/** Le jeton vit dans l'onglet et disparaît lors d'un rechargement ou de sa fermeture. */
export function jetonWeb(): string | null { return jeton; }

export function memoriserJetonWeb(valeur: string | null): void { jeton = valeur; }
