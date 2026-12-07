import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Motion, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CardField } from '@/services/scans';
import { CARD_DETAIL_COUNT, progressOf } from '@/utils/card-read-progress';
import { CARD_FIELDS } from '@/utils/scan-status';

import { styles } from './styles';

/** Bar fill tween (ms): short, eased out, never a spring (overshooting 100% would misstate progress). */
export const PROGRESS_FILL_MS = Motion.progressFill;
const FILL_EASING = Easing.out(Easing.cubic);

export const CARD_READ_PROGRESS_LABEL = 'Card details read';

export type CardReadProgressProps = {
  /** The details read so far (merged across the run's photos), in any order. */
  readFields: readonly CardField[];
  /** The check is running: keep showing what was sent, even if the props change. */
  frozen?: boolean;
};

/**
 * card-read-progress Amendment A: the only progress indicator while the card is read. A green pill
 * bar with the percentage of the five printed details read, floating over the camera preview (the
 * Viewfinder places it at the bottom of the card guide). Not touchable, so it never blocks the
 * camera, and not a live region (the capture panel's title is), so TalkBack does not announce every
 * step.
 */
export function CardReadProgress({ readFields, frozen = false }: CardReadProgressProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  // While frozen, keep the fields given when it froze (state derived from props). The snapshot is
  // also taken on the render that freezes, as the last read and the check start render together.
  const key = readFields.join(',');
  const [shown, setShown] = useState({ key, fields: readFields, frozen });
  if (shown.frozen !== frozen || (!frozen && shown.key !== key)) setShown({ key, fields: readFields, frozen });
  const fields = frozen ? shown.fields : readFields;

  const read = CARD_FIELDS.filter((c) => fields.includes(c.field)).length;
  const { percent } = progressOf(read);

  const fill = useSharedValue(percent);
  useEffect(() => {
    const current = fill.get();
    if (current === percent) return;
    // Up: a short tween. Down (reset or another card) or reduced motion: jump, never animate backwards.
    fill.set(
      percent > current && !reduceMotion
        ? withTiming(percent, { duration: PROGRESS_FILL_MS, easing: FILL_EASING })
        : percent,
    );
  }, [percent, reduceMotion, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.get()}%` }));

  return (
    <View pointerEvents="none" style={styles.root} testID="card-read-float">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={CARD_READ_PROGRESS_LABEL}
        accessibilityValue={{ min: 0, max: 100, now: percent, text: `${read} of ${CARD_DETAIL_COUNT} details read` }}
        style={[styles.track, { backgroundColor: theme.scrim }]}
        testID="card-read-progress">
        <Animated.View
          style={[styles.fill, { backgroundColor: theme.success }, fillStyle]}
          testID="card-read-progress-fill"
        />
      </View>
      <Text
        // The bar's value already says this; the visible label is not a second focus stop.
        accessible={false}
        importantForAccessibility="no"
        style={[Typography.labelLg, styles.percent, { backgroundColor: theme.inverseSurface, color: theme.inverseOnSurface }]}
        testID="card-read-percent">
        {`${percent}%`}
      </Text>
    </View>
  );
}
