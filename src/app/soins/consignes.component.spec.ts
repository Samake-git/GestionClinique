import { SaisieEnAttente } from '../hors-ligne/regles-hors-ligne';
import { Consigne } from '../service/consignes.service';
import { avecSaisiesGardees } from './consignes.component';

const consigne = {id: 4, patientId: 8, patient: 'Awa KEITA', etat: 'A_ECOUTER', mienne: false, messages: []} as unknown as Consigne;
const saisie = (fin: string, corps: unknown, plus: Partial<SaisieEnAttente> = {}): SaisieEnAttente =>
  ({cle: fin, utilisateur: '5', url: `/api/soins/consignes/4/${fin}`, corps, libelle: '', saisiLe: '2026-12-22T10:00:00Z', etat: 'EN_ATTENTE', tentatives: 0, ...plus});

describe('réponses aux consignes pendant une coupure', () => {
  it('montre la question vocale et peut la faire réécouter sur ce poste', () => {
    const [c] = avecSaisiesGardees([consigne], [saisie('reponse', {comprise: false, commentaire: null, audio: 'AAAA', type: 'audio/webm', dureeSecondes: 6})], null, '5');
    expect(c.etat).toBe('A_PRECISER');
    expect(c.messages[0]).toEqual(jasmine.objectContaining({duMedecin: false, mien: true, vocale: true, dureeSecondes: 6, gardee: true, son: {type: 'audio/webm', contenu: 'AAAA'}}));
    expect(consigne.messages.length).toBe(0);
  });
  it('fait réécouter l’équipe après une précision du médecin', () => {
    const question = {id: 1, duMedecin: false, lu: false} as Consigne['messages'][number];
    const [c] = avecSaisiesGardees([{...consigne, etat: 'A_PRECISER', messages: [question]}],
      [saisie('messages', {texte: 'Jambe gauche', audio: null}, {contexte: {reponse: {duMedecin: true}}})], null, '5');
    expect(c.etat).toBe('A_ECOUTER');
    expect(c.messages.map(m => [m.duMedecin, m.lu])).toEqual([[false, true], [true, false]]);
  });
  it('garde l’étape quand l’équipe donne seulement une nouvelle, et accepte une copie sans échange', () => {
    const ancienne = {...consigne, etat: 'COMPRISE', messages: undefined} as unknown as Consigne;
    const [c] = avecSaisiesGardees([ancienne], [saisie('messages', {texte: 'Il va mieux', audio: null})], null, '5');
    expect(c.etat).toBe('COMPRISE');
    expect(c.messages[0].texte).toBe('Il va mieux');
  });
  it('marque les réponses lues sans rien ajouter', () => {
    const lue = {id: 1, duMedecin: false, lu: false} as Consigne['messages'][number];
    const [c] = avecSaisiesGardees([{...consigne, etat: 'FAITE', messages: [lue]}], [saisie('lue', {})], null, '5');
    expect(c.messages).toEqual([jasmine.objectContaining({id: 1, lu: true})] as never);
  });
});
