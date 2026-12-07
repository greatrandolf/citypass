import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  base: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  sm: {
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  fullWidth: { alignSelf: 'stretch' },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
});
