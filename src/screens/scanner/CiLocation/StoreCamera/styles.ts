import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

/** About 72 dp, like a system camera's shutter. */
export const SHUTTER_SIZE = 72;

export const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { ...StyleSheet.absoluteFill },
  message: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.lg },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  close: { borderRadius: Radius.full },
  topCenter: { flex: 1, minWidth: 0, alignItems: 'center' },
  topSpacer: { width: MinTouchTarget },
  pill: { paddingHorizontal: Spacing.smd, paddingVertical: Spacing.xs, borderRadius: Radius.full, overflow: 'hidden' },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', gap: Spacing.md },
  errorPill: {
    marginHorizontal: Spacing.md,
    paddingHorizontal: Spacing.smd,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    textAlign: 'center',
  },
  shutter: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    borderRadius: Radius.full,
    borderWidth: 4,
    padding: Spacing.xs,
  },
  shutterInner: { flex: 1, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  shutterDisabled: { opacity: 0.45 },
  shutterPressed: { transform: [{ scale: 0.92 }] },
  reviewBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  reviewAction: { flex: 1, maxWidth: 200 },
});
