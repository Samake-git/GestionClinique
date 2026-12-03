type Service = 'ACCUEIL' | 'PATIENTS' | 'CONSULTATIONS' | 'PRESCRIPTIONS'
  | 'LABORATOIRE' | 'RENDEZ_VOUS' | 'CAISSE' | 'TRIAGE' | 'DOSSIER' | 'PHARMACIE';
type Action = 'READ' | 'CREATE' | 'UPDATE' | 'DELETE' | 'FACTURER' | 'VALIDER' | 'STOCK';

export type Permission = `${Service}.${Action}`;

export const permissionServiceLabels: Record<string, string> = {
  ACCUEIL: 'Accueil et tickets',
  PATIENTS: 'Patients',
  CONSULTATIONS: 'Consultations',
  PRESCRIPTIONS: 'Prescriptions',
  LABORATOIRE: 'Laboratoire',
  RENDEZ_VOUS: 'Rendez-vous et planning',
  CAISSE: 'Caisse',
  TRIAGE: 'Triage et soins infirmiers',
  DOSSIER: 'Dossier médical (allergies, antécédents, diagnostics)',
  PHARMACIE: 'Pharmacie et stock',
};

export const permissionActionLabels: Record<string, string> = {
  READ: 'Consulter',
  CREATE: 'Créer',
  UPDATE: 'Modifier',
  DELETE: 'Supprimer',
  'CAISSE.CREATE': 'Encaisser',
  'CAISSE.UPDATE': 'Annuler un encaissement',
  'CAISSE.FACTURER': 'Créer une facture et modifier ses lignes',
  'LABORATOIRE.VALIDER': 'Configurer les références, valider et rectifier les comptes rendus',
  'PHARMACIE.CREATE': 'Délivrer sur ordonnance',
  'PHARMACIE.UPDATE': 'Annuler une erreur de délivrance',
  'PHARMACIE.STOCK': 'Réceptionner des lots',
  'DOSSIER.CREATE': 'Ajouter allergies, antécédents et diagnostics',
  'DOSSIER.UPDATE': 'Retirer, confirmer ou annuler une entrée',
};
