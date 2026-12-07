import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  card: { borderRadius: Radius.lg, gap: Spacing.xs },
  center: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  inlineAction: { alignSelf: 'flex-start', marginTop: Spacing.sm },
  preview: { gap: Spacing.smd },
  previewImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: Radius.xl },
  send: { gap: Spacing.sm },
  reasons: { gap: Spacing.xxs },
});
