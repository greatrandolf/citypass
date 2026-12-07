import { Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CardField, FieldCheck, FieldCheckStatus, PrintedCard, ScanVendor } from '@/services';
import { displayCardRead } from '@/utils/card-read-display';
import { formatDisplayDate } from '@/utils/dates';
import { CARD_FIELDS, fieldCheckContent, NOT_READ } from '@/utils/scan-status';
import { toneColors } from '@/utils/status-colors';

import { styles } from './styles';

export const CARD_COMPARE_TITLE = 'On the card';
export const CARD_MATCH_TITLE = 'Card details match the QR';

export type CardChecksProps = {
  /** The server's per-field comparison of the printed card with the QR owner. */
  checks: readonly FieldCheck[];
  /**
   * The raw values read from the card for this check, shown through `displayCardRead` (a hyphen
   * wrap is joined for display only; this object is not changed).
   */
  values?: PrintedCard;
  /**
   * The QR owner's record. A matched name, association or business type shows its value: the
   * server may match words the device read across a line boundary (a wrapped name read with the
   * association), so the device's own split of those lines can differ from what matched.
   */
  owner?: ScanVendor | null;
  /** `compare`: id-mismatch, value and status per field. `match`: a compact ✓ list. */
  variant: 'compare' | 'match';
};

/** Text fields whose line boundaries the server tolerates; see `owner`. */
type OwnerValueField = 'fullName' | 'associationName' | 'businessType';
const OWNER_VALUE_FIELDS: readonly CardField[] = ['fullName', 'associationName', 'businessType'] satisfies OwnerValueField[];

function isOwnerValueField(field: CardField): field is OwnerValueField {
  return OWNER_VALUE_FIELDS.includes(field);
}

/** The value shown for a field, and whether it is the owner's record value (not the text read). */
function valueOf(
  values: PrintedCard | undefined,
  field: CardField,
  status: FieldCheckStatus,
  owner: ScanVendor | null | undefined,
): { value: string | null; fromOwner: boolean } {
  const recorded = owner && status === 'match' && isOwnerValueField(field) ? owner[field] : null;
  if (recorded) return { value: recorded, fromOwner: true };
  const value = values?.[field];
  if (!value) return { value: null, fromOwner: false };
  return { value: field === 'expiryDate' ? (formatDisplayDate(value) ?? value) : value, fromOwner: false };
}

/** The printed card compared with the QR owner's record, field by field (symbol + words, not colour only). */
export function CardChecks({ checks, values, owner, variant }: CardChecksProps) {
  const theme = useTheme();
  const byField = new Map(checks.map((c) => [c.field, c.status]));
  const shown = values ? displayCardRead(values) : undefined;
  return (
    <Card compact style={styles.card} testID={`card-checks-${variant}`}>
      <Text accessibilityRole="header" style={[Typography.titleMd, { color: theme.onSurface }]}>
        {variant === 'compare' ? CARD_COMPARE_TITLE : CARD_MATCH_TITLE}
      </Text>
      <View style={[styles.rows, { borderTopColor: theme.outlineVariant }]}>
        {CARD_FIELDS.map(({ field, label }) => {
          const status = byField.get(field) ?? 'unread';
          const content = fieldCheckContent(status);
          const color = content.tone === 'neutral' ? theme.onSurfaceVariant : toneColors(content.tone, theme).accent;
          const { value, fromOwner } = valueOf(shown, field, status, owner);
          return (
            <View
              key={field}
              style={styles.row}
              accessible
              accessibilityLabel={`${label}: ${content.text}${variant === 'compare' && value ? `, ${fromOwner ? '' : 'read as '}${value}` : ''}`}
              testID={`card-check-${field}`}>
              <Text style={[Typography.titleMd, styles.symbol, { color }]}>{content.symbol}</Text>
              <View style={styles.text}>
                <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>{label}</Text>
                {variant === 'compare' ? (
                  <Text
                    style={[
                      field === 'vendorId' && value ? Typography.monoSm : Typography.bodyMd,
                      { color: value ? theme.onSurface : theme.onSurfaceVariant },
                    ]}>
                    {value ?? NOT_READ}
                  </Text>
                ) : null}
              </View>
              <Text style={[Typography.labelMd, styles.status, { color }]}>{content.text}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
