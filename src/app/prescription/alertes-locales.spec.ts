import { ContexteOrdonnance } from '../interfaces/prescription.model';
import { alertesLocales, allergique } from './alertes-locales';

const contexte = (plus: Partial<ContexteOrdonnance> = {}): ContexteOrdonnance => ({patientId: 1, patient: '', allergies: [], allergiesMedicamenteuses: ['Pénicilline'], ageAnnees: 30, poids: 60, ...plus});

describe('vérification des allergies sans connexion', () => {
  it('reconnaît la famille du médicament', () => {
    expect(allergique('Pénicilline', 'Amoxicilline 500 mg')).toBeTrue();
    expect(allergique('Bactrim', 'Cotrimoxazole 480 mg')).toBeTrue();
    expect(allergique('Pénicilline', 'Paracétamol 500 mg')).toBeFalse();
  });
  it('bloque sur une allergie connue et signale un doublon', () => {
    const a = alertesLocales(contexte(), null, ['Amoxicilline 500 mg', 'amoxicilline 1 g']);
    expect(a.filter(x => x.niveau === 'DANGER').length).toBe(2);
    expect(a.some(x => x.message.includes('deux fois'))).toBeTrue();
  });
  it('prévient quand les allergies ne sont pas connues sur ce poste', () => {
    expect(alertesLocales(undefined, null, ['Paracétamol'])[0].message).toContain('demandez-les-lui');
    expect(alertesLocales(contexte({allergiesMedicamenteuses: []}), null, ['Paracétamol']).length).toBe(0);
  });
  it('demande le poids d’un enfant', () => expect(alertesLocales(contexte({ageAnnees: 4, poids: null, allergiesMedicamenteuses: []}), null, ['Paracétamol']).length).toBe(1));
});
