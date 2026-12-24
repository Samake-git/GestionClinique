import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Une saisie faite pendant une coupure, gardée dans le navigateur jusqu'à son envoi. */
export interface SaisieEnAttente {
  cle: string;
  utilisateur: string;
  url: string;
  corps: unknown;
  libelle: string;
  saisiLe: string;
  etat: 'EN_ATTENTE' | 'ENVOI' | 'REFUSEE';
  tentatives: number;
  erreur?: string;
  /** Patient concerné, pour que la liste des saisies en attente se lise. */
  resume?: string;
  /** Réponse provisoire donnée à l'écran (numéros négatifs), en attendant celle du serveur. */
  reponse?: unknown;
  /** Numéros provisoires créés par cette saisie, selon leur place dans la réponse du serveur. */
  ids?: Record<string, number>;
  contexte?: ContexteSaisie;
}

/** Ce que l'écran sait et que la requête ne dit pas : nom du patient, motif choisi, éléments payés… */
export interface ContexteSaisie {
  nom?: string;
  patient?: {id: number; nom: string; prenom: string; phone?: string | null; numeroDossier?: string | null; sexe?: string | null; age?: number | null};
  motif?: {id: number; nom: string; prix: number; description: string};
  /** Détail lisible (médicaments, examens, éléments payés). */
  details?: string[];
  /** Réponse à donner à l'écran, quand lui seul peut la composer (reçu provisoire). */
  reponse?: Record<string, unknown>;
}
export const CONTEXTE_SAISIE = new HttpContextToken<ContexteSaisie>(() => ({}));
export function saisieDe(contexte: ContexteSaisie): HttpContext { return new HttpContext().set(CONTEXTE_SAISIE, contexte); }

type Corps = any;
interface Regle {
  motif: RegExp;
  libelle: string | ((corps: Corps) => string);
  /** Raison pour laquelle cette saisie-là exige la connexion (paiement par téléphone, par exemple). */
  refus?: (corps: Corps) => string | null;
  /** Place, dans la réponse du serveur, des numéros créés : les saisies suivantes peuvent s'y rattacher. */
  cree?: string[];
  /** Réponse provisoire pour que l'écran continue son travail ; sans elle, l'écran reçoit une réponse vide. */
  reponse?: (corps: Corps, ids: Record<string, number>, saisiLe: string, contexte: ContexteSaisie, url: string) => object;
  /** Contenu lisible, pour ne jamais perdre une note refusée par le serveur. */
  contenu?: (corps: Corps, contexte: ContexteSaisie) => (string | null | undefined | false)[];
}

const N = '-?\\d+';
const route = (chemin: string) => new RegExp(`^${chemin.replace(/#/g, N)}$`);
const mesure = (nom: string, v: unknown, unite = '') => v === null || v === undefined || v === '' ? null : `${nom} ${v}${unite}`;
const fcfa = (n: number) => `${Math.round(n ?? 0).toLocaleString('fr-FR')} FCFA`;

/**
 * Tout ce qui peut se faire pendant une coupure. Chaque saisie part avec son heure réelle et une clé unique.
 * N'y sont pas : ce qui pourrait effacer le travail d'un collègue (corrections, suppressions), ce qu'il faut vérifier auprès
 * d'un opérateur (paiement par téléphone, carte, virement) et ce qui se partage à la minute près (lits, rendez-vous, stock).
 */
export const REGLES: Regle[] = [
  // ------------------------------------------------ Accueil et triage
  {motif: route('/api/receptionniste/ticket/Creer'), libelle: 'Ticket d’accueil', cree: ['id'],
    reponse: (c, ids, le, x) => ticketProvisoire(ids['id'], le, c, x, x.patient ?? {id: c.patientId, nom: x.nom ?? 'Patient', prenom: ''}),
    contenu: (c, x) => [x.motif?.nom, c.description, c.tel]},
  {motif: route('/api/receptionniste/ticket/rapide'), libelle: 'Inscription rapide et ticket', cree: ['id', 'patientAccueil.id'],
    reponse: (c, ids, le, x) => ticketProvisoire(ids['id'], le, c, x, {id: ids['patientAccueil.id'], ...nomRapide(c.nomComplet), phone: c.tel, ficheACompleter: true}),
    contenu: (c, x) => [c.nomComplet, x.motif?.nom, c.description, c.tel]},
  {motif: route('/api/triage/tickets/#'), libelle: 'Triage', contenu: c => [c.priorite === 'URGENTE' ? 'URGENT' : null, mesure('T°', c.temperature, ' °C'),
    c.systolique ? `TA ${c.systolique}/${c.diastolique}` : null, mesure('Pouls', c.pouls), mesure('SpO₂', c.saturation, ' %'), mesure('Poids', c.poids, ' kg'),
    mesure('Glycémie', c.glycemie, ' g/L'), c.observations, c.soins]},
  // ------------------------------------------------ Médecin
  {motif: route('/api/medecin/patients/rapide'), libelle: 'Nouveau patient', cree: ['id'],
    reponse: (c, ids) => ({id: ids['id'], ...nomRapide(c.nomComplet), phone: c.tel, ficheACompleter: true}), contenu: c => [c.nomComplet, c.tel]},
  {motif: route('/api/medecin/Consultation/ajouter'), libelle: 'Consultation', cree: ['id'],
    reponse: (c, ids, le) => ({...c, id: ids['id'], dateCreation: le, medecin: null}), contenu: c => [c.description, c.note]},
  {motif: route('/api/medecin/prescriptions/complete'), libelle: 'Ordonnance', cree: ['id'],
    reponse: (c, ids, le, x) => ({id: ids['id'], datePrescription: le, commentaire: c.commentaire, consultationId: c.consultationId, poidsPatient: c.poids,
      patient: x.patient ?? {id: c.patientId, nom: x.nom ?? 'Patient', prenom: ''}, lignes: c.lignes}),
    contenu: c => [...(c.lignes ?? []).map((l: Corps) => [l.nomMedicament, l.dosage, l.frequence, l.duree].filter(Boolean).join(', ')), c.commentaire]},
  {motif: route('/api/laboratoire/demandes/lot'), libelle: 'Demande d’analyses', reponse: () => ({creees: [], ignorees: []}),
    contenu: (c, x) => [c.priorite === 'URGENT' ? 'URGENT' : null, ...(x.details ?? []), c.renseignements]},
  {motif: route('/api/reeducation/prescriptions'), libelle: 'Prescription de rééducation', contenu: c => [c.indication, c.objectifs, c.precautions]},
  // ------------------------------------------------ Soins
  {motif: route('/api/soins/sejours/#/lignes'), libelle: c => c?.type === 'SOIN' ? 'Soin prescrit' : 'Traitement prescrit',
    contenu: (c, x) => [x.details?.[0] ?? c.libelle, c.dose, c.horaires?.length ? c.horaires.join(' · ') : 'Si besoin', c.instructions]},
  {motif: route('/api/soins/lignes/#/arret'), libelle: 'Arrêt de traitement', contenu: (c, x) => [x.details?.[0], c.motif]},
  {motif: route('/api/soins/lignes/#/administrations'), libelle: 'Prise de traitement', contenu: (c, x) => [x.details?.[0],
    c.statut === 'ADMINISTRE' ? 'Fait' : c.statut === 'REFUSE' ? 'Refusé' : 'Non fait', c.commentaire]},
  {motif: route('/api/soins/sejours/#/constantes'), libelle: 'Constantes', contenu: c => [mesure('T°', c.temperature, ' °C'),
    c.tensionSystolique ? `TA ${c.tensionSystolique}/${c.tensionDiastolique}` : null, mesure('Pouls', c.pouls), mesure('SpO₂', c.saturation, ' %'),
    mesure('FR', c.frequenceRespiratoire), mesure('Glycémie', c.glycemie, ' g/L'), mesure('Diurèse', c.diurese, ' mL'), mesure('Douleur', c.douleur, '/10'), c.commentaire]},
  {motif: route('/api/soins/sejours/#/transmissions'), libelle: 'Transmission infirmière', contenu: c => [c.texte]},
  {motif: route('/api/soins/consignes'), libelle: c => c?.audio ? 'Consigne vocale' : 'Consigne de soins', cree: ['id'], reponse: (c, ids, le) => ({...c, audio: null, id: ids['id'], creeLe: le}),
    contenu: c => [c.urgente ? 'URGENT' : null, vocal(c), c.texte]},
  {motif: route('/api/soins/consignes/#/reponse'), libelle: c => c?.comprise ? 'Consigne comprise' : 'Question au médecin', contenu: c => [vocal(c), c.commentaire]},
  {motif: route('/api/soins/consignes/#/messages'), libelle: 'Réponse à une consigne', contenu: c => [vocal(c), c.texte]},
  {motif: route('/api/soins/consignes/#/lue'), libelle: 'Réponse de l’équipe lue'},
  {motif: route('/api/soins/consignes/#/faite'), libelle: 'Soin fait', contenu: c => [vocal(c), c.texte]},
  {motif: route('/api/soins/consignes/#/annuler'), libelle: 'Consigne annulée', contenu: c => [c.motif]},
  {motif: route('/api/vaccination/patients/#/doses'), libelle: 'Dose de vaccin', contenu: (c, x) => [x.details?.[0], c.lot]},
  {motif: route('/api/vaccination/patients/#/relances'), libelle: 'Relance vaccination', contenu: c => [c.commentaire]},
  // ------------------------------------------------ Maternité et rééducation
  {motif: route('/api/maternite/grossesses/#/consultations'), libelle: 'Consultation prénatale', contenu: c => lisible(c)},
  {motif: route('/api/maternite/grossesses/#/examens'), libelle: 'Examen prénatal', contenu: c => lisible(c)},
  {motif: route('/api/maternite/grossesses/#/partographe'), libelle: 'Relevé du partographe', contenu: c => lisible(c)},
  {motif: route('/api/maternite/grossesses/#/accouchement'), libelle: 'Accouchement', contenu: c => lisible(c)},
  {motif: route('/api/maternite/grossesses/#/surveillances'), libelle: 'Surveillance après l’accouchement', contenu: c => lisible(c)},
  {motif: route('/api/maternite/grossesses/#/suites'), libelle: 'Consultation postnatale', contenu: c => lisible(c)},
  {motif: route('/api/maternite/patients/#/pf'), libelle: 'Planification familiale', contenu: c => lisible(c)},
  {motif: route('/api/reeducation/seances/#/realiser'), libelle: 'Séance de rééducation faite', contenu: c => lisible(c)},
  {motif: route('/api/reeducation/seances/#/absence'), libelle: 'Absence à une séance', contenu: c => [c.motif]},
  {motif: route('/api/reeducation/programmes/#/bilans'), libelle: 'Bilan de rééducation', contenu: c => lisible(c)},
  {motif: route('/api/reeducation/programmes/#/objectifs'), libelle: 'Objectif de rééducation', contenu: c => lisible(c)},
  {motif: route('/api/reeducation/objectifs/#/evaluer'), libelle: 'Évaluation d’objectif', contenu: c => lisible(c)},
  // ------------------------------------------------ Caisse : espèces seulement
  {motif: route('/api/caisse/patients/#/encaissements'), libelle: 'Paiement en espèces', cree: ['id'],
    refus: c => c?.mode === 'ESPECES' ? null : 'Sans connexion, seules les espèces sont acceptées : un paiement par téléphone, carte ou virement doit être vérifié en ligne.',
    reponse: (c, ids, le, x) => ({...x.reponse, id: ids['id'], emisLe: le, mode: 'ESPECES', remis: c.remis, annuleLe: null, motifAnnulation: null}),
    contenu: (c, x) => [fcfa((c.lignes ?? []).reduce((s: number, l: Corps) => s + l.montant, 0)), ...(x.details ?? [])]},
];

function vocal(c: Corps): string | null { return c.audio ? `Message vocal de ${c.dureeSecondes} s` : null; }
export function chemin(url: string): string { return url.split('?')[0].replace(/^https?:\/\/[^/]+/, ''); }
export function regleDe(methode: string, url: string): Regle | null {
  if (methode !== 'POST') return null;
  const c = chemin(url);
  return REGLES.find(r => r.motif.test(c)) ?? null;
}
export function libelleDe(regle: Regle, corps: unknown): string { return typeof regle.libelle === 'string' ? regle.libelle : regle.libelle(corps); }
export function contenuDe(s: SaisieEnAttente): string[] {
  const lignes = regleDe('POST', s.url)?.contenu?.(s.corps ?? {}, s.contexte ?? {}) ?? [];
  return lignes.filter((l): l is string => typeof l === 'string' && !!l.trim());
}
export function estPaiement(s: SaisieEnAttente): boolean { return /\/api\/caisse\/patients\/-?\d+\/encaissements$/.test(chemin(s.url)); }

// ------------------------------------------------------------------ Numéros provisoires

/** Seize chiffres négatifs : aucun vrai numéro ne ressemble à cela, on les retrouve donc à coup sûr dans une adresse ou une saisie. */
const PROVISOIRE = /-\d{16}(?!\d)/g;
let suite = 0;
export function nouveauNumero(): number { return -(Date.now() * 1000 + (suite = (suite + 1) % 1000)); }
export function estProvisoire(id: number | null | undefined): boolean { return typeof id === 'number' && id <= -1e15; }

/** Numéros provisoires cités dans une adresse ou une saisie. */
export function numerosCites(...valeurs: unknown[]): number[] {
  const trouves = new Set<number>();
  for (const v of valeurs) {
    if (v === null || v === undefined || !estLisible(v)) continue;
    for (const m of (typeof v === 'string' ? v : JSON.stringify(v)).match(PROVISOIRE) ?? []) trouves.add(Number(m));
  }
  return [...trouves];
}
/** Remplace les numéros provisoires déjà connus du serveur par les vrais. */
export function traduire<T>(valeur: T, table: ReadonlyMap<number, number>): T {
  if (valeur === null || valeur === undefined || !table.size || !estLisible(valeur)) return valeur;
  const texte = typeof valeur === 'string' ? valeur : JSON.stringify(valeur);
  let change = false;
  const traduit = texte.replace(PROVISOIRE, m => { const reel = table.get(Number(m)); if (reel === undefined) return m; change = true; return String(reel); });
  return !change ? valeur : typeof valeur === 'string' ? traduit as T : JSON.parse(traduit) as T;
}
function estLisible(v: unknown): boolean {
  return typeof v === 'string' || (typeof v === 'object' && (typeof FormData === 'undefined' || !(v instanceof FormData)) && (typeof Blob === 'undefined' || !(v instanceof Blob)));
}
export function lireChemin(objet: unknown, place: string): unknown {
  return place.split('.').reduce<unknown>((o, cle) => o && typeof o === 'object' ? (o as Record<string, unknown>)[cle] : undefined, objet);
}

// ------------------------------------------------------------------ Outils

function nomRapide(complet: string | null | undefined): {nom: string; prenom: string} {
  const mots = (complet ?? '').trim().split(/\s+/).filter(Boolean);
  return !mots.length ? {nom: 'À COMPLÉTER', prenom: 'Patient'} : mots.length === 1 ? {nom: mots[0].toUpperCase(), prenom: ''}
    : {nom: mots[mots.length - 1].toUpperCase(), prenom: mots.slice(0, -1).join(' ')};
}

function ticketProvisoire(id: number, le: string, c: Corps, x: ContexteSaisie, patient: object): object {
  return {id, description: c.description ?? '', tel: c.tel ?? '', patientAccueil: patient, motifConsultation: x.motif ?? {id: c.motifConsultationId ?? c.motifConsultation?.id ?? 0, nom: 'Consultation', prix: 0, description: ''},
    etat: 'En Attente', etatLibelle: 'En attente', estPaye: false, trie: false, consulte: false, priseEnCharge: null, prisParMoi: false, medecinSouhaite: null, dateCreation: le};
}

const NOMS: Record<string, string> = {
  dateConsultation: 'Date', faiteLe: 'Date', poids: 'Poids', tensionSystolique: 'TA max', tensionDiastolique: 'TA min', hauteurUterine: 'Hauteur utérine',
  bruitsCoeur: 'Bruits du cœur', survenuLe: 'Survenu le', observations: 'Observations', temperature: 'Température', pouls: 'Pouls', dilatation: 'Dilatation',
  techniques: 'Techniques', douleurAvant: 'Douleur avant', douleurApres: 'Douleur après', exercicesDomicile: 'Exercices à la maison', commentaire: 'Commentaire', motif: 'Motif',
  ferAcideFolique: 'Fer et acide folique', prochainRendezVous: 'Prochain rendez-vous', libelle: 'Libellé', echeance: 'Échéance',
};
/** « COURT_TERME » se lit « court terme ». */
function enClair(v: unknown): string { return typeof v === 'string' && /^[A-Z]{3,}(_[A-Z0-9]+)*$/.test(v) ? v.replace(/_/g, ' ').toLowerCase() : String(v); }

/** « hauteurUterine: 24 » devient « Hauteur utérine : 24 ». */
function lisible(corps: Corps, max = 14): string[] {
  return Object.entries(corps ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && (typeof v !== 'object' || Array.isArray(v)))
    .filter(([cle]) => !/^(id|reference)$|Id$/.test(cle)).slice(0, max)
    .map(([cle, v]) => `${NOMS[cle] ?? (cle[0].toUpperCase() + cle.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase())} : ${v === true ? 'oui'
      : Array.isArray(v) ? (typeof v[0] === 'object' ? `${v.length}` : v.map(enClair).join(', ')) : enClair(v).replace(/^(\d{4})-(\d\d)-(\d\d)(T(\d\d:\d\d).*)?$/, (_, a, m, j, __, h) => `${j}/${m}/${a}${h ? ' à ' + h : ''}`)}`);
}
