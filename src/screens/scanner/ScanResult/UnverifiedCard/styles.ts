import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, gap: Spacing.smd },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.smd },
  iconTile: { width: 48, height: 48, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  tabular: { fontVariant: ['tabular-nums'] },
  note: { padding: Spacing.smd, borderRadius: Radius.md, borderWidth: 1 },
});
