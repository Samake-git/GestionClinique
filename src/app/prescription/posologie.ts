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

const UNITES = ['comprimé', 'gélule', 'sachet', 'capsule', 'suppositoire', 'ampoule', 'ovule'];

function nombre(texte: string): number | null {
  const t = texte.trim().toLowerCase().replace(',', '.');
  if (t.startsWith('½')) return 0.5;
  const m = /^(\d+(?:\.\d+)?)/.exec(t);
  return m ? Number(m[1]) : null;
}

function prisesParJour(frequence: string): number | null {
  const f = frequence.toLowerCase();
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
  const d = duree.toLowerCase();
  const n = nombre(d);
  if (n === null) return null;
  if (d.includes('semaine')) return n * 7;
  if (d.includes('mois')) return n * 30;
  if (d.includes('jour')) return n;
  return null;
}

/** « 1 comprimé », « 3 fois par jour », « 5 jours » → « 15 comprimés ». Vide quand le calcul n’a pas de sens (sirop, si besoin…). */
export function quantiteCalculee(dose: string, frequence: string, duree: string): string {
  const unite = UNITES.find(u => dose.toLowerCase().includes(u));
  const parPrise = nombre(dose);
  if (!unite || parPrise === null) return '';
  const prises = prisesParJour(frequence);
  if (prises === 0) return `${parPrise} ${unite}${parPrise > 1 ? 's' : ''}`;
  const nbJours = jours(duree);
  if (prises === null || nbJours === null) return '';
  const total = Math.ceil(parPrise * prises * nbJours);
  return `${total} ${unite}${total > 1 ? 's' : ''}`;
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
