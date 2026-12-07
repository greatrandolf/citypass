import { StyleSheet } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  headerBlock: { gap: Spacing.md, marginBottom: Spacing.md },
  separator: { height: Spacing.sm },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl, paddingHorizontal: Spacing.lg },
  center: { textAlign: 'center' },
  retry: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});
