import { TestBed } from '@angular/core/testing';
import { memoriserJetonWeb } from '../service/session-web';
import { BrouillonsService } from './brouillons.service';

const TEXTE = 'Fièvre depuis trois jours,\nmaux de tête et vomissements.';
const attendre = (ms: number) => new Promise(ok => setTimeout(ok, ms));
const connecter = (compte: string, session: string) => memoriserJetonWeb(`e30.${btoa(JSON.stringify({sub: compte}))}.${session.padEnd(12, '-')}`);

describe('textes gardés pendant la frappe', () => {
  let service: BrouillonsService, page: HTMLElement;
  const formulaire = (malade = 'Awa Traoré') => {
    page.innerHTML = `<section><h2>Consultation</h2><p>Malade : <strong data-malade>${malade}</strong></p><label>Note médicale <textarea name="note"></textarea></label></section>`;
    return page.querySelector('textarea')!;
  };
  const taper = async (z: HTMLTextAreaElement, texte: string) => { z.value = texte; z.dispatchEvent(new Event('input', {bubbles: true})); await attendre(2_200); };
  const proposition = () => page.querySelector<HTMLElement>('.texte-perdu');
  const bouton = (nom: string) => Array.from(page.querySelectorAll('button')).find(b => b.textContent === nom)!;

  beforeEach(() => {
    connecter('medecin@essai.local', 'matin');
    page = document.body.appendChild(document.createElement('main'));
    service = TestBed.inject(BrouillonsService);
    service.reperer();
  });
  afterEach(() => { service.oublier(); page.remove(); memoriserJetonWeb(null); });

  it('propose le texte après une interruption, sans le remettre tout seul', async () => {
    await taper(formulaire(), TEXTE);
    expect(service.perdus().length).toBe(0);
    connecter('medecin@essai.local', 'soir');
    service.reperer();
    expect(service.perdus().map(b => [b.titre, b.champ, b.texte])).toEqual([['Consultation · Awa Traoré', 'Note médicale', TEXTE]]);
    const z = formulaire();
    await attendre(600);
    expect(z.value).toBe('');
    expect(proposition()?.textContent).toContain('Fièvre depuis trois jours, maux de tête');
    bouton('Reprendre ce texte').click();
    expect(z.value).toBe(TEXTE);
    expect(service.perdus().length).toBe(0);
    expect(proposition()).toBeNull();
  });

  it('ne le propose pas dans la fiche d’un autre malade, ni à un collègue', async () => {
    await taper(formulaire(), TEXTE);
    connecter('medecin@essai.local', 'soir');
    service.reperer();
    formulaire('Moussa Diarra');
    await attendre(600);
    expect(proposition()).toBeNull();
    connecter('collegue@essai.local', 'soir');
    service.reperer();
    expect(service.perdus().length).toBe(0);
    formulaire();
    await attendre(600);
    expect(proposition()).toBeNull();
    connecter('medecin@essai.local', 'soir');
    service.reperer();
  });

  it('l’efface dès qu’il est enregistré, même corrigé juste avant l’envoi', async () => {
    const z = formulaire();
    await taper(z, TEXTE);
    z.value = 'Fièvre depuis quatre jours, maux de tête.';
    z.dispatchEvent(new Event('input', {bubbles: true}));
    service.envoye({patientId: 1, note: `${z.value}  `});
    await attendre(2_200);
    connecter('medecin@essai.local', 'soir');
    service.reperer();
    expect(service.perdus().length).toBe(0);
  });

  it('ne laisse rien après une déconnexion voulue', async () => {
    await taper(formulaire(), TEXTE);
    service.oublier();
    connecter('medecin@essai.local', 'soir');
    service.reperer();
    expect(service.perdus().length).toBe(0);
  });
});
