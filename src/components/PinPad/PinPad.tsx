import { Pressable, Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PIN_LENGTH } from '@/utils/pin';

import { styles } from './styles';

export type PinPadProps = {
  /** Digits entered so far (0–6). */
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  testID?: string;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/**
 * Six dots and an on-screen number pad (create/confirm PIN, and PIN sign-in). The dots have a text
 * alternative ("3 of 6 digits entered"); the digits are never announced or shown.
 */
export function PinPad({ value, onChange, disabled, testID = 'pin-pad' }: PinPadProps) {
  const theme = useTheme();
  const press = (digit: string) => {
    if (!disabled && value.length < PIN_LENGTH) onChange(value + digit);
  };
  const remove = () => {
    if (!disabled && value.length > 0) onChange(value.slice(0, -1));
  };

  return (
    <View style={styles.root} testID={testID}>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${value.length} of ${PIN_LENGTH} digits entered`}
        accessibilityLiveRegion="polite"
        testID={`${testID}-dots`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { borderColor: theme.primary, backgroundColor: i < value.length ? theme.primary : 'transparent' },
            ]}
          />
        ))}
      </View>
      <View style={styles.grid}>
        {KEYS.map((k) => (
          <Key key={k} label={k} onPress={() => press(k)} disabled={disabled} />
        ))}
        <View style={styles.key} />
        <Key label="0" onPress={() => press('0')} disabled={disabled} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete digit"
          disabled={disabled || value.length === 0}
          onPress={remove}
          style={({ pressed }) => [styles.key, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
          <Icon name="backspace" size={24} color={theme.onSurfaceVariant} />
        </Pressable>
      </View>
    </View>
  );
}

function Key({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        styles.digitKey,
        { borderColor: theme.outlineVariant, backgroundColor: pressed ? theme.surfaceContainerHigh : theme.surfaceContainerLowest },
      ]}>
      <Text style={[Typography.headlineMd, { color: theme.onSurface }]}>{label}</Text>
    </Pressable>
  );
}
