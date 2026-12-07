import { hasErrors, LOGIN_MESSAGES, validateLogin } from '@/utils/validation';

describe('validateLogin', () => {
  it('requires a valid email and a password', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: LOGIN_MESSAGES.emailRequired,
      password: LOGIN_MESSAGES.passwordRequired,
    });
    expect(validateLogin({ email: 'a@b', password: 'x' })).toEqual({ email: LOGIN_MESSAGES.emailFormat });
    expect(validateLogin({ email: ' a@b.test ', password: 'x' })).toEqual({});
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ email: 'x' })).toBe(true);
  });
});
