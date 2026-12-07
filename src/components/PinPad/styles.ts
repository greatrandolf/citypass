import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.lg, alignItems: 'center' },
  dots: { flexDirection: 'row', gap: Spacing.md, paddingVertical: Spacing.sm },
  dot: { width: 16, height: 16, borderRadius: Radius.full, borderWidth: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 3 * 72 + 2 * Spacing.md, gap: Spacing.md, justifyContent: 'center' },
  key: { width: 72, height: Math.max(56, MinTouchTarget), alignItems: 'center', justifyContent: 'center', borderRadius: Radius.lg },
  digitKey: { borderWidth: 1 },
});
