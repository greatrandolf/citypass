import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
  },
  numeric: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    paddingVertical: 0,
    justifyContent: 'center',
  },
  dot: { width: 6, height: 6, borderRadius: Radius.full },
  label: { fontVariant: ['tabular-nums'] },
});
