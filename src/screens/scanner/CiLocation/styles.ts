import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md },
  contentNarrow: { padding: Spacing.smd },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  card: { borderRadius: Radius.lg, gap: Spacing.xs },
  center: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  centerText: { textAlign: 'center' },
  save: { gap: Spacing.xs },
  reason: { textAlign: 'center' },
});
