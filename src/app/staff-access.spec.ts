import { canAccess } from './staff-access';
import { AuthService } from './service/auth.service';

describe('Accès aux espaces de la plateforme', () => {
  const auth = jasmine.createSpyObj<AuthService>('AuthService', ['isPlatformAdmin', 'isUserAdmin', 'hasPermission']);

  beforeEach(() => {
    auth.isPlatformAdmin.and.returnValue(false);
    auth.isUserAdmin.and.returnValue(false);
    auth.hasPermission.and.returnValue(false);
  });

  it('réserve les abonnements au compte plateforme', () => {
    auth.isUserAdmin.and.returnValue(true);
    expect(canAccess(auth, 'PLATEFORME')).toBeFalse();
    auth.isPlatformAdmin.and.returnValue(true);
    expect(canAccess(auth, 'PLATEFORME')).toBeTrue();
  });

  it('ne donne pas les pages cliniques au compte plateforme', () => {
    auth.isPlatformAdmin.and.returnValue(true);
    auth.isUserAdmin.and.returnValue(true);
    expect(canAccess(auth, 'ADMIN')).toBeFalse();
    expect(canAccess(auth, ['LABORATOIRE.READ'])).toBeFalse();
  });
});
