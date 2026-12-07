import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

/** Height of the floating track: thick enough to read over a moving camera image. */
const TRACK_HEIGHT = Spacing.smd;

export const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  track: { flex: 1, height: TRACK_HEIGHT, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.full },
  /** The percentage on its own opaque pill, like the viewfinder's other pills, so it is legible over video. */
  percent: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radius.full,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
});
