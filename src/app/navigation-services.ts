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

const lecture: Acces = ['LABORATOIRE.READ'];
const biologiste: Acces = ['LABORATOIRE.READ', 'LABORATOIRE.VALIDER'];

export const menuLaboratoire: MenuService = {
  label: 'Laboratoire', icon: 'biotech', racines: ['laboratoire', 'analyse', 'resultatExamen', 'categorie', 'typeAnalyse'],
  enfants: [
    {rubrique: 'Parcours de l’échantillon', numero: 1, path: 'laboratoire', query: {etape: 'DEMANDEE'}, label: 'Prélèvements et étiquettes', icon: 'colorize', access: lecture},
    {numero: 2, path: 'laboratoire', query: {file: 'reception'}, label: 'Réception des échantillons', icon: 'qr_code_scanner', access: lecture},
    {numero: 3, path: 'laboratoire', query: {file: 'saisie'}, label: 'Saisie des résultats', icon: 'edit_note', access: lecture},
    {path: 'laboratoire/qualite', label: 'Contrôle qualité des appareils', icon: 'insights', access: lecture, sousEtape: true},
    {numero: 4, path: 'laboratoire', query: {etape: 'A_VALIDER'}, label: 'Validation biologique', icon: 'fact_check', access: lecture},
    {path: 'laboratoire', query: {outil: 'serie'}, label: 'Valider en série', icon: 'done_all', access: biologiste, sousEtape: true},
    {path: 'laboratoire/suivis-critiques', label: 'Valeurs critiques à signaler', icon: 'priority_high', access: lecture, sousEtape: true},
    {numero: 5, path: 'laboratoire/comptes-rendus', label: 'Impression des résultats', icon: 'print', access: lecture},
    {rubrique: 'Suivi', path: 'laboratoire', label: 'Toutes les demandes', icon: 'list', access: lecture},
    {path: 'laboratoire', query: {outil: 'bilans'}, label: 'Bilans et délais de rendu', icon: 'timer', access: biologiste},
    {path: 'resultatExamen', label: 'Résultats d’analyse (registre)', icon: 'list_alt', access: lecture},
    {path: 'analyse', label: 'Registre des analyses', icon: 'science', access: lecture},
    {rubrique: 'Paramétrage', path: 'laboratoire', query: {outil: 'catalogue'}, label: 'Catalogue de référence', icon: 'library_add', access: biologiste},
    {path: 'typeAnalyse', label: 'Types d’analyse', icon: 'local_laundry_service', access: lecture},
    {path: 'categorie', label: 'Catégories d’analyse', icon: 'category', access: lecture},
    {path: 'laboratoire', query: {outil: 'references'}, label: 'Valeurs de référence', icon: 'tune', access: biologiste},
  ],
};

const maternite: Acces = ['MATERNITE.READ'];

export const menuMaternite: MenuService = {
  label: 'Maternité', icon: 'pregnant_woman', racines: ['maternite'],
  enfants: [
    {rubrique: 'Parcours de la grossesse', numero: 1, path: 'maternite', query: {action: 'nouvelle'}, label: 'Ouvrir une grossesse (1re CPN)', icon: 'add_circle', access: ['MATERNITE.READ', 'MATERNITE.CREATE']},
    {numero: 2, path: 'maternite', label: 'Suivi prénatal (CPN, bilans)', icon: 'pregnant_woman', access: maternite},
    {path: 'maternite', query: {filtre: 'risque'}, label: 'Alertes graves', icon: 'warning', access: maternite, sousEtape: true},
    {path: 'maternite', query: {filtre: 'manque'}, label: 'Rendez-vous manqués', icon: 'event_busy', access: maternite, sousEtape: true},
    {numero: 3, path: 'maternite', query: {filtre: 'terme'}, label: 'Terme proche · salle de naissance', icon: 'event', access: maternite},
    {numero: 4, path: 'maternite', query: {onglet: 'recentes'}, label: 'Accouchements, suites et CPoN', icon: 'child_friendly', access: maternite},
    {numero: 5, path: 'maternite', query: {onglet: 'pf'}, label: 'Planification familiale', icon: 'family_restroom', access: maternite},
  ],
};
