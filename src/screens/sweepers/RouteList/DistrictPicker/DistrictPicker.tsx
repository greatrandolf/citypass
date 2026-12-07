import { Pressable, Text, View } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { District } from '@/services';

import { styles } from './styles';

export type DistrictPickerProps = {
  districts: readonly District[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/** "District": one chip per district (a radio group); the choice is remembered for the session. */
export function DistrictPicker({ districts, selectedId, onSelect }: DistrictPickerProps) {
  const theme = useTheme();
  return (
    <View style={styles.root}>
      <Text style={[Typography.labelMd, { color: theme.onSurfaceVariant }]}>District</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="District" testID="district-picker">
        {districts.map((d) => {
          const selected = d.id === selectedId;
          return (
            <Pressable
              key={d.id}
              accessibilityRole="radio"
              accessibilityLabel={d.name}
              aria-checked={selected}
              onPress={() => onSelect(d.id)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: selected ? theme.primary : pressed ? theme.surfaceContainerHigh : theme.surfaceContainerLowest,
                  borderColor: selected ? theme.primary : theme.outlineVariant,
                },
              ]}
              testID={`district-${d.id}`}>
              <Text style={[Typography.labelLg, { color: selected ? theme.onPrimary : theme.onSurface }]}>{d.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
