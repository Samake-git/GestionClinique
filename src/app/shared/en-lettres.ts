/** Montant en toutes lettres (jusqu'aux milliards), comme sur un reçu manuscrit. */
export function enLettres(n: number): string {
  const unites = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize',
    'quatorze', 'quinze', 'seize'];
  const dizaines = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
  const moinsDeCent = (x: number): string => {
    if (x <= 16) return unites[x];
    if (x < 20) return 'dix-' + unites[x - 10];
    const d = Math.floor(x / 10), u = x % 10;
    if (d === 7 || d === 9) return dizaines[d] + (d === 7 && u === 1 ? ' et ' : '-') + moinsDeCent(10 + u);
    if (u === 0) return dizaines[d] + (d === 8 ? 's' : '');
    return dizaines[d] + (u === 1 && d !== 8 ? ' et un' : '-' + unites[u]);
  };
  const moinsDeMille = (x: number): string => {
    const c = Math.floor(x / 100), r = x % 100;
    const cent = c === 0 ? '' : c === 1 ? 'cent' : unites[c] + ' cent' + (r === 0 ? 's' : '');
    return [cent, r ? moinsDeCent(r) : ''].filter(Boolean).join(' ');
  };
  if (n === 0) return 'Zéro';
  const parts: string[] = [];
  const milliards = Math.floor(n / 1e9), millions = Math.floor(n / 1e6) % 1000, milliers = Math.floor(n / 1000) % 1000, reste = n % 1000;
  if (milliards) parts.push(moinsDeMille(milliards) + (milliards > 1 ? ' milliards' : ' milliard'));
  if (millions) parts.push(moinsDeMille(millions) + (millions > 1 ? ' millions' : ' million'));
  if (milliers) parts.push(milliers === 1 ? 'mille' : moinsDeMille(milliers).replace(/cents$/, 'cent') + ' mille');
  if (reste) parts.push(moinsDeMille(reste));
  const texte = parts.join(' ');
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
