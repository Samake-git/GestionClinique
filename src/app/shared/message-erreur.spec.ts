import { messageErreur } from './message-erreur';

describe('messageErreur', () => {
  it('donne la raison du serveur', () => expect(messageErreur({error: {detail: 'Cette heure est déjà prise.'}}, 'Réessayez.')).toBe('Cette heure est déjà prise.'));
  it('accepte l’ancien format', () => expect(messageErreur({error: {message: 'Solde insuffisant.'}}, 'Réessayez.')).toBe('Solde insuffisant.'));
  it('n’affiche jamais une page technique', () => expect(messageErreur({error: '<html>502</html>'}, 'Réessayez.')).toBe('Réessayez.'));
  it('dit clairement que le réseau manque', () => expect(messageErreur({status: 0}, 'Réessayez.')).toContain('Hors connexion'));
});
