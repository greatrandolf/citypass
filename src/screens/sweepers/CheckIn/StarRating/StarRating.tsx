import { Pressable, Text, View } from 'react-native';

import { Icon } from '@packages/ui/Icon';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Rating } from '@/services';

import { styles } from './styles';

export type StarRatingProps = {
  value: Rating | null;
  onChange: (value: Rating) => void;
  disabled?: boolean;
};

const STARS: readonly Rating[] = [1, 2, 3, 4, 5];

/** "Work rating": five 44 × 44 star buttons ("1 star" … "5 stars"); the chosen one is selected. */
export function StarRating({ value, onChange, disabled = false }: StarRatingProps) {
  const theme = useTheme();
  return (
    <View style={styles.root}>
      <Text style={[Typography.titleMd, { color: theme.onSurface }]}>Work rating</Text>
      <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel="Work rating" testID="star-rating">
        {STARS.map((n) => {
          const filled = value !== null && n <= value;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={n === 1 ? '1 star' : `${n} stars`}
              aria-selected={value === n}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => onChange(n)}
              style={({ pressed }) => [styles.star, pressed && { backgroundColor: theme.surfaceContainerHigh }]}
              testID={`star-${n}`}>
              <Icon name={filled ? 'star' : 'star-outline'} size={32} color={filled ? theme.secondary : theme.onSurfaceVariant} />
            </Pressable>
          );
        })}
      </View>
      <Text style={[Typography.bodyMd, { color: theme.onSurfaceVariant }]} accessibilityLiveRegion="polite">
        {value === null ? 'Rate the sweeping from 1 (poor) to 5 (excellent).' : `${value} of 5 stars`}
      </Text>
    </View>
  );
}
