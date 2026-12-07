import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Banner } from '@packages/ui/Banner';
import { Button } from '@packages/ui/Button';
import { IconButton } from '@packages/ui/IconButton';
import { TextField } from '@packages/ui/TextField';

import { AppHeader, HeaderSeal } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { clearActivationDraft, setActivationDraft } from '@/hooks/use-activation-draft';
import { useTheme } from '@/hooks/use-theme';
import { activationService, PIN_ERROR_MESSAGES, PinAuthError } from '@/services';
import { parseActivationText } from '@/utils/activation-link';

import { ActivationScanner } from './ActivationScanner';
import { styles } from './styles';

export const NOT_ACTIVATION_QR = "This isn't a CityPass activation QR.";
export const NOT_ACTIVATION_LINK = "This isn't a CityPass activation link.";

/**
 * `/activate`: scan the activation QR from the admin (or paste the link), check it, then go to the
 * PIN step. The token is handed over in memory (`use-activation-draft`), never in the route.
 */
export function ActivateScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // One camera at a time: the preview stops while the PIN step is on top.
  const focused = useIsFocused();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  // Repeated scans arrive faster than React re-renders; this blocks them while a check runs.
  const inFlight = useRef(false);

  const handle = async (text: string, source: 'scan' | 'paste') => {
    if (inFlight.current) return;
    const token = parseActivationText(text);
    if (!token) {
      setError(source === 'scan' ? NOT_ACTIVATION_QR : NOT_ACTIVATION_LINK);
      return;
    }
    inFlight.current = true;
    setChecking(true);
    setError(null);
    try {
      const preview = await activationService.check(token);
      setActivationDraft({ token, preview });
      setLink('');
      router.push('/activate/pin');
    } catch (e) {
      setError(e instanceof PinAuthError ? e.message : PIN_ERROR_MESSAGES.unknown);
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: theme.surface }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DocumentTitle title="Activate account" />
      <AppHeader
        title="Activate account"
        subtitle="CityPass Verifier"
        leading={
          <IconButton
            icon="arrow-back"
            label="Back to sign in"
            variant="header"
            onPress={() => {
              clearActivationDraft();
              if (router.canGoBack()) router.back();
              else router.replace('/login');
            }}
            style={styles.back}
          />
        }
        trailing={<HeaderSeal size={32} />}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            Scan the activation QR code your administrator showed you. You will then create a 6-digit PIN for signing
            in on this phone.
          </Text>
          {error ? <Banner variant="error" message={error} testID="activate-error" /> : null}
          {focused ? <ActivationScanner busy={checking} onScan={(data) => void handle(data, 'scan')} /> : null}
          <View style={styles.paste}>
            <TextField
              label="Or paste the activation link"
              value={link}
              onChangeText={(v) => {
                setLink(v);
                if (error) setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              inputMode="url"
              returnKeyType="go"
              onSubmitEditing={() => void handle(link, 'paste')}
              editable={!checking}
              testID="activation-link-input"
            />
            <Button
              label="Continue"
              icon="chevron-right"
              variant="secondary"
              loading={checking}
              loadingLabel="Checking"
              disabled={!link.trim()}
              onPress={() => void handle(link, 'paste')}
              fullWidth
              testID="activation-link-submit"
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
