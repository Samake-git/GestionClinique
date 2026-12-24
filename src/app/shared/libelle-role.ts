/** Nom des métiers, écrit de la même façon sur tous les écrans. */
export const LIBELLES_ROLES: Record<string, string> = {
  ADMIN: 'Direction', MEDECIN: 'Médecin', CAISSIER: 'Caissier', RECEPTIONNISTE: 'Réception', LABORANTIN: 'Laborantin',
  PHARMACIEN: 'Pharmacien', INFIRMIER: 'Infirmier', SAGE_FEMME: 'Sage-femme', KINESITHERAPEUTE: 'Kinésithérapeute',
  COMPTABLE: 'Comptable', PATIENT: 'Patient',
};

export function libelleRole(role: string | null | undefined, sinon = 'Non défini'): string {
  if (!role) return sinon;
  const lisible = role.replace(/_/g, ' ').toLowerCase();
  return LIBELLES_ROLES[role.toUpperCase()] ?? lisible.charAt(0).toUpperCase() + lisible.slice(1);
}
