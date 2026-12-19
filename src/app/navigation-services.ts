import { Permission } from './interfaces/permission.model';

type Acces = readonly Permission[] | 'ADMIN' | 'PLATEFORME';

export interface LienMenu {
  path: string;
  label: string;
  icon: string;
  access: Acces;
  /** Paramètres d’URL qui ouvrent un onglet ou un outil précis de la page. */
  query?: Record<string, string>;
  /** Intertitre affiché au-dessus du lien dans le sous-menu. */
  rubrique?: string;
  /** Rang dans le parcours de travail (1, 2, 3…) : affiché en pastille. */
  numero?: number;
  /** Action rattachée à l’étape précédente : légèrement en retrait. */
  sousEtape?: boolean;
}

export interface MenuService {
  label: string;
  icon: string;
  /** Chemins qui appartiennent au service : le sous-menu reste ouvert sur toutes ces pages. */
  racines: string[];
  enfants: LienMenu[];
}

export type EntreeMenu = LienMenu | MenuService;

/** Le médecin n'a pas de menu Laboratoire : il demande et imprime les résultats depuis ses consultations. */
const equipeLabo: Acces = ['LABORATOIRE.READ', 'LABORATOIRE.UPDATE'];
/** Écrans de paillasse : réservés à ceux qui traitent les échantillons (pas au médecin qui demande l'analyse). */
const paillasse: Acces = ['LABORATOIRE.READ', 'LABORATOIRE.UPDATE'];
const biologiste: Acces = ['LABORATOIRE.READ', 'LABORATOIRE.VALIDER'];

export const menuLaboratoire: MenuService = {
  label: 'Laboratoire', icon: 'biotech', racines: ['laboratoire', 'analyse', 'resultatExamen', 'categorie', 'typeAnalyse'],
  enfants: [
    {rubrique: 'Parcours de l’échantillon', numero: 1, path: 'laboratoire', query: {etape: 'DEMANDEE'}, label: 'Prélèvements et étiquettes', icon: 'colorize', access: paillasse},
    {numero: 2, path: 'laboratoire', query: {file: 'reception'}, label: 'Réception des échantillons', icon: 'qr_code_scanner', access: paillasse},
    {numero: 3, path: 'laboratoire', query: {file: 'saisie'}, label: 'Saisie des résultats', icon: 'edit_note', access: paillasse},
    {path: 'laboratoire/qualite', label: 'Contrôle qualité des appareils', icon: 'insights', access: paillasse, sousEtape: true},
    {numero: 4, path: 'laboratoire', query: {etape: 'A_VALIDER'}, label: 'Validation biologique', icon: 'fact_check', access: paillasse},
    {path: 'laboratoire', query: {outil: 'serie'}, label: 'Valider en série', icon: 'done_all', access: biologiste, sousEtape: true},
    {path: 'laboratoire/suivis-critiques', label: 'Valeurs critiques à signaler', icon: 'priority_high', access: equipeLabo, sousEtape: true},
    {numero: 5, path: 'laboratoire/comptes-rendus', label: 'Impression des résultats', icon: 'print', access: equipeLabo},
    {rubrique: 'Suivi', path: 'laboratoire', label: 'Toutes les demandes', icon: 'list', access: equipeLabo},
    {path: 'laboratoire', query: {outil: 'bilans'}, label: 'Bilans et délais de rendu', icon: 'timer', access: biologiste},
    {path: 'resultatExamen', label: 'Résultats d’analyse (registre)', icon: 'list_alt', access: paillasse},
    {path: 'analyse', label: 'Registre des analyses', icon: 'science', access: paillasse},
    {rubrique: 'Paramétrage', path: 'laboratoire', query: {outil: 'catalogue'}, label: 'Catalogue de référence', icon: 'library_add', access: biologiste},
    {path: 'typeAnalyse', label: 'Types d’analyse', icon: 'local_laundry_service', access: paillasse},
    {path: 'categorie', label: 'Catégories d’analyse', icon: 'category', access: paillasse},
    {path: 'laboratoire', query: {outil: 'references'}, label: 'Valeurs de référence', icon: 'tune', access: biologiste},
  ],
};

const maternite: Acces = ['MATERNITE.READ'];

/** Vaccination des enfants (PEV) : rangée dans la Maternité (sages-femmes, infirmiers). */
const vaccin: Acces = ['VACCINATION.READ'];

export const menuMaternite: MenuService = {
  label: 'Maternité', icon: 'pregnant_woman', racines: ['maternite', 'vaccination'],
  enfants: [
    {rubrique: 'Parcours de la grossesse', numero: 1, path: 'maternite', query: {action: 'nouvelle'}, label: 'Ouvrir une grossesse (1re CPN)', icon: 'add_circle', access: ['MATERNITE.READ', 'MATERNITE.CREATE']},
    {numero: 2, path: 'maternite', label: 'Suivi prénatal (CPN, bilans)', icon: 'pregnant_woman', access: maternite},
    {path: 'maternite', query: {filtre: 'risque'}, label: 'Alertes graves', icon: 'warning', access: maternite, sousEtape: true},
    {path: 'maternite', query: {filtre: 'manque'}, label: 'Rendez-vous manqués', icon: 'event_busy', access: maternite, sousEtape: true},
    {numero: 3, path: 'maternite', query: {filtre: 'terme'}, label: 'Terme proche · salle de naissance', icon: 'event', access: maternite},
    {numero: 4, path: 'maternite', query: {onglet: 'recentes'}, label: 'Accouchements, suites et CPoN', icon: 'child_friendly', access: maternite},
    {numero: 5, path: 'maternite', query: {onglet: 'pf'}, label: 'Planification familiale', icon: 'family_restroom', access: maternite},
    {rubrique: 'Vaccination des enfants (PEV)', path: 'vaccination', label: 'Enfants en retard à relancer', icon: 'campaign', access: vaccin},
    {path: 'vaccination', query: {filtre: 'A_FAIRE'}, label: 'À vacciner maintenant', icon: 'vaccines', access: vaccin},
    {path: 'vaccination', query: {filtre: 'SEMAINE'}, label: 'Attendus cette semaine', icon: 'event_upcoming', access: vaccin, sousEtape: true},
    {path: 'vaccination', query: {filtre: 'TOUS'}, label: 'Tous les enfants (carnets)', icon: 'child_care', access: vaccin},
    {path: 'vaccination', query: {onglet: 'mois'}, label: 'Chiffres du mois (PEV)', icon: 'insights', access: vaccin},
    {path: 'vaccination', query: {onglet: 'calendrier'}, label: 'Calendrier vaccinal', icon: 'calendar_month', access: vaccin},
  ],
};

/** Écrans du centre de rééducation : le médecin et l'accueil, qui ne font que prescrire ou lire, ne les voient pas. */
const kine: Acces = ['REEDUCATION.READ', 'REEDUCATION.UPDATE'];

export const menuReeducation: MenuService = {
  label: 'Kinésithérapie', icon: 'accessible_forward', racines: ['reeducation'],
  enfants: [
    {rubrique: 'Parcours du patient', numero: 1, path: 'consultation', label: 'Le médecin prescrit (consultation)', icon: 'medical_services', access: ['CONSULTATIONS.READ', 'REEDUCATION.CREATE']},
    {numero: 2, path: 'reeducation', query: {onglet: 'prescriptions'}, label: 'Prescriptions à accueillir', icon: 'inbox', access: kine},
    {path: 'reeducation', query: {action: 'nouveau'}, label: 'Nouveau patient sans prescription', icon: 'person_add', access: kine, sousEtape: true},
    {numero: 3, path: 'reeducation', label: 'Séances du jour', icon: 'event_note', access: kine},
    {numero: 4, path: 'reeducation', query: {onglet: 'programmes'}, label: 'Patients en rééducation', icon: 'assignment_ind', access: kine},
    {path: 'reeducation', query: {onglet: 'suivi'}, label: 'Patients à surveiller', icon: 'notification_important', access: kine, sousEtape: true},
    {numero: 5, path: 'reeducation', query: {onglet: 'paiements'}, label: 'Paiements des séances', icon: 'point_of_sale', access: ['REEDUCATION.READ', 'CAISSE.CREATE']},
    {rubrique: 'Pilotage', path: 'reeducation', query: {onglet: 'resultats'}, label: 'Résultats du centre', icon: 'insights', access: kine},
  ],
};

const depenses: Acces = ['DEPENSES.READ'];

/** Dépenses de la structure : le circuit d'une dépense, puis le pilotage et le paramétrage. */
export const menuDepenses: MenuService = {
  label: 'Dépenses', icon: 'request_quote', racines: ['depenses'],
  enfants: [
    {rubrique: 'Circuit d’une dépense', numero: 1, path: 'depenses', query: {action: 'nouvelle'}, label: 'Saisir une dépense', icon: 'add_circle', access: ['DEPENSES.READ', 'DEPENSES.CREATE']},
    {path: 'depenses', query: {action: 'charges'}, label: 'Charges du mois à enregistrer', icon: 'event_repeat', access: ['DEPENSES.READ', 'DEPENSES.CREATE'], sousEtape: true},
    {numero: 2, path: 'depenses', query: {onglet: 'valider'}, label: 'Dépenses à valider', icon: 'fact_check', access: ['DEPENSES.READ', 'DEPENSES.VALIDER']},
    {numero: 3, path: 'depenses', query: {onglet: 'payer'}, label: 'Dépenses à payer', icon: 'payments', access: ['DEPENSES.READ', 'DEPENSES.PAYER']},
    {numero: 4, path: 'depenses', query: {onglet: 'liste'}, label: 'Registre des dépenses', icon: 'list_alt', access: depenses},
    {rubrique: 'Pilotage', path: 'depenses', label: 'Tableau de bord et budget', icon: 'monitoring', access: depenses},
    {path: 'depenses', query: {onglet: 'liste', statut: 'REJETEE'}, label: 'Dépenses rejetées', icon: 'block', access: depenses},
    {rubrique: 'Paramétrage', path: 'depenses', query: {onglet: 'recurrentes'}, label: 'Charges mensuelles', icon: 'event_repeat', access: depenses},
    {path: 'depenses', query: {onglet: 'fournisseurs'}, label: 'Fournisseurs', icon: 'storefront', access: depenses},
    {path: 'depenses', query: {onglet: 'categories'}, label: 'Catégories et budgets', icon: 'category', access: depenses},
  ],
};
