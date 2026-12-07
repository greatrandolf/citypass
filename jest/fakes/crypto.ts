/** TEST-ONLY `expo-crypto` mock: `randomUUID()` returns a deterministic sequence of valid UUID v4s. */
let seq = 0;

/** The n-th UUID the mock returns (1-based). */
export const fakeUuid = (n: number) => `5e0f0000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

export const cryptoControl = {
  /** The UUID the next `randomUUID()` call will return. */
  peekNext: () => fakeUuid(seq + 1),
  reset() {
    seq = 0;
    cryptoModule.randomUUID.mockClear();
  },
};

export const cryptoModule = {
  __esModule: true,
  randomUUID: jest.fn(() => fakeUuid(++seq)),
};
