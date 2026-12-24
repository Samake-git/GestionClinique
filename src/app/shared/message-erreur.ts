/** Raison donnée par le serveur (« Cette heure est déjà prise. »), sinon la phrase proposée par l'écran. */
export function messageErreur(e: any, sinon: string): string {
  if (e?.status === 0) return 'Hors connexion : cette action a besoin du réseau. Réessayez quand il revient.';
  const corps = e?.error;
  return corps?.detail || corps?.message || (typeof corps === 'string' && corps.length < 300 && !corps.startsWith('<') && corps) || sinon;
}
