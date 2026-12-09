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
    {rubrique: 'Activité', path: 'laboratoire', label: 'Demandes et échantillons', icon: 'colorize', access: lecture},
    {path: 'laboratoire/comptes-rendus', label: 'Impression des résultats', icon: 'print', access: lecture},
    {path: 'resultatExamen', label: 'Résultats d’analyse', icon: 'list_alt', access: lecture},
    {path: 'analyse', label: 'Registre des analyses', icon: 'science', access: lecture},
    {path: 'laboratoire/suivis-critiques', label: 'Suivis critiques', icon: 'priority_high', access: lecture},
    {rubrique: 'Biologiste', path: 'laboratoire', query: {outil: 'serie'}, label: 'Valider en série', icon: 'done_all', access: biologiste},
    {path: 'laboratoire/qualite', label: 'Qualité et appareils', icon: 'insights', access: lecture},
    {path: 'laboratoire', query: {outil: 'bilans'}, label: 'Bilans et délais', icon: 'fact_check', access: biologiste},
    {rubrique: 'Paramétrage', path: 'laboratoire', query: {outil: 'references'}, label: 'Valeurs de référence', icon: 'tune', access: biologiste},
    {path: 'laboratoire', query: {outil: 'catalogue'}, label: 'Catalogue de référence', icon: 'library_add', access: biologiste},
    {path: 'typeAnalyse', label: 'Types d’analyse', icon: 'local_laundry_service', access: lecture},
    {path: 'categorie', label: 'Catégories d’analyse', icon: 'category', access: lecture},
  ],
};

const maternite: Acces = ['MATERNITE.READ'];

export const menuMaternite: MenuService = {
  label: 'Maternité', icon: 'pregnant_woman', racines: ['maternite'],
  enfants: [
    {rubrique: 'Suivi', path: 'maternite', label: 'Grossesses en cours', icon: 'pregnant_woman', access: maternite},
    {path: 'maternite', query: {filtre: 'risque'}, label: 'Alertes graves', icon: 'warning', access: maternite},
    {path: 'maternite', query: {filtre: 'terme'}, label: 'Terme proche', icon: 'event', access: maternite},
    {path: 'maternite', query: {filtre: 'manque'}, label: 'Rendez-vous manqués', icon: 'event_busy', access: maternite},
    {rubrique: 'Après la naissance', path: 'maternite', query: {onglet: 'recentes'}, label: 'Accouchements récents (60 j)', icon: 'child_friendly', access: maternite},
    {path: 'maternite', query: {onglet: 'pf'}, label: 'Planification familiale', icon: 'family_restroom', access: maternite},
    {rubrique: 'Actions', path: 'maternite', query: {action: 'nouvelle'}, label: 'Nouvelle grossesse', icon: 'add_circle', access: ['MATERNITE.READ', 'MATERNITE.CREATE']},
  ],
};
