import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.lg, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  preview: { gap: Spacing.sm },
  thumb: { width: 160, aspectRatio: 3 / 4, borderRadius: Radius.md },
  inlineAction: { alignSelf: 'flex-start' },
});
