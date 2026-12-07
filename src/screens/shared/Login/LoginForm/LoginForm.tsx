import { useRef, useState, type ComponentRef } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { TextField } from '@packages/ui/TextField';

import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { AUTH_ERROR_MESSAGES, AuthError } from '@/services';
import { hasErrors, validateLogin, type FieldErrors, type LoginValues } from '@/utils/validation';

import { styles } from './styles';

export function LoginForm() {
  const theme = useTheme();
  const { signIn, notice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors<keyof LoginValues>>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Guards against a second submit before React re-renders the disabled button.
  const inFlight = useRef(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (inFlight.current) return;
    const found = validateLogin({ email, password });
    setErrors(found);
    if (hasErrors(found)) return;
    inFlight.current = true;
    setSubmitting(true);
    setAuthError(null);
    try {
      await signIn(email, password);
      // Success: the route guard swaps to the portal and unmounts this form.
    } catch (error) {
      // Fixed app messages per error code; raw Firebase messages are never shown.
      const message = error instanceof AuthError ? AUTH_ERROR_MESSAGES[error.code] : AUTH_ERROR_MESSAGES.unknown;
      setAuthError(message);
      setPassword('');
      setSubmitting(false);
      inFlight.current = false;
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[Typography.headlineMd, { color: theme.onSurface }]}>
          Sign in
        </Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
          Use your Cebu City inspector account.
        </Text>
      </View>
      {authError || notice ? (
        <Banner variant="error" message={authError ?? notice ?? ''} testID="login-error" />
      ) : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
        }}
        error={errors.email}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        keyboardType="email-address"
        inputMode="email"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!submitting}
        testID="login-email"
      />
      <TextField
        label="Password"
        inputRef={passwordRef}
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
        }}
        error={errors.password}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!submitting}
        testID="login-password"
        trailingAction={{
          icon: showPassword ? 'visibility-off' : 'visibility',
          label: showPassword ? 'Hide password' : 'Show password',
          onPress: () => setShowPassword((s) => !s),
        }}
      />
      <Button
        label="Sign in"
        loadingLabel="Signing in"
        icon="lock"
        loading={submitting}
        onPress={() => void submit()}
        fullWidth
        style={styles.submit}
        testID="login-submit"
      />
    </View>
  );
}
