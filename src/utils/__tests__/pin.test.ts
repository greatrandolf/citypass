import { PIN_MESSAGES, validatePin } from '@/utils/pin';

describe('validatePin (UA25, mirrors the backend)', () => {
  it('accepts 480215', () => {
    expect(validatePin('480215')).toBeNull();
  });

  it.each(['12345', '1234567', '12a456', ''])('rejects %j as not 6 digits', (pin) => {
    expect(validatePin(pin)).toBe(PIN_MESSAGES.format);
  });

  it('rejects one repeated digit', () => {
    expect(validatePin('000000')).toBe(PIN_MESSAGES.repeated);
  });

  it.each(['123456', '654321', '012345'])('rejects the run %s', (pin) => {
    expect(validatePin(pin)).toBe(PIN_MESSAGES.sequence);
  });
});
