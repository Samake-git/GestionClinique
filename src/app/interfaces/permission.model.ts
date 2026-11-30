type Service = 'ACCUEIL' | 'PATIENTS' | 'CONSULTATIONS' | 'PRESCRIPTIONS'
  | 'LABORATOIRE' | 'RENDEZ_VOUS' | 'CAISSE';
type Action = 'READ' | 'CREATE' | 'UPDATE' | 'DELETE';

export type Permission = `${Service}.${Action}`;

export const permissionServiceLabels: Record<string, string> = {
  ACCUEIL: 'Accueil et tickets',
  PATIENTS: 'Patients',
  CONSULTATIONS: 'Consultations',
  PRESCRIPTIONS: 'Prescriptions',
  LABORATOIRE: 'Laboratoire',
  RENDEZ_VOUS: 'Rendez-vous et planning',
  CAISSE: 'Caisse',
};

export const permissionActionLabels: Record<string, string> = {
  READ: 'Consulter',
  CREATE: 'Créer',
  UPDATE: 'Modifier',
  DELETE: 'Supprimer',
  'CAISSE.CREATE': 'Encaisser',
  'CAISSE.UPDATE': 'Annuler un encaissement',
};
