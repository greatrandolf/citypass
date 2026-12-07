import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  back: { borderRadius: Radius.full },
  checkedAt: { textAlign: 'center' },
  missing: { alignItems: 'center', gap: Spacing.smd, borderRadius: Radius.lg },
  center: { textAlign: 'center' },
});
