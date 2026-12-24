import { AlerteOrdonnance, ContexteOrdonnance } from '../interfaces/prescription.model';

/** Mêmes familles que le serveur (OrdonnanceService.FAMILLES) : la vérification des allergies marche aussi pendant une coupure. */
const FAMILLES: Record<string, string[]> = {
  penicilline: ['amoxicilline', 'ampicilline', 'cloxacilline', 'oxacilline', 'penicilline', 'benzathine', 'benzylpenicilline', 'phenoxymethylpenicilline', 'augmentin', 'clavulanique'],
  sulfamide: ['cotrimoxazole', 'sulfamethoxazole', 'sulfadoxine', 'sulfadiazine', 'bactrim'],
  ains: ['ibuprofene', 'diclofenac', 'ketoprofene', 'piroxicam', 'indometacine', 'acetylsalicylique', 'aspirine', 'naproxene', 'meloxicam'],
  cephalosporine: ['ceftriaxone', 'cefixime', 'cefuroxime', 'cefalexine', 'cefotaxime', 'cefadroxil'],
  quinolone: ['ciprofloxacine', 'ofloxacine', 'levofloxacine', 'norfloxacine'],
};

export function alertesLocales(contexte: ContexteOrdonnance | undefined, poids: number | null, noms: string[]): AlerteOrdonnance[] {
  const alertes: AlerteOrdonnance[] = [], vus = new Set<string>();
  // Dossier jamais ouvert sur ce poste, ou patient inscrit pendant la coupure : le médecin doit le savoir.
  if (!contexte || (contexte as {nouveau?: boolean}).nouveau)
    alertes.push({niveau: 'ATTENTION', message: 'Hors connexion, les allergies de ce patient ne sont pas connues sur ce poste : demandez-les-lui.'});
  for (const nom of noms) {
    const molecule = dci(nom);
    if (vus.has(molecule)) alertes.push({niveau: 'ATTENTION', message: `« ${nom} » figure deux fois sur l’ordonnance.`});
    vus.add(molecule);
    for (const agent of contexte?.allergiesMedicamenteuses ?? [])
      if (allergique(agent, nom)) alertes.push({niveau: 'DANGER', message: `Allergie connue à « ${agent} » : vérifiez « ${nom} ».`});
  }
  if (contexte?.ageAnnees !== null && contexte?.ageAnnees !== undefined && contexte.ageAnnees < 15 && !(poids ?? contexte.poids))
    alertes.push({niveau: 'ATTENTION', message: 'Enfant de moins de 15 ans : indiquez son poids, la dose en dépend.'});
  return alertes;
}

export function allergique(agent: string, medicament: string): boolean {
  const a = normaliser(agent), m = normaliser(medicament);
  if (!a || !m) return false;
  const molecule = dci(medicament);
  if (m.includes(a) || (molecule.length >= 4 && a.includes(molecule))) return true;
  return Object.entries(FAMILLES).some(([famille, membres]) => (a.includes(famille) || membres.some(x => a.includes(x))) && membres.some(x => m.includes(x)));
}
function dci(nom: string): string { const n = normaliser(nom); return n.split(/[^a-z]+/).find(mot => mot.length >= 3) ?? n; }
function normaliser(t: string): string { return (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
