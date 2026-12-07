import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.smd,
    paddingVertical: Spacing.smd,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  icon: { marginTop: 2 },
  body: { flex: 1, minWidth: 0, gap: Spacing.xs, paddingVertical: 2, paddingRight: Spacing.sm },
  dismiss: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    marginVertical: -Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
});
