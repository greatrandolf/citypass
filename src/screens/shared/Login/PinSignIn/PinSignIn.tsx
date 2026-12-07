import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';

import { PinPad } from '@/components/PinPad';
import { Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { PIN_ERROR_MESSAGES, PinAuthError, type EnrolledAccount } from '@/services';
import { PIN_LENGTH } from '@/utils/pin';

import { styles } from './styles';

export const USE_EMAIL_TEXT = 'Use email and password instead';
export const REMOVE_ACCOUNT_TEXT = 'Remove this account from this phone';

export type PinSignInProps = {
  account: EnrolledAccount;
  onUseEmail: () => void;
};

/** Login on an enrolled phone: "Welcome back", the PIN pad, and Sign in. */
export function PinSignIn({ account, onUseEmail }: PinSignInProps) {
  const theme = useTheme();
  const { pinSignIn, forgetDevice } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [locked, setLocked] = useState(false);
  const inFlight = useRef(false);

  const submit = async () => {
    if (inFlight.current || pin.length !== PIN_LENGTH) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await pinSignIn(pin);
      // Success: the route guard leaves the login screen.
    } catch (e) {
      const err = e instanceof PinAuthError ? e : new PinAuthError('unknown');
      // device-not-enrolled: useAuth drops the credential and the login screen falls back to the email form.
      setError(err.reason === 'device-not-enrolled' ? null : err.message);
      setLocked(err.reason === 'device-locked');
      setPin('');
      setSubmitting(false);
      inFlight.current = false;
    }
  };

  return (
    <View style={styles.root} testID="pin-sign-in">
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[Typography.headlineMd, { color: theme.onSurface }]}>
          {`Welcome back, ${account.name}`}
        </Text>
        <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>{`Enter your PIN to sign in as ${account.email}.`}</Text>
      </View>
      {error ? <Banner variant="error" message={error} testID="pin-sign-in-error" /> : null}
      <PinPad value={pin} onChange={setPin} disabled={submitting || locked} />
      <Button
        label="Sign in"
        loadingLabel="Signing in"
        icon="lock"
        loading={submitting}
        disabled={pin.length !== PIN_LENGTH || locked}
        onPress={() => void submit()}
        fullWidth
        testID="pin-submit"
      />
      <View style={styles.links}>
        <Button label={USE_EMAIL_TEXT} variant="text" onPress={onUseEmail} testID="use-email" />
        {confirmRemove ? (
          <Banner
            variant="info"
            title={`Remove ${account.name} from this phone?`}
            message="You will need a new activation QR from your administrator to use a PIN again.">
            <View style={styles.confirmActions}>
              <Button label="Cancel" variant="text" onPress={() => setConfirmRemove(false)} />
              <Button
                label="Remove"
                variant="danger"
                onPress={() => {
                  void forgetDevice().catch(() => setError(PIN_ERROR_MESSAGES.unknown));
                }}
                testID="confirm-remove"
              />
            </View>
          </Banner>
        ) : (
          <Button label={REMOVE_ACCOUNT_TEXT} variant="text" onPress={() => setConfirmRemove(true)} testID="remove-account" />
        )}
      </View>
    </View>
  );
}
