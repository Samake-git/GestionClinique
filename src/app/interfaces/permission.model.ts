type Service = 'ACCUEIL' | 'PATIENTS' | 'CONSULTATIONS' | 'PRESCRIPTIONS'
  | 'LABORATOIRE' | 'RENDEZ_VOUS' | 'CAISSE' | 'TRIAGE' | 'DOSSIER' | 'PHARMACIE' | 'HOSPITALISATION' | 'ASSURANCES' | 'SOINS' | 'MATERNITE' | 'REEDUCATION';
type Action = 'READ' | 'CREATE' | 'UPDATE' | 'DELETE' | 'FACTURER' | 'VALIDER' | 'STOCK' | 'GERER' | 'PRESCRIRE';

export type Permission = `${Service}.${Action}`;

export const permissionServiceLabels: Record<string, string> = {
  ACCUEIL: 'Accueil et tickets',
  PATIENTS: 'Patients',
  CONSULTATIONS: 'Consultations',
  PRESCRIPTIONS: 'Prescriptions',
  LABORATOIRE: 'Laboratoire',
  RENDEZ_VOUS: 'Rendez-vous et planning',
  CAISSE: 'Caisse',
  TRIAGE: 'Triage (constantes d’accueil)',
  DOSSIER: 'Dossier médical (allergies, antécédents, diagnostics)',
  PHARMACIE: 'Pharmacie et stock',
  HOSPITALISATION: 'Hospitalisation et lits',
  ASSURANCES: 'Assurances et tiers payant',
  SOINS: 'Soins infirmiers',
  MATERNITE: 'Maternité',
  REEDUCATION: 'Rééducation et kinésithérapie',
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
  'HOSPITALISATION.CREATE': 'Admettre un patient',
  'HOSPITALISATION.UPDATE': 'Transférer, faire sortir, facturer des actes, gérer l’état des lits',
  'HOSPITALISATION.GERER': 'Configurer les services, chambres, tarifs et lits',
  'ASSURANCES.CREATE': 'Enregistrer les couvertures et appliquer le tiers payant',
  'ASSURANCES.GERER': 'Gérer organismes, conventions et bordereaux',
  'SOINS.CREATE': 'Enregistrer les prises, constantes et transmissions',
  'SOINS.PRESCRIRE': 'Établir et arrêter le plan de traitement',
  'MATERNITE.CREATE': 'Ouvrir un suivi, saisir CPN, accouchements et suites de couches',
  'MATERNITE.UPDATE': 'Modifier une grossesse, annuler une CPN, clore un suivi',
  'REEDUCATION.CREATE': 'Ouvrir un programme, planifier et noter les séances, faire les bilans',
  'REEDUCATION.UPDATE': 'Modifier ou clore un programme, annuler une séance déjà faite',
  'DOSSIER.CREATE': 'Ajouter allergies, antécédents et diagnostics',
  'DOSSIER.UPDATE': 'Retirer, confirmer ou annuler une entrée',
};
