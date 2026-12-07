export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export type LoginValues = { email: string; password: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LOGIN_MESSAGES = {
  emailRequired: 'Enter your email',
  emailFormat: 'Enter a valid email address',
  passwordRequired: 'Enter your password',
} as const;

export function validateLogin({ email, password }: LoginValues): FieldErrors<keyof LoginValues> {
  const errors: FieldErrors<keyof LoginValues> = {};
  const value = email.trim();
  if (!value) errors.email = LOGIN_MESSAGES.emailRequired;
  else if (!EMAIL.test(value)) errors.email = LOGIN_MESSAGES.emailFormat;
  if (!password) errors.password = LOGIN_MESSAGES.passwordRequired;
  return errors;
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
