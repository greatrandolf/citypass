import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  identity: { flex: 1, minWidth: 0, gap: Spacing.xs, alignItems: 'flex-start' },
  tabular: { fontVariant: ['tabular-nums'] },
  rows: { paddingTop: Spacing.smd, borderTopWidth: 1, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  rowLabel: { flexShrink: 0 },
  rowValue: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  pin: { gap: Spacing.sm, padding: Spacing.smd, borderRadius: Radius.md, borderWidth: 1 },
  pinHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  inlineAction: { alignSelf: 'flex-start' },
});
