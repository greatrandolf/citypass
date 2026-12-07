import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const PROFILE_PHOTO_SIZE = 96;

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  back: { borderRadius: Radius.full },
  card: { borderRadius: Radius.lg, gap: Spacing.smd },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  identity: { flex: 1, minWidth: 0, gap: Spacing.xs, alignItems: 'flex-start' },
  tabular: { fontVariant: ['tabular-nums'] },
  rows: { paddingTop: Spacing.smd, borderTopWidth: 1, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  rowLabel: { flexShrink: 0 },
  rowValue: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  note: { textAlign: 'center' },
  missing: { alignItems: 'center', gap: Spacing.smd, borderRadius: Radius.lg },
  center: { textAlign: 'center' },
});
