import { contenuDe, estPaiement, estProvisoire, nouveauNumero, numerosCites, REGLES, regleDe, SaisieEnAttente, traduire } from './regles-hors-ligne';

const saisie = (url: string, corps: unknown, contexte = {}): SaisieEnAttente =>
  ({cle: 'k', utilisateur: '1', url, corps, libelle: '', saisiLe: '2026-12-22T10:00:00Z', etat: 'EN_ATTENTE', tentatives: 0, contexte});

describe('règles hors connexion', () => {
  it('accepte le parcours du patient et refuse le reste', () => {
    for (const url of ['/api/receptionniste/ticket/rapide', '/api/triage/tickets/12', '/api/medecin/Consultation/ajouter', '/api/medecin/patients/rapide', '/api/medecin/prescriptions/complete',
      '/api/laboratoire/demandes/lot', '/api/caisse/patients/7/encaissements', '/api/soins/consignes', '/api/soins/consignes/-1790000000000001/faite', '/api/maternite/grossesses/3/partographe'])
      expect(regleDe('POST', url)).withContext(url).not.toBeNull();
    for (const url of ['/api/caisse/recus/3/annuler', '/api/caisse/sessions/1/cloturer', '/api/hospitalisation/admissions', '/api/auth/login', '/api/utilisateurs'])
      expect(regleDe('POST', url)).withContext(url).toBeNull();
    expect(regleDe('PUT', '/api/triage/tickets/12')).toBeNull();
    expect(regleDe('DELETE', '/api/soins/consignes')).toBeNull();
  });
  it('n’encaisse que des espèces sans connexion', () => {
    const regle = regleDe('POST', '/api/caisse/patients/7/encaissements')!;
    expect(regle.refus!({mode: 'ESPECES'})).toBeNull();
    expect(regle.refus!({mode: 'MOBILE_MONEY'})).toContain('espèces');
    expect(estPaiement(saisie('/api/caisse/patients/-1790000000000001/encaissements', {}))).toBeTrue();
  });
  it('donne des numéros provisoires uniques, reconnaissables et traduisibles', () => {
    const numeros = Array.from({length: 50}, () => nouveauNumero());
    expect(new Set(numeros).size).toBe(50);
    expect(numeros.every(n => estProvisoire(n) && Number.isSafeInteger(n))).toBeTrue();
    const [ticket, inconnu] = numeros;
    expect(numerosCites(`/api/triage/tickets/${ticket}`, {ticketId: inconnu, prix: -500, tel: '76123456'}).sort()).toEqual([ticket, inconnu].sort());
    const table = new Map([[ticket, 128]]);
    expect(traduire(`/api/triage/tickets/${ticket}`, table)).toBe('/api/triage/tickets/128');
    expect(traduire({ticketId: ticket, autre: inconnu}, table)).toEqual({ticketId: 128, autre: inconnu});
    expect(estProvisoire(128)).toBeFalse();
  });
  it('garde un contenu lisible pour chaque saisie', () => {
    expect(contenuDe(saisie('/api/caisse/patients/7/encaissements', {lignes: [{montant: 5000}, {montant: 2500}]}, {details: ['Accueil : Consultation']}))[0]).toMatch(/7.500 FCFA/);
    expect(contenuDe(saisie('/api/soins/consignes', {audio: 'xxx', dureeSecondes: 12, urgente: true}))).toEqual(['URGENT', 'Message vocal de 12 s']);
    for (const r of REGLES) expect(() => r.contenu?.({}, {})).not.toThrow();
  });
});
