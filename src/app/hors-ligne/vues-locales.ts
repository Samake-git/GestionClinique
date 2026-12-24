import { chemin, estPaiement, estProvisoire, SaisieEnAttente } from './regles-hors-ligne';

/**
 * Ce que l'écran doit montrer tant que les saisies gardées ne sont pas parties : les tickets créés pendant la coupure sont dans la
 * file, une prise déjà donnée n'est plus « à faire », un élément déjà payé n'est plus dû. Sans cela, on risquerait de le refaire.
 * Fonctions pures : (adresse, réponse, saisies) → réponse complétée.
 */
type Objet = any;
interface Vue { motif: RegExp; completer: (corps: Objet, x: {saisies: SaisieEnAttente[]; miennes: SaisieEnAttente[]; params: URLSearchParams; id: number}) => Objet; }

const VUES: Vue[] = [
  {motif: /^\/api\/receptionniste\/ticket\/page$/, completer: (page, {saisies, params}) => {
    const locaux = params.get('page') === '0' || !params.get('page') ? filtrerTickets(ticketsGardes(saisies), params) : [];
    return {...page, contenu: [...locaux, ...(page.contenu ?? []).map((t: Objet) => avancement(t, saisies))], total: (page.total ?? 0) + locaux.length};
  }},
  {motif: /^\/api\/receptionniste\/ticket\/compteurs$/, completer: (c, {saisies}) => {
    const n = ticketsGardes(saisies).length;
    return n ? {...c, TOUS: (c.TOUS ?? 0) + n, ATTENTE: (c.ATTENTE ?? 0) + ticketsGardes(saisies).filter(t => !t.consulte).length, CONSULTATION: (c.CONSULTATION ?? 0) + ticketsGardes(saisies).filter(t => t.consulte).length} : c;
  }},
  {motif: /^\/api\/receptionniste\/ticket\/afficher\/-?\d+$/, completer: (t, {saisies}) => avancement(t, saisies)},
  {motif: /^\/api\/triage\/tickets\/-?\d+$/, completer: (fiche, {saisies, id}) => {
    const s = saisies.find(x => chemin(x.url) === `/api/triage/tickets/${id}`);
    return s ? {...fiche, revisions: [{...(s.corps as object), revision: 0, auteurId: 0, imc: null, dateSaisie: s.saisiLe, gardee: true}, ...(fiche.revisions ?? [])]} : fiche;
  }},
  {motif: /^\/api\/medecin\/Consultation\/page$/, completer: (page, {miennes, params}) => ajouterEnTete(page, params, consultationsGardees(miennes),
    c => `${c.patient?.prenom} ${c.patient?.nom} ${c.description} ${c.note}`)},
  {motif: /^\/api\/medecin\/prescriptions\/page$/, completer: (page, {miennes, params}) => ajouterEnTete(page, params, miennes.filter(s => /prescriptions\/complete$/.test(s.url)).map(s => s.reponse),
    p => `${p.patient?.prenom} ${p.patient?.nom}`)},
  {motif: /^\/api\/caisse\/patients\/-?\d+(\/situation)?$/, completer: (situation, {saisies, id}) => situationComplete(situation, saisies, id)},
  {motif: /^\/api\/caisse\/patients\/\d+\/recus$/, completer: (tous, {saisies, id}) => {
    const gardes = saisies.filter(s => estPaiement(s) && chemin(s.url).includes(`/patients/${id}/`)).map(s => s.reponse as Objet).reverse();
    const paye = gardes.reduce((s, r) => s + r.total, 0);
    return gardes.length ? {...tous, recus: [...gardes, ...(tous.recus ?? [])], total: tous.total + paye, totalDu: Math.max(0, tous.totalDu - paye)} : tous;
  }},
  {motif: /^\/api\/caisse\/file$/, completer: (file, {saisies, params}) => fileComplete(file, saisies, params)},
  {motif: /^\/api\/soins\/sejours\/-?\d+$/, completer: (fiche, {saisies, id}) => ficheSoins(fiche, saisies, id)},
  {motif: /^\/api\/soins\/tableau$/, completer: (lignes, {saisies}) => (lignes ?? []).map((l: Objet) => {
    const releve = saisies.filter(s => chemin(s.url) === `/api/soins/sejours/${l.sejourId}/constantes`).at(-1);
    return {...l, prises: (l.prises ?? []).map((p: Objet) => prise(p, saisies)), derniereConstante: releve ? constante(releve) : l.derniereConstante};
  })},
];

/** Complète une réponse du serveur (ou sa copie) avec ce qui a été fait sur ce poste et n'est pas encore parti. */
export function completer(url: string, corps: unknown, saisies: SaisieEnAttente[], moi: string | null): unknown {
  if (!saisies.length || corps === null || typeof corps !== 'object') return corps;
  const c = chemin(url), vue = VUES.find(v => v.motif.test(c));
  if (!vue) return corps;
  const valables = saisies.filter(s => s.etat !== 'REFUSEE');
  if (!valables.length) return corps;
  return vue.completer(corps, {saisies: valables, miennes: valables.filter(s => s.utilisateur === moi), params: parametres(url), id: Number(/-?\d+/.exec(c.replace(/^.*?\/(?=-?\d)/, ''))?.[0])});
}

/**
 * Réponse composée sur ce poste quand le réseau manque et que la page demandée n'a jamais été vue : fiche créée pendant la coupure,
 * recherche dans les copies déjà reçues. Renvoie undefined quand on ne sait pas : l'écran dit alors qu'il faut le réseau.
 */
export async function repondreLocalement(url: string, saisies: SaisieEnAttente[], copies: (motif: RegExp) => Promise<Objet[]>): Promise<unknown> {
  const c = chemin(url), params = parametres(url), id = Number(/\/(-?\d+)(?:\/|$)/.exec(c)?.[1]);
  const valables = saisies.filter(s => s.etat !== 'REFUSEE');
  if (/^\/api\/receptionniste\/ticket\/afficher\/-?\d+$/.test(c)) return ticketsGardes(valables).find(t => t.id === id) ?? (await ticketsVus(copies)).find(t => t.id === id);
  if (/^\/api\/receptionniste\/ticket\/page$/.test(c)) {
    const tous = await copies(/^\/api\/receptionniste\/ticket\/page$/);
    if (!tous.length) return undefined;
    const trouves = filtrerTickets(await ticketsVus(copies), params), page = Number(params.get('page') ?? 0), taille = Number(params.get('taille') ?? 25);
    return {contenu: trouves.slice(page * taille, (page + 1) * taille), total: trouves.length};
  }
  if (/^\/api\/receptionniste\/ticket\/compteurs$/.test(c)) return {};
  if (/^\/api\/triage\/tickets\/-?\d+$/.test(c)) {
    const t = ticketsGardes(valables).find(x => x.id === id) ?? (await ticketsVus(copies)).find(x => x.id === id);
    // Un triage déjà fait mais jamais reçu ici ne doit pas être refait : on préfère dire qu'on ne sait pas.
    if (!t || (t.trie && !valables.some(s => chemin(s.url) === c))) return undefined;
    return {ticketId: id, prenom: t.patientAccueil?.prenom ?? '', nom: t.patientAccueil?.nom ?? '', cloture: false, revisions: []};
  }
  if (/^\/api\/caisse\/patients\/-?\d+(\/situation)?$/.test(c)) {
    if (estProvisoire(id)) {
      const t = ticketsGardes(valables).find(x => x.patientAccueil?.id === id);
      return t ? {patient: patientCaisse(t.patientAccueil), totalDu: 0, dettes: [], recus: []} : undefined;
    }
    const file = fileGardee((await copies(/^\/api\/caisse\/file$/)).filter(f => Array.isArray(f?.patients)));
    const du = file?.patients.find((p: Objet) => p.patient?.id === id);
    if (du) return {patient: du.patient, totalDu: du.total, dettes: du.dettes, recus: []};
    const t = ticketsGardes(valables).find(x => x.patientAccueil?.id === id);
    return t ? {patient: patientCaisse(t.patientAccueil), totalDu: 0, dettes: [], recus: []} : undefined;
  }
  if (/^\/api\/caisse\/file$/.test(c)) {
    const file = fileGardee((await copies(/^\/api\/caisse\/file$/)).filter(f => Array.isArray(f?.patients)));
    return file && chercherFile(file, params);
  }
  if (/^\/api\/medecin\/(Consultation|prescriptions)\/page$/.test(c)) {
    const vues = await copies(new RegExp(`^${c}$`)), q = normaliser(params.get('q') ?? ''), page = Number(params.get('page') ?? 0), taille = Number(params.get('taille') ?? 25);
    if (!vues.length && !valables.some(s => /\/Consultation\/ajouter$|\/prescriptions\/complete$/.test(s.url))) return undefined;
    const connues = [...new Map(vues.flatMap(v => v.contenu ?? []).reverse().map((o: Objet) => [o.id, o] as const)).values()]
      .filter(o => !q || normaliser(`${o.patient?.prenom} ${o.patient?.nom} ${o.description ?? ''} ${o.note ?? ''}`).includes(q)).sort((a, b) => b.id - a.id);
    return {contenu: connues.slice(page * taille, (page + 1) * taille), total: connues.length};
  }
  // Consignes d'un patient : la liste de toutes celles en cours, déjà reçue, contient les siennes.
  if (/^\/api\/soins\/consignes\/patients\/\d+$/.test(c)) {
    const toutes = (await copies(/^\/api\/soins\/consignes$/)).find(Array.isArray) as Objet[] | undefined;
    return toutes?.filter(x => x.patientId === id);
  }
  if (!estProvisoire(id)) return undefined;
  // Patient inscrit pendant la coupure : rien n'est encore connu de lui.
  if (/^\/api\/medecin\/Consultation\/patient\/-?\d+$/.test(c)) return {allergies: [], antecedents: [], masquees: 0, visites: []};
  if (/^\/api\/medecin\/prescriptions\/contexte\/-?\d+$/.test(c)) return {patientId: id, patient: '', allergies: [], allergiesMedicamenteuses: [], poids: null, nouveau: true};
  if (/^\/api\/soins\/consignes\/patients\/-?\d+$/.test(c)) return [];
  if (/^\/api\/assurances\/patients\/-?\d+\/couvertures$/.test(c)) return [];
  return undefined;
}

// ------------------------------------------------------------------ Tickets

function ticketsGardes(saisies: SaisieEnAttente[]): Objet[] {
  return saisies.filter(s => /\/api\/receptionniste\/ticket\/(Creer|rapide)$/.test(s.url)).map(s => avancement({...(s.reponse as object)}, saisies)).reverse();
}

async function ticketsVus(copies: (motif: RegExp) => Promise<Objet[]>): Promise<Objet[]> {
  const vus = new Map<number, Objet>();
  // De la copie la plus récente à la plus ancienne : la première rencontrée est la bonne.
  for (const page of await copies(/^\/api\/receptionniste\/ticket\/page$/)) for (const t of page.contenu ?? []) if (!vus.has(t.id)) vus.set(t.id, t);
  return [...vus.values()];
}

/** Étapes franchies sur ce poste pendant la coupure : payé, trié, consulté. */
function avancement(t: Objet, saisies: SaisieEnAttente[]): Objet {
  const paye = saisies.some(s => estPaiement(s) && (s.corps as Objet).lignes?.some((l: Objet) => l.source === 'VISITE' && l.id === t.id));
  const trie = saisies.some(s => chemin(s.url) === `/api/triage/tickets/${t.id}`);
  const consulte = saisies.some(s => /\/Consultation\/ajouter$/.test(s.url) && (s.corps as Objet).ticketId === t.id);
  if (!paye && !trie && !consulte) return t;
  return {...t, estPaye: t.estPaye || paye, trie: t.trie || trie, consulte: t.consulte || consulte,
    ...(consulte ? {etat: 'En consultation', etatLibelle: 'En consultation', prisParMoi: true} : {})};
}

const ETATS: Record<string, string[]> = {ATTENTE: ['En Attente', 'En attente', 'en attente'], PRIS: ['En cours'], CONSULTATION: ['En consultation'], TRAITE: ['Traiter']};
function filtrerTickets(tickets: Objet[], params: URLSearchParams): Objet[] {
  const q = normaliser(params.get('q') ?? ''), etat = params.get('etat') ?? '', periode = params.get('periode') ?? 'tout';
  const minuit = new Date();
  minuit.setUTCHours(0, 0, 0, 0);
  const depuis = periode === 'jour' ? minuit.getTime() : periode === 'semaine' ? minuit.getTime() - 6 * 86_400_000 : 0;
  const trouves = tickets.filter(t => {
    if (etat === 'MES' ? !t.prisParMoi : etat && !(ETATS[etat] ?? []).includes(t.etat)) return false;
    if (depuis && t.dateCreation && Date.parse(t.dateCreation) < depuis) return false;
    const p = t.patientAccueil;
    return !q || normaliser(`${p?.prenom ?? ''} ${p?.nom ?? ''} ${p?.prenom ?? ''} ${p?.numeroDossier ?? ''} ${t.tel ?? ''} ${t.motifConsultation?.nom ?? ''} ${t.numero ?? t.id}`).includes(q);
  });
  const sens = params.get('ordre') === 'ancien' ? 1 : -1;
  return trouves.sort((a, b) => sens * (Date.parse(a.dateCreation ?? '') - Date.parse(b.dateCreation ?? '')));
}

function consultationsGardees(saisies: SaisieEnAttente[]): Objet[] { return saisies.filter(s => /\/Consultation\/ajouter$/.test(s.url)).map(s => s.reponse); }

function ajouterEnTete(page: Objet, params: URLSearchParams, gardees: Objet[], texte: (o: Objet) => string): Objet {
  if (Number(params.get('page') ?? 0) > 0) return page;
  const q = normaliser(params.get('q') ?? ''), en = gardees.filter(o => !q || normaliser(texte(o)).includes(q)).reverse();
  return en.length ? {...page, contenu: [...en, ...(page.contenu ?? [])], total: (page.total ?? 0) + en.length} : page;
}

// ------------------------------------------------------------------ Caisse

function patientCaisse(p: Objet): Objet { return {id: p.id, nom: `${p.prenom ?? ''} ${p.nom ?? ''}`.trim(), numeroDossier: p.numeroDossier ?? null, sexe: p.sexe ?? null, age: p.age ? `${p.age} ans` : null, telephone: p.phone ?? null}; }

/** Dettes nées pendant la coupure : le prix du motif de chaque ticket créé ici. */
function dettesGardees(saisies: SaisieEnAttente[], patient?: number): Objet[] {
  return saisies.filter(s => /\/api\/receptionniste\/ticket\/(Creer|rapide)$/.test(s.url)).map(s => s.reponse as Objet)
    .filter(t => t && t.motifConsultation?.prix > 0 && (patient === undefined || t.patientAccueil?.id === patient))
    .map(t => ({source: 'VISITE', id: t.id, service: 'Accueil', libelle: t.motifConsultation.nom, details: [], depuis: t.dateCreation, total: t.motifConsultation.prix,
      partAssureur: 0, encaisse: 0, reste: t.motifConsultation.prix, maximum: t.motifConsultation.prix, patientId: t.patientAccueil?.id, patient: t.patientAccueil,
      elements: [{libelle: t.motifConsultation.nom, quantite: 1, prixUnitaire: t.motifConsultation.prix, montant: t.motifConsultation.prix}]}));
}

function dejaPaye(saisies: SaisieEnAttente[], source: string, id: number): number {
  return saisies.filter(estPaiement).flatMap(s => (s.corps as Objet).lignes ?? []).filter((l: Objet) => l.source === source && l.id === id).reduce((s: number, l: Objet) => s + l.montant, 0);
}

function deduire(dettes: Objet[], saisies: SaisieEnAttente[]): Objet[] {
  return dettes.map(d => {
    const paye = dejaPaye(saisies, d.source, d.id);
    if (!paye) return d;
    const reste = Math.max(0, d.reste - paye), restants = resteAPayer(d.aPayer ?? d.elements ?? [], paye, d.reste);
    return {...d, encaisse: d.encaisse + paye, reste, maximum: Math.max(0, d.maximum - paye), aPayer: restants,
      assurance: d.partAssureur ? Math.max(0, restants.reduce((s, e) => s + e.montant, 0) - reste) : 0};
  }).filter(d => d.maximum > 0);
}

/** Éléments encore dus après un paiement gardé sur le poste, dans l'ordre où ils sont facturés (même règle que le serveur). */
function resteAPayer(elements: Objet[], paye: number, du: number): Objet[] {
  const total = elements.reduce((s, e) => s + e.montant, 0);
  let couvert = paye >= du ? total : Math.floor(paye * total / Math.max(1, du));
  return elements.flatMap(e => {
    const pris = Math.min(e.montant, couvert), reste = e.montant - pris;
    couvert -= pris;
    if (!pris) return [e];
    if (!reste) return [];
    return [e.prixUnitaire > 0 && reste % e.prixUnitaire === 0 ? {...e, quantite: reste / e.prixUnitaire, montant: reste}
      : {libelle: `${e.libelle.replace(/ \(solde\)$/, '')} (solde)`, quantite: null, prixUnitaire: null, montant: reste}];
  });
}

function situationComplete(situation: Objet, saisies: SaisieEnAttente[], id: number): Objet {
  const connues = new Set((situation.dettes ?? []).map((d: Objet) => d.source + d.id));
  const dettes = deduire([...dettesGardees(saisies, id).filter(d => !connues.has(d.source + d.id)), ...(situation.dettes ?? [])], saisies);
  const recus = saisies.filter(s => estPaiement(s) && chemin(s.url).includes(`/patients/${id}/`)).map(s => s.reponse).reverse();
  return {...situation, dettes, totalDu: dettes.reduce((s, d) => s + d.reste, 0), recus: [...recus, ...(situation.recus ?? [])]};
}

const temps = (date?: string | null) => date ? Date.parse(date) : 0;

/**
 * File de la caisse connue de ce poste. La dernière liste reçue fait foi ; si elle est coupée (plus de cent patients), les suivants
 * viennent de la liste longue gardée pour les coupures, sauf ceux qui auraient dû y figurer : ceux-là ont payé entre-temps.
 */
function fileGardee(copies: Objet[]): Objet | undefined {
  const entieres = copies.filter(f => f.trouves === undefined || f.trouves === f.nombre), base = entieres[0] ?? copies[0];
  const recente = entieres.find(f => f.patients.every((p: Objet, i: number, l: Objet[]) => !i || temps(l[i - 1].depuis) >= temps(p.depuis)));
  if (!recente || recente.patients.length >= (recente.nombre ?? 0)) return recente ?? base;
  const vus = new Set(recente.patients.map((p: Objet) => p.patient.id)), limite = temps(recente.patients.at(-1)?.depuis), suite: Objet[] = [];
  for (const copie of entieres) for (const p of copie.patients) if (!vus.has(p.patient.id) && temps(p.depuis) <= limite) { vus.add(p.patient.id); suite.push(p); }
  return {...recente, patients: [...recente.patients, ...suite]};
}

/** Recherche, service et ordre choisis à l'écran, appliqués ici comme le ferait le serveur. */
function chercherFile(file: Objet, params: URLSearchParams): Objet {
  const service = params.get('service') ?? '', ordre = params.get('ordre') ?? 'RECENT';
  const recherche = params.get('recherche') ?? '', tient = (p: Objet) => recherche && tientTicket(p, recherche) ? 0 : 1;
  const patients = file.patients.filter((p: Objet) => correspond(p, recherche) && (!service || p.services.includes(service)))
    .sort((a: Objet, b: Objet) => tient(a) - tient(b) || (ordre === 'MONTANT' ? b.total - a.total : ordre === 'ANCIEN' ? temps(a.depuis) - temps(b.depuis) : temps(b.depuis) - temps(a.depuis)));
  return {...file, patients, trouves: patients.length};
}

/** « 12 » ou « nº 12 » : le patient qui a ce ticket en main. */
function tientTicket(p: Objet, recherche: string): boolean {
  const numero = normaliser(recherche).replace(/^(n[°ºo]\s*|#)/, '');
  return /^\d{1,9}$/.test(numero) && (p.dettes ?? []).some((d: Objet) => d.source === 'VISITE' && d.numero === Number(numero));
}

function correspond(p: Objet, recherche: string): boolean {
  const q = normaliser(recherche), chiffres = /^[\d\s+().-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  if (tientTicket(p, q)) return true;
  if (/^(n[°ºo]\s*(?=\d)|#)/.test(q)) return false;
  const texte = normaliser(`${p.patient.nom} ${p.patient.numeroDossier ?? ''} ${p.patient.telephone ?? ''}`);
  return q.split(/\s+/).every(mot => texte.includes(mot)) || chiffres.length >= 4 && (p.patient.telephone ?? '').replace(/\D/g, '').includes(chiffres);
}

function fileComplete(file: Objet, saisies: SaisieEnAttente[], params: URLSearchParams): Objet {
  const recherche = params.get('recherche') ?? '', service = params.get('service') ?? '';
  const patients: Objet[] = (file.patients ?? []).map((p: Objet) => ({...p, dettes: [...(p.dettes ?? [])]}));
  for (const d of dettesGardees(saisies)) {
    let p = patients.find(x => x.patient.id === d.patientId);
    if (!p) {
      p = {patient: patientCaisse(d.patient), dettes: [], depuis: d.depuis, total: 0, services: []};
      if (!correspond(p, recherche) || service && d.service !== service) continue;
      patients.unshift(p);
    }
    p.dettes.unshift(d);
  }
  const suivis = patients.map(p => {
    const dettes = deduire(p.dettes, saisies);
    return {...p, dettes, total: dettes.reduce((s, d) => s + d.reste, 0), services: [...new Set(dettes.map(d => d.service))]};
  }).filter(p => p.dettes.length);
  // Les totaux du serveur portent sur toute la file : on ne leur ajoute que ce qui a changé sur ce poste.
  const somme = (liste: Objet[]) => liste.reduce((s, p) => s + (p.total ?? 0), 0), avant = file.patients ?? [], ecart = suivis.length - avant.length;
  const services: Record<string, number> = {...(file.services ?? {})};
  for (const [liste, sens] of [[avant, -1], [suivis, 1]] as const) for (const p of liste) for (const s of p.services ?? []) services[s] = (services[s] ?? 0) + sens;
  for (const s of Object.keys(services)) if (services[s] <= 0) delete services[s];
  return {...file, patients: suivis, totalDu: Math.max(0, (file.totalDu ?? somme(avant)) + somme(suivis) - somme(avant)), services,
    nombre: Math.max(0, (file.nombre ?? avant.length) + ecart), trouves: Math.max(suivis.length, (file.trouves ?? avant.length) + ecart)};
}

// ------------------------------------------------------------------ Soins

function prise(p: Objet, saisies: SaisieEnAttente[]): Objet {
  if (p.administrationId) return p;
  const s = saisies.find(x => chemin(x.url) === `/api/soins/lignes/${p.ligneId}/administrations` && (x.corps as Objet).prevueLe && Date.parse((x.corps as Objet).prevueLe) === Date.parse(p.heure));
  // Numéro 0 : déjà notée ici, elle ne se refait pas ; elle s'annulera une fois partie.
  return s ? {...p, etat: (s.corps as Objet).statut, faiteLe: s.saisiLe, commentaire: (s.corps as Objet).commentaire, auteur: null, administrationId: 0, gardee: true} : p;
}

function donnees(fiche: Objet, saisies: SaisieEnAttente[]): Objet[] {
  const libelles = new Map((fiche.lignes ?? []).map((l: Objet) => [l.id, l.libelle] as const));
  return saisies.flatMap(s => {
    const ligne = Number(/^\/api\/soins\/lignes\/(\d+)\/administrations$/.exec(chemin(s.url))?.[1]);
    if (!libelles.has(ligne) || (fiche.jour && s.saisiLe.slice(0, 10) !== fiche.jour)) return [];
    const c = s.corps as Objet;
    return [{id: -Date.parse(s.saisiLe), ligneId: ligne, libelle: libelles.get(ligne), statut: c.statut, faiteLe: s.saisiLe, commentaire: c.commentaire,
      auteur: null, facture: false, annuleLe: null, motifAnnulation: null, gardee: true}];
  }).reverse();
}

function constante(s: SaisieEnAttente): Objet {
  return {temperature: null, tensionSystolique: null, tensionDiastolique: null, pouls: null, frequenceRespiratoire: null, saturation: null, glycemie: null,
    diurese: null, douleur: null, commentaire: null, ...(s.corps as object), id: -Date.parse(s.saisiLe), priseLe: s.saisiLe, auteur: null, gardee: true};
}

function ficheSoins(fiche: Objet, saisies: SaisieEnAttente[], sejour: number): Objet {
  const du = (fin: string) => saisies.filter(s => chemin(s.url) === `/api/soins/sejours/${sejour}/${fin}`);
  const arrets = new Map(saisies.map(s => [Number(/\/api\/soins\/lignes\/(\d+)\/arret$/.exec(s.url)?.[1]), s] as const).filter(([id]) => id));
  const nouvelles = du('lignes').map(s => {
    const c = s.corps as Objet;
    return {...c, id: -Date.parse(s.saisiLe), libelle: s.contexte?.details?.[0] ?? c.libelle, siBesoin: !c.horaires?.length, quantiteParPrise: c.quantiteParPrise ?? 1, prixUnitaire: 0, tarif: c.tarif ?? 0,
      debut: c.debut ?? s.saisiLe.slice(0, 10), creeLe: s.saisiLe, arreteLe: null, motifArret: null, stock: null, gardee: true};
  });
  return {...fiche,
    planning: (fiche.planning ?? []).filter((p: Objet) => !(arrets.has(p.ligneId) && !p.administrationId)).map((p: Objet) => prise(p, saisies)),
    // Les prises « si besoin » données pendant la coupure restent visibles, pour ne pas les redonner.
    administrations: [...donnees(fiche, saisies), ...(fiche.administrations ?? [])],
    lignes: [...nouvelles, ...(fiche.lignes ?? []).map((l: Objet) => arrets.has(l.id) ? {...l, arreteLe: arrets.get(l.id)!.saisiLe, motifArret: (arrets.get(l.id)!.corps as Objet).motif} : l)],
    constantes: [...du('constantes').map(constante).reverse(), ...(fiche.constantes ?? [])],
    transmissions: [...du('transmissions').map(s => ({...(s.corps as object), id: -Date.parse(s.saisiLe), creeLe: s.saisiLe, auteur: null, gardee: true})).reverse(), ...(fiche.transmissions ?? [])],
  };
}

// ------------------------------------------------------------------ Outils

function parametres(url: string): URLSearchParams { return new URLSearchParams(url.split('?')[1] ?? ''); }
function normaliser(v: string): string { return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
