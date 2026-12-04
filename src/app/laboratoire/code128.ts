/**
 * Code 128 (jeu B) : lisible par toutes les douchettes du marché, pour les codes d’échantillon (lettres, chiffres, tirets).
 * Chaque motif donne la largeur des barres et des espaces en modules, en commençant par une barre.
 */
const MOTIFS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const DEBUT_B = 104;
const FIN = 106;

export interface Barre { x: number; largeur: number; }

/** Barres du code (positions en modules, zone de silence de 10 modules de chaque côté incluse). */
export function code128(texte: string): {barres: Barre[]; largeur: number} {
  const valeurs = [DEBUT_B];
  for (const caractere of texte) {
    const code = caractere.charCodeAt(0);
    if (code < 32 || code > 126) throw new Error('Caractère non pris en charge par le code-barres : ' + caractere);
    valeurs.push(code - 32);
  }
  const controle = valeurs.reduce((somme, valeur, i) => somme + valeur * (i === 0 ? 1 : i), 0) % 103;
  valeurs.push(controle, FIN);
  const barres: Barre[] = [];
  let x = 10;
  for (const valeur of valeurs) {
    [...MOTIFS[valeur]].forEach((chiffre, i) => {
      const largeur = Number(chiffre);
      if (i % 2 === 0) barres.push({x, largeur});
      x += largeur;
    });
  }
  return {barres, largeur: x + 10};
}
