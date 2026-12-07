import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const OWNER_PHOTO_SIZE = 48;

export const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, gap: Spacing.smd },
  section: { gap: Spacing.xs },
  tabular: { fontVariant: ['tabular-nums'] },
  divider: { borderTopWidth: 1, paddingTop: Spacing.smd, gap: Spacing.sm },
  owner: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    padding: Spacing.smd,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  ownerText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
});
