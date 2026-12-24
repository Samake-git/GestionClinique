import { HorlogeService } from './horloge.service';

describe('horloge du poste', () => {
  const serveur = (ecartMinutes: number) => new Date(Date.now() + ecartMinutes * 60_000).toUTCString();
  const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let horloge: HorlogeService;
  const ecart = () => Math.round((horloge.maintenant().getTime() - Date.now()) / 60_000);
  beforeEach(() => { localStorage.removeItem('keneyaso.horloge'); horloge = new HorlogeService(); horloge.regler(fuseau); });
  afterEach(() => localStorage.removeItem('keneyaso.horloge'));

  it('corrige l’heure des saisies et prévient quand elle est fausse', () => {
    horloge.mesurer(serveur(125), Date.now());
    expect(ecart()).toBe(125);
    expect(horloge.fausse()).not.toBeNull();
    // Gardé pour une coupure qui commence avant la première réponse du serveur.
    expect(Math.round((new HorlogeService().maintenant().getTime() - Date.now()) / 60_000)).toBe(125);
    horloge.mesurer(serveur(0), Date.now());
    expect(ecart()).toBe(0);
    expect(horloge.fausse()).toBeNull();
  });

  it('ne dit rien pour une petite différence ou une réponse lue très tard', () => {
    horloge.mesurer(serveur(2), Date.now());
    horloge.mesurer(serveur(-20), Date.now() - 20 * 60_000);
    horloge.mesurer(null, Date.now());
    expect(ecart()).toBe(0);
    expect(horloge.fausse()).toBeNull();
  });

  it('voit un fuseau qui n’est pas celui de la clinique', () => {
    horloge.regler(fuseau === 'Asia/Tokyo' ? 'Africa/Bamako' : 'Asia/Tokyo');
    expect(horloge.fausse()).not.toBeNull();
    expect(ecart()).toBe(0);
  });
});
