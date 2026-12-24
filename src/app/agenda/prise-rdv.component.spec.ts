import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../service/auth.service';
import { PriseRdvComponent } from './prise-rdv.component';

/**
 * Le serveur réserve la recherche de l'accueil à ceux qui créent ou modifient un ticket. La sage-femme, qui donne des
 * rendez-vous sans tenir l'accueil, doit passer par l'annuaire des patients, sinon elle ne trouve personne.
 */
describe('PriseRdvComponent', () => {
  const sourcePour = (...droits: string[]) => {
    TestBed.configureTestingModule({imports: [PriseRdvComponent]});
    spyOn(TestBed.inject(AuthService), 'hasPermission').and.callFake((p: string) => droits.includes(p));
    return TestBed.createComponent(PriseRdvComponent).componentInstance.source;
  };

  it('cherche dans l’annuaire quand la personne ne tient pas l’accueil', () => {
    expect(sourcePour('ACCUEIL.READ', 'PATIENTS.READ', 'RENDEZ_VOUS.CREATE')).toBeNull();
  });

  it('cherche dans la liste de l’accueil pour la réception', () => {
    const source = sourcePour('ACCUEIL.READ', 'ACCUEIL.CREATE', 'RENDEZ_VOUS.CREATE');
    source!('Awa').subscribe();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.includes('/ticket/patients')).flush([]);
  });
});
