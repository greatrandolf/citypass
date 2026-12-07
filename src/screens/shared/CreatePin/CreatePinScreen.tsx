import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader, HeaderSeal } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { PinPad } from '@/components/PinPad';
import { Typography } from '@/constants/theme';
import { clearActivationDraft, useActivationDraft } from '@/hooks/use-activation-draft';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { PIN_ERROR_MESSAGES, PinAuthError } from '@/services';
import { PIN_LENGTH, validatePin } from '@/utils/pin';

import { styles } from './styles';

export const CREATE_PIN_TITLE = 'Create a 6-digit PIN';
export const CONFIRM_PIN_TITLE = 'Confirm your PIN';
export const PIN_MISMATCH = "PINs don't match. Try again.";
export const NO_DRAFT_TEXT = 'Scan your activation QR code first.';

type Step = 'create' | 'confirm';
type Failure = { message: string; rescan?: boolean };

/**
 * `/activate/pin`: create, then confirm, a 6-digit PIN, then enroll this phone (`activate`). On
 * success the auth guard routes by role (Scanner for inspectors/officers, else the home screen).
 */
export function CreatePinScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const draft = useActivationDraft();
  const { activate, pinSupported } = useAuth();
  const [step, setStep] = useState<Step>('create');
  const [pin, setPin] = useState('');
  const [first, setFirst] = useState('');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const scanAgain = () => {
    clearActivationDraft();
    router.replace('/activate');
  };

  const next = async () => {
    if (inFlight.current || pin.length !== PIN_LENGTH || !draft) return;
    if (step === 'create') {
      const rule = validatePin(pin);
      setPin('');
      if (rule) {
        setFailure({ message: rule });
        return;
      }
      setFailure(null);
      setFirst(pin);
      setStep('confirm');
      return;
    }
    if (pin !== first) {
      setPin('');
      setFirst('');
      setStep('create');
      setFailure({ message: PIN_MISMATCH });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await activate(draft.token, pin);
      // Signed in: the (auth) guard now redirects; the draft is no longer needed.
      clearActivationDraft();
    } catch (error) {
      const e = error instanceof PinAuthError ? error : new PinAuthError('unknown');
      setPin('');
      if (e.reason === 'weak-pin') {
        setFirst('');
        setStep('create');
      }
      setFailure({ message: e.message, rescan: e.reason === 'activation-invalid' });
      setBusy(false);
      inFlight.current = false;
    }
  };

  let body: ReactNode;
  if (pinSupported === false) {
    body = <Banner variant="info" message={PIN_ERROR_MESSAGES.unsupported} testID="pin-unsupported" />;
  } else if (!draft) {
    body = (
      <View style={styles.section}>
        <Banner variant="info" message={NO_DRAFT_TEXT} testID="pin-no-draft" />
        <Button label="Scan activation QR" icon="qr-code-scanner" onPress={scanAgain} fullWidth />
      </View>
    );
  } else {
    const title = step === 'create' ? CREATE_PIN_TITLE : CONFIRM_PIN_TITLE;
    body = (
      <View style={styles.section}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[Typography.headlineMd, styles.center, { color: theme.onSurface }]}>
            {title}
          </Text>
          <Text style={[Typography.bodyMd, styles.center, { color: theme.onSurfaceVariant }]}>
            {step === 'create'
              ? `For ${draft.preview.name}. You'll use this PIN instead of your password on this phone.`
              : 'Enter the same 6 digits again.'}
          </Text>
        </View>
        {failure ? (
          <Banner variant="error" message={failure.message} testID="pin-error">
            {failure.rescan ? <Button label="Scan again" icon="qr-code-scanner" variant="secondary" onPress={scanAgain} style={styles.rescan} /> : null}
          </Banner>
        ) : null}
        <PinPad value={pin} onChange={setPin} disabled={busy || !!failure?.rescan} />
        <Button
          label={step === 'create' ? 'Continue' : 'Activate'}
          loadingLabel="Activating"
          icon={step === 'create' ? 'chevron-right' : 'lock'}
          loading={busy}
          disabled={pin.length !== PIN_LENGTH || !!failure?.rescan}
          onPress={() => void next()}
          fullWidth
          testID="pin-next"
        />
        {step === 'confirm' && !busy ? (
          <Button
            label="Start over"
            variant="text"
            onPress={() => {
              setPin('');
              setFirst('');
              setStep('create');
              setFailure(null);
            }}
          />
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <DocumentTitle title="Create PIN" />
      <AppHeader
        title="Activate account"
        subtitle="CityPass Verifier"
        leading={<IconButton icon="arrow-back" label="Back to scanning" variant="header" onPress={scanAgain} style={styles.back} />}
        trailing={<HeaderSeal size={32} />}
      />
      <ScrollView style={styles.flex} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Card style={styles.card}>{body}</Card>
      </ScrollView>
    </View>
  );
}
