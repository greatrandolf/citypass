import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, gap: Spacing.smd },
  rows: { borderTopWidth: 1, paddingTop: Spacing.sm, gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.smd },
  symbol: { width: 20, textAlign: 'center' },
  text: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  status: { flexShrink: 0, textAlign: 'right' },
});
