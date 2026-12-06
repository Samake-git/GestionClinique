import { FicheSuiviTravail, LIMITE_DILATATION, SuiviTravail } from '../service/maternite.service';

/** Lignes, seuils et lecture du partographe GGTA, partagés par la salle de naissance et le partogramme imprimable. */

export type Champ = keyof FicheSuiviTravail;

/** Une ligne du partographe : libellé, valeur d'alerte du guide et lecture de la cellule. */
export interface Ligne { champ: Champ; nom: string; repere: string; groupe: string; texte: (s: SuiviTravail) => string; }

export const CROIX = ['0', '+', '++', '+++'];

const on = (v: boolean | null) => v == null ? '' : v ? 'O' : 'N';
const n = (v: number | null) => v == null ? '' : String(v);

export const LIGNES: Ligne[] = [
  {groupe: 'Soins de soutien', champ: 'accompagnant', nom: 'Accompagnant(e)', repere: 'N', texte: s => on(s.accompagnant)},
  {groupe: 'Soins de soutien', champ: 'antiDouleur', nom: 'Anti-douleur', repere: 'N', texte: s => on(s.antiDouleur)},
  {groupe: 'Soins de soutien', champ: 'liquidesOraux', nom: 'Liquides per os', repere: 'N', texte: s => on(s.liquidesOraux)},
  {groupe: 'Soins de soutien', champ: 'posture', nom: 'Posture', repere: 'DD', texte: s => s.posture === 'DECUBITUS_DORSAL' ? 'DD' : s.posture === 'MOBILE' ? 'Mob' : s.posture ? 'Aut' : ''},
  {groupe: 'Bébé', champ: 'rcfBase', nom: 'RCF de base', repere: '<120, ≥160', texte: s => n(s.rcfBase)},
  {groupe: 'Bébé', champ: 'ralentissement', nom: 'Ralentissement du RCF', repere: 'TD', texte: s => s.ralentissement ? ({AUCUN: 'Non', PRECOCE: 'P', TARDIF: 'TD', VARIABLE: 'V'})[s.ralentissement] : ''},
  {groupe: 'Bébé', champ: 'liquide', nom: 'Liquide amniotique', repere: 'M+++, S', texte: s => s.liquide ? ({INTACT: 'I', CLAIR: 'C', MECONIAL_1: 'M+', MECONIAL_2: 'M++', MECONIAL_3: 'M+++', SANGLANT: 'S'})[s.liquide] : ''},
  {groupe: 'Bébé', champ: 'position', nom: 'Position', repere: 'P, T', texte: s => s.position ? s.position[0] : ''},
  {groupe: 'Bébé', champ: 'bosse', nom: 'Bosse séro-sanguine', repere: '+++', texte: s => s.bosse == null ? '' : CROIX[s.bosse]},
  {groupe: 'Bébé', champ: 'modelage', nom: 'Modelage de la tête', repere: '+++', texte: s => s.modelage == null ? '' : CROIX[s.modelage]},
  {groupe: 'Femme', champ: 'pouls', nom: 'Pouls', repere: '<60, ≥120', texte: s => n(s.pouls)},
  {groupe: 'Femme', champ: 'tensionSystolique', nom: 'TA systolique', repere: '<80, ≥140', texte: s => n(s.tensionSystolique)},
  {groupe: 'Femme', champ: 'tensionDiastolique', nom: 'TA diastolique', repere: '≥90', texte: s => n(s.tensionDiastolique)},
  {groupe: 'Femme', champ: 'temperature', nom: 'Température °C', repere: '<35, ≥37,5', texte: s => n(s.temperature)},
  {groupe: 'Femme', champ: 'proteinurie', nom: 'Urines', repere: 'P++, A++', texte: s => [s.proteinurie ? 'P' + CROIX[s.proteinurie] : '', s.acetonurie ? 'A' + CROIX[s.acetonurie] : ''].filter(Boolean).join(' ')},
  {groupe: 'Progression du travail', champ: 'contractions', nom: 'Contractions / 10 min', repere: '≤2, >5', texte: s => n(s.contractions)},
  {groupe: 'Progression du travail', champ: 'dureeContractions', nom: 'Durée des contractions (s)', repere: '<20, >60', texte: s => n(s.dureeContractions)},
  {groupe: 'Progression du travail', champ: 'dilatation', nom: 'Dilatation du col (cm)', repere: 'temps max.', texte: s => s.dilatation == null ? '' : s.dilatation + (s.deuxiemeStade ? ' P' : '')},
  {groupe: 'Progression du travail', champ: 'descente', nom: 'Descente (5es)', repere: '', texte: s => s.descente == null ? '' : s.descente + '/5'},
  {groupe: 'Médicaments', champ: 'ocytocine', nom: 'Ocytocine (UI/L, gttes/min)', repere: '', texte: s => s.ocytocine ?? ''},
  {groupe: 'Médicaments', champ: 'medicaments', nom: 'Médicament', repere: '', texte: s => s.medicaments ?? ''},
  {groupe: 'Médicaments', champ: 'liquidesIv', nom: 'Liquides IV', repere: '', texte: s => s.liquidesIv ?? ''},
  {groupe: 'Prise de décision partagée', champ: 'evaluation', nom: 'Évaluation', repere: '', texte: s => s.evaluation ?? ''},
  {groupe: 'Prise de décision partagée', champ: 'planSoins', nom: 'Plan de soins', repere: '', texte: s => s.planSoins ?? ''},
];

export const GROUPES: {nom: string; lignes: Ligne[]}[] = LIGNES.reduce((groupes, l) => {
  const g = groupes.find(x => x.nom === l.groupe);
  if (g) g.lignes.push(l); else groupes.push({nom: l.groupe, lignes: [l]});
  return groupes;
}, [] as {nom: string; lignes: Ligne[]}[]);

/** Valeur dans la zone « ALERTE » du guide, pour colorer la cellule. */
export function alerte(champ: Champ, s: FicheSuiviTravail, alertes: string[] = []): boolean {
  const hors = (v: number | null, bas: number, haut: number) => v != null && (v < bas || v >= haut);
  switch (champ) {
    case 'accompagnant': case 'antiDouleur': case 'liquidesOraux': return s[champ] === false;
    case 'posture': return s.posture === 'DECUBITUS_DORSAL';
    case 'rcfBase': return hors(s.rcfBase, 120, 160);
    case 'ralentissement': return s.ralentissement === 'TARDIF';
    case 'liquide': return s.liquide === 'MECONIAL_3' || s.liquide === 'SANGLANT';
    case 'position': return s.position === 'POSTERIEURE' || s.position === 'TRANSVERSE';
    case 'bosse': case 'modelage': return (s[champ] ?? 0) >= 3;
    case 'pouls': return hors(s.pouls, 60, 120);
    case 'tensionSystolique': return hors(s.tensionSystolique, 80, 140);
    case 'tensionDiastolique': return (s.tensionDiastolique ?? 0) >= 90;
    case 'temperature': return hors(s.temperature, 35, 37.5);
    case 'proteinurie': return (s.proteinurie ?? 0) >= 2 || (s.acetonurie ?? 0) >= 2;
    case 'contractions': return s.contractions != null && (s.contractions <= 2 || s.contractions > 5);
    case 'dureeContractions': return s.dureeContractions != null && (s.dureeContractions < 20 || s.dureeContractions > 60);
    case 'dilatation': return alertes.some(a => a.startsWith('Pas de progrès') || a.startsWith('Deuxième stade'));
    default: return false;
  }
}

/** Heures écoulées depuis la première colonne : « H2+30 ». */
export function heureDepuis(s: SuiviTravail, debut: string | undefined): string {
  if (!debut) return '';
  const m = Math.round((Date.parse(s.faiteLe) - Date.parse(debut)) / 60_000);
  return `H${Math.floor(m / 60)}${m % 60 ? '+' + String(m % 60).padStart(2, '0') : ''}`;
}

/**
 * Ligne de progression la plus lente admise par le guide en phase active : partant du premier examen à 5 cm ou plus,
 * chaque centimètre doit être gagné avant son temps maximal (5 cm 6 h, 6 cm 5 h, 7 cm 3 h, 8 cm 2 h 30, 9 cm 2 h).
 * Une dilatation tracée à droite de cette ligne signale un travail qui ne progresse pas.
 */
export function ligneLimite(colonnes: SuiviTravail[]): {t: number; cm: number}[] {
  const depart = colonnes.find(c => c.dilatation != null && c.dilatation >= 5);
  if (!depart || depart.dilatation == null) return [];
  const points = [{t: Date.parse(depart.faiteLe), cm: depart.dilatation}];
  for (let cm = depart.dilatation; cm < 10; cm++) points.push({t: points.at(-1)!.t + (LIMITE_DILATATION[cm] ?? 120) * 60_000, cm: cm + 1});
  return points;
}
