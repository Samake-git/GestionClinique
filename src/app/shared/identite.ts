import { estProvisoire } from '../hors-ligne/regles-hors-ligne';
/**
 * Affichage commun de l'identité d'un patient : le même sexe, le même âge et le même numéro de dossier partout,
 * pour qu'on reconnaisse sans hésiter la bonne personne d'une page à l'autre.
 */

/** « Femme », « Homme » ou rien : les anciennes fiches ont parfois « F » / « M ». */
export function libelleSexe(sexe?: string | null): string {
  const s = (sexe ?? '').trim().toUpperCase();
  if (s === 'F' || s === 'FEMME' || s === 'FEMININ' || s === 'FÉMININ') return 'Femme';
  if (s === 'M' || s === 'H' || s === 'HOMME' || s === 'MASCULIN') return 'Homme';
  return '';
}

/** Les comptes créés sans e-mail portent une adresse technique en « .invalid » : elle n'est jamais affichée. */
export function emailVisible(email?: string | null): string {
  const e = (email ?? '').trim();
  return !e || e.toLowerCase().endsWith('.invalid') ? '' : e;
}

/** « 8 mois » avant deux ans, sinon en années ; « ≈ » quand l'âge est approximatif. */
export function libelleAge(p: {dateNaissance?: string | null; dateNaissanceEstimee?: boolean | null; age?: number | null;
  ageActuel?: number | null; ageEstime?: boolean | null}): string {
  const approx = !!(p.dateNaissanceEstimee || p.ageEstime);
  if (p.dateNaissance && !p.dateNaissanceEstimee) {
    const naissance = new Date(p.dateNaissance), maintenant = new Date();
    if (!isNaN(naissance.getTime())) {
      let mois = (maintenant.getFullYear() - naissance.getFullYear()) * 12 + maintenant.getMonth() - naissance.getMonth();
      if (maintenant.getDate() < naissance.getDate()) mois--;
      if (mois < 1) return 'Nouveau-né';
      return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
    }
  }
  const age = p.ageActuel ?? p.age;
  return age ? `${approx ? '≈ ' : ''}${age} ans` : '';
}

/** « KY-2026-00062 » ; l'identifiant interne seulement pour une très vieille fiche sans numéro. */
export function numeroDossier(p: {id: number; numeroDossier?: string | null}): string {
  return p.numeroDossier || (estProvisoire(p.id) ? 'Dossier à venir' : `Fiche nº ${p.id}`);
}

/** Ligne courte sous un nom : « KY-2026-00062 · Femme · 34 ans ». */
export function resumeIdentite(p: {id: number; numeroDossier?: string | null; sexe?: string | null; dateNaissance?: string | null;
  dateNaissanceEstimee?: boolean | null; age?: number | null; ageActuel?: number | null; ageEstime?: boolean | null}): string {
  return [numeroDossier(p), libelleSexe(p.sexe), libelleAge(p)].filter(Boolean).join(' · ');
}
