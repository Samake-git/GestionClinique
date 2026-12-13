/** Aides de saisie d’une ligne d’ordonnance : listes courantes et calcul de la quantité à délivrer. */
export const FORMES = ['Comprimé', 'Comprimé dispersible', 'Gélule', 'Sachet', 'Sirop', 'Suspension buvable', 'Gouttes buvables',
  'Injectable', 'Perfusion', 'Suppositoire', 'Ovule', 'Crème', 'Pommade', 'Collyre', 'Pommade ophtalmique', 'Aérosol doseur'];
export const VOIES = ['Orale', 'Intraveineuse', 'Intramusculaire', 'Sous-cutanée', 'Rectale', 'Vaginale', 'Cutanée',
  'Ophtalmique', 'Auriculaire', 'Nasale', 'Inhalée', 'Sublinguale'];
export const DOSES = ['1 comprimé', '2 comprimés', '½ comprimé', '1 gélule', '2 gélules', '1 sachet', '5 ml', '10 ml',
  '1 cuillère-mesure', '1 ampoule', '1 suppositoire', '1 application', '2 bouffées', '1 goutte'];
export const FREQUENCES = ['1 fois par jour', '2 fois par jour', '3 fois par jour', '4 fois par jour', 'Matin et soir',
  'Matin, midi et soir', 'Toutes les 8 heures', 'Toutes les 6 heures', 'Au coucher', 'Si douleur ou fièvre', 'Dose unique'];
export const DUREES = ['1 jour', '3 jours', '5 jours', '7 jours', '10 jours', '14 jours', '1 mois', '3 mois'];
export const CONSIGNES = ['Après le repas', 'Avant le repas', 'À jeun', 'Au coucher', 'Avec un grand verre d’eau',
  'Ne pas dépasser 4 prises par jour', 'Ne pas interrompre le traitement'];

/** Abréviations courantes → unité au singulier (mêmes règles que le serveur, Service/Posologie.java). */
const ABREVIATIONS: Record<string, string> = {
  comp: 'comprimé', cp: 'comprimé', cpr: 'comprimé', cps: 'comprimé', comprime: 'comprimé', comprimes: 'comprimé',
  gel: 'gélule', gelu: 'gélule', gelule: 'gélule', gelules: 'gélule',
  sach: 'sachet', sachet: 'sachet', sachets: 'sachet', sct: 'sachet',
  amp: 'ampoule', ampoule: 'ampoule', ampoules: 'ampoule',
  supp: 'suppositoire', suppo: 'suppositoire', suppositoire: 'suppositoire', ov: 'ovule', ovule: 'ovule',
  cam: 'cuillère-mesure', cm: 'cuillère-mesure', mesure: 'cuillère-mesure',
  cac: 'cuillère à café', cc: 'cuillère à café', cas: 'cuillère à soupe', cs: 'cuillère à soupe',
  gtt: 'goutte', gte: 'goutte', goutte: 'goutte', gouttes: 'goutte',
  bouf: 'bouffée', bouffee: 'bouffée', bouffees: 'bouffée', puff: 'bouffée',
  app: 'application', appl: 'application', application: 'application',
  ml: 'ml', caps: 'capsule', capsule: 'capsule',
};
const UNITES = ['comprimé', 'gélule', 'sachet', 'capsule', 'suppositoire', 'ampoule', 'ovule', 'ml'];
const NOMBRE = /^\s*(½|\d+(?:[.,]\d+)?)\s*(.*)$/;

function normaliser(texte: string | null | undefined): string {
  return (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function pluriel(unite: string, n: number): string {
  if (n <= 1 || unite === 'ml') return unite;
  return unite.startsWith('cuillère') ? unite.replace('cuillère', 'cuillères') : unite + 's';
}

function valeur(nombre: string): number {
  return nombre.startsWith('½') ? 0.5 : Number(nombre.replace(',', '.')) || 1;
}

/** Unité par défaut d’une forme, quand la dose n’est qu’un nombre. */
function uniteDeForme(forme: string | null | undefined): string {
  const f = normaliser(forme);
  if (f.includes('gelule')) return 'gélule';
  if (f.includes('comprime')) return 'comprimé';
  if (f.includes('sachet')) return 'sachet';
  if (f.includes('capsule')) return 'capsule';
  if (f.includes('suppositoire')) return 'suppositoire';
  if (f.includes('ovule') || f.includes('vaginal')) return 'ovule';
  if (f.includes('injectable')) return 'ampoule';
  if (f.includes('collyre') || f.includes('goutte')) return 'goutte';
  if (f.includes('aerosol')) return 'bouffée';
  if (f.includes('creme') || f.includes('pommade') || f.includes('gel')) return 'application';
  if (/sirop|suspension|solution|perfusion/.test(f)) return 'ml';
  return 'comprimé';
}

/** « 1 comp » → « 1 comprimé » ; « 2 » (forme Gélule) → « 2 gélules » ; « 5 » (Sirop) → « 5 ml ». */
export function doseEnLettres(saisie: string, forme?: string | null): string {
  const m = NOMBRE.exec(saisie ?? '');
  if (!m) return (saisie ?? '').trim();
  const cle = normaliser(m[2]).replace(/[.\s]+$/, '');
  const unite = !cle ? uniteDeForme(forme) : ABREVIATIONS[cle];
  if (!unite) return saisie.trim();
  const nombre = m[1].replace('.', ',');
  return `${nombre} ${pluriel(unite, valeur(nombre))}`;
}

/** « 3 » → « 3 fois par jour » ; « 8h » → « Toutes les 8 heures » ; « m et s » → « Matin et soir ». */
export function frequenceEnLettres(saisie: string): string {
  const f = normaliser(saisie).replace(/\s+/g, ' ');
  if (!f) return (saisie ?? '').trim();
  const fois = /^x?\s*(\d+)\s*(x|fois|f|\/j|\/ ?jour|x\/j|fois\/j|fois par jour|par jour)?$/.exec(f);
  if (fois) return `${fois[1]} fois par jour`;
  const heures = /^(?:toutes les |tles |\/)?\s*(\d+)\s*h(?:eures?)?$/.exec(f);
  if (heures) return `Toutes les ${heures[1]} heures`;
  if (/^(m|matin)\s*(et|-|\/)?\s*(s|soir)$/.test(f)) return 'Matin et soir';
  if (/^(m|matin)\s*(,|-|\/)?\s*(mi|midi)\s*(et|-|\/)?\s*(s|soir)$/.test(f)) return 'Matin, midi et soir';
  if (f === 'sb' || f === 'si besoin') return 'Si besoin';
  if (f === 'du' || f === 'dose unique') return 'Dose unique';
  return saisie.trim();
}

/** « 3 » ou « pendant 3 » → « 3 jours » ; « 2 sem » → « 2 semaines » ; « 1 m » → « 1 mois ». */
export function dureeEnLettres(saisie: string): string {
  const d = normaliser(saisie).replace(/^pendant\s+/, '');
  const m = /^(\d+)\s*(j|jr|jrs|jour|jours|s|sem|semaine|semaines|m|mois)?$/.exec(d);
  if (!m) return (saisie ?? '').trim();
  const n = Number(m[1]);
  const unite = m[2] ?? 'j';
  if (unite.startsWith('s')) return `${n} semaine${n > 1 ? 's' : ''}`;
  if (unite.startsWith('m')) return `${n} mois`;
  return `${n} jour${n > 1 ? 's' : ''}`;
}

/** « apres repas » → « Après le repas » ; « aj » → « À jeun ». */
export function consigneEnLettres(saisie: string): string {
  const c = normaliser(saisie).replace(/\s+/g, ' ');
  if (!c) return (saisie ?? '').trim();
  if (/^(ap|apr|apres)\.? ?(le |les )?repas$/.test(c)) return 'Après le repas';
  if (/^(av|avt|avant)\.? ?(le |les )?repas$/.test(c)) return 'Avant le repas';
  if (/^(aj|a jeun|a j)$/.test(c)) return 'À jeun';
  if (/^(au )?coucher$/.test(c)) return 'Au coucher';
  if (/^(pdt|pendant) (le |les )?repas$/.test(c)) return 'Pendant le repas';
  const t = saisie.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Phrase lue par le patient : « 1 comprimé, 3 fois par jour, pendant 3 jours. Après le repas. » */
export function phrasePosologie(dose: string, frequence: string, duree: string, consigne?: string): string {
  const parties = [dose, frequence, duree ? (normaliser(duree).startsWith('pendant') ? duree : `pendant ${duree}`) : '']
    .map(p => (p ?? '').trim()).filter(Boolean);
  if (!parties.length) return '';
  const phrase = parties.join(', ') + '.';
  return consigne?.trim() ? `${phrase} ${consigne.trim().replace(/\.$/, '')}.` : phrase;
}

function prisesParJour(frequence: string): number | null {
  const f = normaliser(frequence);
  if (f.includes('dose unique')) return 0;
  if (f.includes('matin, midi et soir')) return 3;
  if (f.includes('matin et soir')) return 2;
  if (f.includes('au coucher')) return 1;
  const heures = /toutes les (\d+) ?h/.exec(f);
  if (heures) return Math.floor(24 / Number(heures[1]));
  const fois = /(\d+) ?fois par jour/.exec(f);
  return fois ? Number(fois[1]) : null;
}

function jours(duree: string): number | null {
  const m = /(\d+) ?(jour|semaine|mois)/.exec(normaliser(duree));
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === 'semaine' ? n * 7 : m[2] === 'mois' ? n * 30 : n;
}

/** « Boîte de 20 », « Flacon de 100 ml » : nombre de boîtes ou de flacons à acheter. */
function conditionnementVendu(total: number, unite: string, presentation?: string | null): string {
  const p = /^\s*(\p{L}+)\D*?(\d+)\s*(ml)?/iu.exec(presentation ?? '');
  if (!p) return '';
  const contenant = p[1].toLowerCase();
  const contenance = Number(p[2]);
  const enMl = !!p[3];
  if (contenance <= 0 || enMl !== (unite === 'ml')) return '';
  const nombre = Math.ceil(total / contenance);
  const nom = nombre > 1 && !/[sx]$/.test(contenant) ? contenant + 's' : contenant;
  return `${nombre} ${nom} de ${contenance}${enMl ? ' ml' : ''}`;
}

/** Conditionnement courant quand la pharmacie n’a pas indiqué le sien (même règle que le serveur). */
function presentationParDefaut(unite: string, forme?: string | null): string {
  if (['comprimé', 'gélule', 'capsule'].includes(unite)) return 'Plaquette de 10';
  if (unite === 'sachet' || unite === 'suppositoire') return 'Boîte de 10';
  if (unite === 'ovule') return 'Boîte de 6';
  if (unite === 'ml') return normaliser(forme).includes('perfusion') ? '' : 'Flacon de 100 ml';
  return '';
}

function conditionnement(total: number, unite: string, presentation?: string | null, forme?: string | null): string {
  return conditionnementVendu(total, unite, presentation) || conditionnementVendu(total, unite, presentationParDefaut(unite, forme));
}

const UNITES_DOSE = ['comprimé', 'gélule', 'sachet', 'capsule', 'suppositoire', 'ampoule', 'ovule', 'ml',
  'cuillère-mesure', 'cuillère à café', 'cuillère à soupe', 'cuillère', 'goutte', 'bouffée', 'application'];

function compter(nombre: number, contenant: string): string {
  const n = Math.max(1, Math.floor(nombre));
  return `${n} ${contenant}${n > 1 ? 's' : ''}`;
}

/**
 * Ce que le patient achète, toujours en conditionnements : « 21 gélules, soit 2 boîtes de 12 », « 3 plaquettes de 10 »,
 * « 2 flacons de 100 ml », « 1 tube ». Sans conditionnement connu, un conditionnement courant ; « si besoin » : un seul.
 */
export function quantiteCalculee(dose: string, frequence: string, duree: string, presentation?: string | null,
                                 forme?: string | null): string {
  const m = NOMBRE.exec(dose ?? '');
  let unite = m ? UNITES_DOSE.find(u => m[2].trim().toLowerCase().startsWith(u)) : undefined;
  if (unite === 'cuillère') unite = 'cuillère-mesure';
  let parPrise = m && unite ? valeur(m[1]) : 0;
  if (!unite && forme) unite = uniteDeForme(forme);
  if (!unite) return '';
  if (unite.startsWith('cuillère')) { parPrise *= unite === 'cuillère à soupe' ? 15 : 5; unite = 'ml'; }
  const prises = prisesParJour(frequence);
  const nbJours = jours(duree);
  const total = parPrise <= 0 ? null : prises === 0 ? parPrise : prises === null || nbJours === null ? null : parPrise * prises * nbJours;
  if (unite === 'goutte' || unite === 'bouffée') return compter(total === null ? 1 : Math.ceil(total / 200), 'flacon');
  if (unite === 'application') return compter(nbJours === null ? 1 : Math.ceil(nbJours / 14), 'tube');
  if (total === null) return conditionnement(1, unite, presentation, forme);
  const arrondi = Math.ceil(total);
  const quantite = `${arrondi} ${pluriel(unite, arrondi)}`;
  const boites = conditionnement(arrondi, unite, presentation, forme);
  return boites ? `${quantite}, soit ${boites}` : quantite;
}

/**
 * « 21 gélules, soit 2 boîtes de 12 » délivrées en « Boîte de 12 » → 2 ; délivrées à l’unité → 21.
 * Null quand l’ordonnance ne donne pas de quantité exploitable.
 */
export function quantiteEnPresentations(prescrite: string | null | undefined, presentation: string): number | null {
  const texte = (prescrite ?? '').toLocaleLowerCase('fr');
  const boites = /soit (\d+) (\p{L}+) de (\d+)/u.exec(texte);
  const contenu = /(\d+)/.exec(presentation ?? '');
  if (boites && contenu && Number(boites[3]) === Number(contenu[1])) return Number(boites[1]);
  if (contenu && Number(contenu[1]) > 1) {
    const unites = /^(\d+)/.exec(texte);
    return unites ? Math.ceil(Number(unites[1]) / Number(contenu[1])) : null;
  }
  const premier = /^(\d+)/.exec(texte);
  return premier ? Number(premier[1]) : null;
}

/** Ouvre le PDF dans un nouvel onglet (impression) ; sans fenêtre possible, le télécharge. */
export function ouvrirPdf(fichier: Blob, nom: string): void {
  const url = URL.createObjectURL(fichier);
  const fenetre = window.open(url, '_blank');
  if (!fenetre) {
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nom;
    lien.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
