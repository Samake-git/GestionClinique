import { SaisieEnAttente } from './regles-hors-ligne';
import { completer, repondreLocalement } from './vues-locales';

const T = -1790000000000001, P = -1790000000000002;
const saisie = (url: string, corps: unknown, plus: Partial<SaisieEnAttente> = {}): SaisieEnAttente =>
  ({cle: url + JSON.stringify(corps), utilisateur: '5', url, corps, libelle: '', saisiLe: '2026-12-22T10:00:00Z', etat: 'EN_ATTENTE', tentatives: 0, ...plus});
const ticket = saisie('/api/receptionniste/ticket/rapide', {}, {reponse: {id: T, patientAccueil: {id: P, nom: 'DIARRA', prenom: 'Awa', phone: '76000000'}, tel: '76000000',
  motifConsultation: {id: 1, nom: 'Consultation', prix: 5000}, etat: 'En Attente', dateCreation: '2026-12-22T10:00:00Z'}});
const paiement = saisie(`/api/caisse/patients/${P}/encaissements`, {mode: 'ESPECES', lignes: [{source: 'VISITE', id: T, montant: 5000}]}, {reponse: {id: -1790000000000003, total: 5000, lignes: []}});
const page = '/api/receptionniste/ticket/page?q=&page=0&taille=25&etat=&periode=tout&ordre=recent';
const sansCopie = async () => [];

describe('vues pendant une coupure', () => {
  it('montre le ticket créé, puis ses étapes franchies', () => {
    const vue = completer(page, {contenu: [{id: 9}], total: 1}, [ticket, paiement, saisie(`/api/triage/tickets/${T}`, {priorite: 'NORMALE'})], '5') as any;
    expect(vue.total).toBe(2);
    expect(vue.contenu[0]).toEqual(jasmine.objectContaining({id: T, estPaye: true, trie: true}));
  });
  it('filtre les tickets gardés comme le serveur', () => {
    const cherche = (q: string) => (completer(page.replace('q=', 'q=' + q), {contenu: [], total: 0}, [ticket], '5') as any).contenu.length;
    expect(cherche('awa diarra')).toBe(1);
    expect(cherche('traore')).toBe(0);
  });
  it('fait entrer la dette en caisse, puis la solde', async () => {
    const du = await repondreLocalement(`/api/caisse/patients/${P}`, [ticket], sansCopie);
    expect((completer(`/api/caisse/patients/${P}`, du, [ticket], '5') as any).totalDu).toBe(5000);
    const apres = completer(`/api/caisse/patients/${P}`, du, [ticket, paiement], '5') as any;
    expect(apres.totalDu).toBe(0);
    expect(apres.dettes.length).toBe(0);
    expect(apres.recus.length).toBe(1);
  });
  it('ne réclame pas deux fois un paiement déjà reçu', () => {
    const dette = {source: 'VISITE', id: 3, service: 'Accueil', libelle: 'x', total: 5000, encaisse: 0, reste: 5000, maximum: 5000};
    const file = {patients: [{patient: {id: 8, nom: 'KEITA'}, total: 5000, dettes: [dette]}], totalDu: 5000};
    const paye = saisie('/api/caisse/patients/8/encaissements', {mode: 'ESPECES', lignes: [{source: 'VISITE', id: 3, montant: 2000}]});
    expect((completer('/api/caisse/file?recherche=', file, [paye], '5') as any).totalDu).toBe(3000);
    expect((completer('/api/caisse/file?recherche=', file, [{...paye, etat: 'REFUSEE'}], '5') as any).totalDu).toBe(5000);
  });
  it('garde les totaux de toute la file quand la liste est coupée aux premiers patients', () => {
    const dette = {source: 'VISITE', id: 3, service: 'Accueil', libelle: 'x', total: 5000, encaisse: 0, reste: 5000, maximum: 5000};
    const file = {patients: [{patient: {id: 8, nom: 'KEITA'}, total: 5000, services: ['Accueil'], dettes: [dette]}], totalDu: 905000, nombre: 181, trouves: 181, services: {Accueil: 150, Pharmacie: 40}};
    const paye = saisie('/api/caisse/patients/8/encaissements', {mode: 'ESPECES', lignes: [{source: 'VISITE', id: 3, montant: 5000}]});
    const vue = completer('/api/caisse/file?recherche=', file, [paye, ticket], '5') as any;
    expect(vue.totalDu).toBe(905000);
    expect([vue.nombre, vue.trouves, vue.services.Accueil]).toEqual([181, 181, 150]);
    expect(vue.patients.map((p: any) => p.patient.nom)).toEqual(['Awa DIARRA']);
    expect((completer('/api/caisse/file?recherche=keita', {...file, patients: []}, [ticket], '5') as any).patients.length).toBe(0);
  });
  it('retrouve en coupure un patient de la liste longue, mais pas celui qui a payé entre-temps', async () => {
    const du = (id: number, nom: string, heure: number, telephone = '') => ({patient: {id, nom, telephone}, total: 1000, depuis: `2026-12-22T${heure}:00:00Z`, services: [id % 2 ? 'Accueil' : 'Pharmacie'],
      dettes: [{source: 'VISITE', id, numero: id + 100, reste: 1000, maximum: 1000}]});
    const longue = {patients: [du(1, 'Awa KEITA', 18), du(2, 'Moussa TRAORE', 17), du(3, 'Fanta SISSOKO', 12, '76 12 34 56'), du(4, 'Bakary KEITA', 11)], nombre: 4, trouves: 4, totalDu: 4000, services: {}};
    const recente = {patients: [du(1, 'Awa KEITA', 18), du(5, 'Issa COULIBALY', 16)], nombre: 4, trouves: 4, totalDu: 4000, services: {}};
    const cherche = async (suite: string) => ((await repondreLocalement('/api/caisse/file?' + suite, [], async () => [recente, longue])) as any).patients.map((p: any) => p.patient.id);
    expect(await cherche('recherche=')).toEqual([1, 5, 3, 4]); // le patient 2 devait être dans la liste récente : il a payé
    expect(await cherche('recherche=keita')).toEqual([1, 4]);
    expect(await cherche('recherche=sissoko%20fanta')).toEqual([3]);
    expect(await cherche('recherche=761234')).toEqual([3]);
    expect(await cherche('recherche=n%C2%BA%20104')).toEqual([4]);
    expect(await cherche('recherche=&service=Pharmacie')).toEqual([4]);
    expect(await cherche('recherche=&ordre=ANCIEN')).toEqual([4, 3, 5, 1]);
    expect((await repondreLocalement('/api/caisse/patients/3', [], async () => [recente, longue]) as any).totalDu).toBe(1000);
  });
  it('ne montre à payer que ce qui ne l’est pas encore', () => {
    const e = (libelle: string, montant: number, quantite = 1) => ({libelle, quantite, prixUnitaire: montant / quantite, montant});
    const vue = (dette: object, montant: number) => (completer('/api/caisse/patients/8', {dettes: [{source: 'VISITE', id: 3, encaisse: 0, partAssureur: 0, ...dette}], recus: []},
      [saisie('/api/caisse/patients/8/encaissements', {mode: 'ESPECES', lignes: [{source: 'VISITE', id: 3, montant}]})], '5') as any).dettes[0];
    const deux = {reste: 5000, maximum: 5000, aPayer: [e('Consultation', 2000), e('NFS', 3000)]};
    expect(vue(deux, 2000).aPayer).toEqual([e('NFS', 3000)]);
    expect(vue(deux, 4000).aPayer).toEqual([{libelle: 'NFS (solde)', quantite: null, prixUnitaire: null, montant: 1000}]);
    expect(vue({reste: 30000, maximum: 30000, aPayer: [e('Nuitée', 30000, 3)]}, 10000).aPayer).toEqual([e('Nuitée', 20000, 2)]);
    // 80 % pris en charge : 400 versés règlent la consultation de 2 000.
    const assure = vue({partAssureur: 4000, reste: 1000, maximum: 1000, aPayer: deux.aPayer}, 400);
    expect(assure.aPayer).toEqual([e('NFS', 3000)]);
    expect(assure.assurance).toBe(2400);
  });
  it('ajoute les paiements gardés à tous les reçus du patient', () => {
    const paye = saisie('/api/caisse/patients/8/encaissements', {mode: 'ESPECES', lignes: []}, {reponse: {id: -1, total: 2000, lignes: []}});
    expect(completer('/api/caisse/patients/8/recus', {recus: [{id: 1}], autres: [], total: 5000, totalDu: 3000}, [paye], '5'))
      .toEqual(jasmine.objectContaining({recus: [{id: -1, total: 2000, lignes: []}, {id: 1}], total: 7000, totalDu: 1000}));
  });
  it('ne propose jamais deux fois la même prise de traitement', () => {
    const fiche = {planning: [{ligneId: 4, heure: '2026-12-22T14:00:00Z', etat: 'EN_RETARD', administrationId: null}, {ligneId: 4, heure: '2026-12-22T20:00:00Z', etat: 'A_FAIRE', administrationId: null}],
      lignes: [{id: 4}], constantes: [], transmissions: []};
    const donnee = saisie('/api/soins/lignes/4/administrations', {prevueLe: '2026-12-22T14:00:00.000Z', statut: 'ADMINISTRE', commentaire: null});
    const vue = completer('/api/soins/sejours/2?jour=2026-12-22', fiche, [donnee], '5') as any;
    expect(vue.planning.map((p: any) => p.etat)).toEqual(['ADMINISTRE', 'A_FAIRE']);
    const tableau = completer('/api/soins/tableau?jour=2026-12-22', [{sejourId: 2, prises: fiche.planning}], [donnee], '5') as any;
    expect(tableau[0].prises[0].etat).toBe('ADMINISTRE');
  });
  it('retire du plan un traitement arrêté et montre la surveillance saisie', () => {
    const fiche = {planning: [{ligneId: 4, heure: '2026-12-22T14:00:00Z', etat: 'A_FAIRE', administrationId: null}], lignes: [{id: 4, arreteLe: null}], constantes: [], transmissions: []};
    const vue = completer('/api/soins/sejours/2', fiche, [saisie('/api/soins/lignes/4/arret', {motif: 'Allergie'}), saisie('/api/soins/sejours/2/constantes', {temperature: 39}),
      saisie('/api/soins/sejours/3/constantes', {temperature: 40})], '5') as any;
    expect(vue.planning.length).toBe(0);
    expect(vue.lignes[0].motifArret).toBe('Allergie');
    expect(vue.constantes.map((c: any) => c.temperature)).toEqual([39]);
  });
  it('ne montre une consultation gardée qu’à son auteur', () => {
    const c = saisie('/api/medecin/Consultation/ajouter', {ticketId: T}, {reponse: {id: -1790000000000004, patient: {nom: 'DIARRA', prenom: 'Awa'}, description: '', note: 'Paludisme'}});
    const vue = (moi: string) => (completer('/api/medecin/Consultation/page?q=&page=0&taille=25', {contenu: [], total: 0}, [c], moi) as any).total;
    expect(vue('5')).toBe(1);
    expect(vue('6')).toBe(0);
  });
  it('dit qu’il ne sait pas plutôt que d’inventer', async () => {
    expect(await repondreLocalement('/api/triage/tickets/55', [], sansCopie)).toBeUndefined();
    expect(await repondreLocalement('/api/caisse/patients/8', [], sansCopie)).toBeUndefined();
    expect(await repondreLocalement('/api/medecin/Consultation/patient/8', [], sansCopie)).toBeUndefined();
    const dejaTrie = async () => [{contenu: [{id: 55, trie: true, patientAccueil: {nom: 'A', prenom: 'B'}}]}];
    expect(await repondreLocalement('/api/triage/tickets/55', [], dejaTrie)).toBeUndefined();
  });
  it('laisse visible un « si besoin » donné pendant la coupure', () => {
    const fiche = {jour: '2026-12-22', planning: [], lignes: [{id: 6, libelle: 'Oxygène'}], administrations: [], constantes: [], transmissions: []};
    const donnee = saisie('/api/soins/lignes/6/administrations', {prevueLe: null, statut: 'ADMINISTRE'}), autre = saisie('/api/soins/lignes/99/administrations', {prevueLe: null, statut: 'ADMINISTRE'});
    const vue = completer('/api/soins/sejours/3?jour=2026-12-22', fiche, [donnee, autre], '5') as any;
    expect(vue.administrations.map((a: any) => [a.libelle, a.gardee])).toEqual([['Oxygène', true]]);
    expect((completer('/api/soins/sejours/3?jour=2026-12-21', {...fiche, jour: '2026-12-21'}, [donnee], '5') as any).administrations.length).toBe(0);
  });
  it('retrouve les consignes d’un patient dans la liste déjà reçue, sinon dit qu’il ne sait pas', async () => {
    const toutes = async () => [[{id: 1, patientId: 8}, {id: 2, patientId: 9}]] as any;
    expect((await repondreLocalement('/api/soins/consignes/patients/8', [], toutes) as any[]).map(c => c.id)).toEqual([1]);
    expect(await repondreLocalement('/api/soins/consignes/patients/8', [], sansCopie)).toBeUndefined();
  });
  it('garde la liste du médecin consultable, et vide seulement s’il a déjà travaillé ici', async () => {
    const vues = async () => [{contenu: [{id: 3, patient: {nom: 'KEITA', prenom: 'Ali'}}, {id: 4, patient: {nom: 'DIARRA', prenom: 'Awa'}}], total: 2}];
    expect((await repondreLocalement('/api/medecin/Consultation/page?q=diarra&page=0&taille=25', [], vues) as any).contenu.map((c: any) => c.id)).toEqual([4]);
    expect(await repondreLocalement('/api/medecin/Consultation/page?q=&page=0&taille=25', [], sansCopie)).toBeUndefined();
  });
});
