import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  drawer: { width: 288 },
  content: { flex: 1 },
  identity: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: Spacing.xxs },
  items: { paddingHorizontal: Spacing.sm, paddingTop: Spacing.sm, gap: Spacing.xs },
  item: {
    minHeight: MinTouchTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.smd,
    borderRadius: Radius.full,
  },
  itemLabel: { flex: 1 },
});
