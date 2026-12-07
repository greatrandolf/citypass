import {
  ACCOUNT_ROLES,
  AUTH_ERROR_MESSAGES,
  canScan,
  canSweep,
  displayRoles,
  emailLocalPart,
  hasAnyModule,
  landingPath,
  ROLE_LABELS,
  rolesFromClaims,
  SWEEPER_ROLES,
  toStaffUser,
} from '@/services/auth';

describe('Super Admin (UA55, Amendment A)', () => {
  it('rolesFromClaims reads superAdmin; an expanded Super Admin can scan, a bare superAdmin cannot', () => {
    expect(rolesFromClaims({ superAdmin: true })).toEqual(['superAdmin']);
    const all = Object.fromEntries(ACCOUNT_ROLES.map((r) => [r, true]));
    expect(rolesFromClaims(all)).toEqual([...ACCOUNT_ROLES]);
    expect(canScan(rolesFromClaims(all))).toBe(true);
    expect(canScan(['superAdmin'])).toBe(false);
    expect(ROLE_LABELS.superAdmin).toBe('Super Admin');
  });

  it('displayRoles collapses a Super Admin to one label', () => {
    expect(displayRoles([...ACCOUNT_ROLES])).toEqual(['superAdmin']);
    expect(displayRoles(['admin', 'inspector'])).toEqual(['inspector', 'admin']);
  });
});

describe('scanner roles and staff user', () => {
  it('reads only true staff role claims (user-accounts-role-access adds streetSweeper, ccto and admin)', () => {
    expect(rolesFromClaims({ inspector: true })).toEqual(['inspector']);
    expect(rolesFromClaims({ officer: true, inspector: true })).toEqual(['inspector', 'officer']);
    expect(rolesFromClaims({ officer: 'true', admin: true })).toEqual(['admin']);
    expect(rolesFromClaims({ ccto: true, streetSweeper: true, team: true })).toEqual(['streetSweeper', 'ccto']);
    expect(rolesFromClaims(null)).toEqual([]);
  });

  it('builds the staff user name from the display name, else the email', () => {
    expect(toStaffUser({ uid: 'u', email: 'a.b@example.test', displayName: null }, ['inspector'])).toEqual({
      id: 'u',
      name: 'a.b',
      email: 'a.b@example.test',
      roles: ['inspector'],
    });
    expect(toStaffUser({ uid: 'u', email: null, displayName: '  ' }, ['officer']).name).toBe('Staff');
    expect(emailLocalPart('@x')).toBe('@x');
  });

  it('labels and the scanner not-authorized text', () => {
    expect(ROLE_LABELS).toEqual({
      inspector: 'Inspector',
      officer: 'Officer',
      streetSweeper: 'Street Sweepers',
      ccto: 'CCTO Personnel',
      admin: 'Admin',
      superAdmin: 'Super Admin',
    });
    expect(AUTH_ERROR_MESSAGES['not-authorized']).toBe('This account is not authorized for the CityPass scanner.');
  });
});

describe('modules and landing (sweeper-mobile-check-in AC-7)', () => {
  it('canSweep is the streetSweeper role only', () => {
    expect(SWEEPER_ROLES).toEqual(['streetSweeper']);
    expect(canSweep(['streetSweeper'])).toBe(true);
    expect(canSweep(['inspector'])).toBe(false);
    expect(canSweep(['superAdmin'])).toBe(false);
    expect(canSweep(null)).toBe(false);
  });

  it('hasAnyModule is false for CCTO, admin-only and bare superAdmin', () => {
    expect(hasAnyModule(['ccto'])).toBe(false);
    expect(hasAnyModule(['admin'])).toBe(false);
    expect(hasAnyModule(['superAdmin'])).toBe(false);
    expect(hasAnyModule(['officer'])).toBe(true);
    expect(hasAnyModule(['streetSweeper'])).toBe(true);
  });

  it('landingPath: Scanner first, then the route list, then the home', () => {
    expect(landingPath(['inspector'])).toBe('/');
    expect(landingPath(['officer'])).toBe('/');
    expect(landingPath(['inspector', 'streetSweeper'])).toBe('/');
    expect(landingPath([...ACCOUNT_ROLES])).toBe('/');
    expect(landingPath(['streetSweeper'])).toBe('/sweepers');
    expect(landingPath(['streetSweeper', 'admin'])).toBe('/sweepers');
    expect(landingPath(['ccto'])).toBe('/home');
    expect(landingPath(['admin'])).toBe('/home');
    expect(landingPath(['superAdmin'])).toBe('/home');
    expect(landingPath(undefined)).toBe('/home');
  });
});
