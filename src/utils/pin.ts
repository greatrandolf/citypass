/** PIN rules. Same rules and messages as the backend's `functions/src/lib/pin.ts`. Pure. */
export const PIN_LENGTH = 6;

export const PIN_MESSAGES = {
  format: 'Enter exactly 6 digits',
  repeated: "Don't use the same digit six times",
  sequence: "Don't use digits in a row like 123456 or 654321",
} as const;

/** The rule a PIN breaks, or null when it is acceptable. */
export function validatePin(pin: string): string | null {
  if (!/^[0-9]{6}$/.test(pin)) return PIN_MESSAGES.format;
  if (/^(\d)\1{5}$/.test(pin)) return PIN_MESSAGES.repeated;
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((v, i) => v - d[i]);
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1)) return PIN_MESSAGES.sequence;
  return null;
}
