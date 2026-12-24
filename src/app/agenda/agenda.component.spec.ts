import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Medecin, metierMedecin, nomMedecin, Rdv, Semaine } from '../service/agenda.service';
import { AgendaComponent } from './agenda.component';
import { proposer } from './plages.component';

const medecin = (id: number, prenom: string, nom: string, plus: Partial<Medecin> = {}): Medecin =>
  ({id, prenom, nom, role: 'MEDECIN', specialite: 'Cardiologie', service: null, enCharge: 0, enAttente: 0, rendezVous: 0, moi: false, ...plus});

describe('AgendaComponent', () => {
  let fixture: ComponentFixture<AgendaComponent>;
  let http: HttpTestingController;
  const demain = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const rdv = (id: number, debut: string, statut: Rdv['statut']): Rdv => ({
    id, jour: demain, debut, fin: debut.replace(':30', ':59'), statut, motif: 'Contrôle', medecinId: 1, medecin: 'Dr Awa Diarra', patientId: 5, patient: `Patient ${id}`, numeroDossier: null,
    telephone: null, horsPlanning: false, motifAnnulation: null, ticketId: null, rappeleLe: null, rappelePar: null, demandeDuPatient: false,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({imports: [AgendaComponent]}).compileComponents();
    fixture = TestBed.createComponent(AgendaComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(r => r.url === '/api/personnel/medecins').flush([medecin(1, 'Awa', 'Diarra'), medecin(2, 'Oumar', 'Sangaré')]);
    http.expectOne(r => r.url === '/api/agenda').flush({du: '', au: '', plages: [], rendezVous: [], aConfirmer: 0} satisfies Semaine);
  });
  afterEach(() => fixture.destroy());

  function repondre(donnees: Partial<Semaine>): void {
    fixture.componentInstance.changerJour(demain);
    http.expectOne(r => r.url === '/api/agenda' && r.params.get('du') === demain).flush({du: demain, au: demain, plages: [], rendezVous: [], aConfirmer: 0, ...donnees});
    fixture.detectChanges();
  }

  it('montre les heures libres et masque celles qui sont prises', () => {
    repondre({plages: [{id: 9, medecinId: 1, medecin: 'Dr Awa Diarra', jour: demain, debut: '08:00', fin: '10:00', rendezVous: 1}], rendezVous: [rdv(1, '08:30', 'Confirmé')]});
    const [colonne] = fixture.componentInstance.colonnes();
    expect(colonne.nom).toBe('Dr Awa Diarra');
    expect(colonne.lignes.filter(l => !l.rdv).map(l => l.heure)).toEqual(['08:00', '09:00', '09:30']);
    expect(colonne.attendus).toBe(1);
  });

  it('rend libre l’heure d’un rendez-vous annulé', () => {
    repondre({plages: [{id: 9, medecinId: 1, medecin: 'Dr Awa Diarra', jour: demain, debut: '08:00', fin: '09:00', rendezVous: 0}], rendezVous: [rdv(1, '08:30', 'Annulé')]});
    const [colonne] = fixture.componentInstance.colonnes();
    expect(colonne.lignes.filter(l => !l.rdv).map(l => l.heure)).toEqual(['08:00', '08:30']);
    expect(colonne.attendus).toBe(0);
  });

  it('affiche la raison donnée par le serveur', () => {
    fixture.componentInstance.changerJour(demain);
    http.expectOne(r => r.url === '/api/agenda').flush({detail: 'Sept jours au plus.'}, {status: 400, statusText: 'Bad Request'});
    expect(fixture.componentInstance.erreur()).toBe('Sept jours au plus.');
  });

  it('ne propose jamais des heures déjà passées', () => {
    expect(proposer('2026-12-21', new Date(2026, 11, 21, 7, 10))).toEqual(['2026-12-21', '08:00', '12:00']);
    expect(proposer('2026-12-21', new Date(2026, 11, 21, 9, 30))).toEqual(['2026-12-21', '10:00', '12:00']);
    expect(proposer('2026-12-21', new Date(2026, 11, 21, 14, 5))).toEqual(['2026-12-21', '15:00', '18:00']);
    expect(proposer('2026-12-31', new Date(2026, 11, 31, 23, 0))).toEqual(['2027-01-01', '08:00', '12:00']);
    expect(proposer('2026-12-28', new Date(2026, 11, 21, 23, 0))).toEqual(['2026-12-28', '08:00', '12:00']);
  });

  it('nomme les médecins et les sages-femmes', () => {
    expect(nomMedecin(medecin(1, 'Awa', 'Diarra'))).toBe('Dr Awa Diarra');
    expect(nomMedecin(medecin(1, 'Fatou', 'Keïta', {role: 'SAGE_FEMME'}))).toBe('Fatou Keïta');
    expect(metierMedecin(medecin(1, 'Fatou', 'Keïta', {role: 'SAGE_FEMME', specialite: 'Sage_Femme'}))).toBe('Sage-femme');
    expect(metierMedecin(medecin(1, 'Awa', 'Diarra', {specialite: 'Medecin'}))).toBe('Médecin');
  });
});
