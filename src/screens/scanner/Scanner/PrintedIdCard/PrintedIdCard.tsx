import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@packages/ui/Button';
import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { TextField } from '@packages/ui/TextField';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  isVendorIdFormat,
  normalizeVendorIdInput,
  VENDOR_ID_FORMAT_MESSAGE,
  VENDOR_ID_PLACEHOLDER,
} from '@/utils/vendor-id';

import { styles } from './styles';

export const PRINTED_ID_TITLE = 'Enter the Vendor ID printed on the card';

export type PrintedIdCardProps = {
  /** The check is running. */
  checking: boolean;
  /** Called with a well-formed, normalized ID. */
  onSubmit: (printedId: string) => void;
  /** Discards the scanned QR and resumes the camera. */
  onCancel: () => void;
};

/**
 * Step 2 of a QR check: the inspector types the Vendor ID printed on the card, and the server
 * compares it with the scanned QR. Never prefilled from the QR.
 */
export function PrintedIdCard({ checking, onSubmit, onCancel }: PrintedIdCardProps) {
  const theme = useTheme();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  const submit = () => {
    if (checking) return;
    const id = normalizeVendorIdInput(value);
    if (!isVendorIdFormat(id)) {
      setError(VENDOR_ID_FORMAT_MESSAGE);
      return;
    }
    setError(undefined);
    setValue(id);
    onSubmit(id);
  };

  return (
    <Card compact style={[styles.card, { borderColor: theme.primary }]} testID="printed-id-step">
      <View style={styles.heading}>
        <Icon name="qr-code-scanner" size={24} color={theme.primary} />
        <View style={styles.headingText}>
          <Text accessibilityRole="header" style={[Typography.titleMdDisplay, { color: theme.onSurface }]}>
            {PRINTED_ID_TITLE}
          </Text>
          <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]}>
            QR code scanned. Type the ID exactly as printed so it can be matched to the QR code.
          </Text>
        </View>
      </View>
      <TextField
        label="Printed Vendor ID"
        mono
        value={value}
        onChangeText={(v) => {
          setValue(v.toUpperCase());
          if (error) setError(undefined);
        }}
        placeholder={VENDOR_ID_PLACEHOLDER}
        error={error}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        editable={!checking}
        maxLength={32}
        testID="printed-id"
      />
      <View style={styles.actions}>
        <Button
          label="Check"
          loadingLabel="Checking"
          loading={checking}
          onPress={submit}
          style={styles.action}
          testID="printed-id-check"
        />
        <Button
          label="Cancel / Scan again"
          icon="qr-code-scanner"
          variant="outline"
          disabled={checking}
          onPress={onCancel}
          style={styles.action}
          testID="printed-id-cancel"
        />
      </View>
    </Card>
  );
}
