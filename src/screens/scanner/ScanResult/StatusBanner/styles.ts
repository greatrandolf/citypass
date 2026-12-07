import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.smd,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  body: { flex: 1, minWidth: 0, gap: Spacing.xxs },
});
