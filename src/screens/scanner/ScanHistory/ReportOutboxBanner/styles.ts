import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.sm, marginBottom: Spacing.sm },
  action: { alignSelf: 'flex-start', marginTop: Spacing.xs, minHeight: 44 },
  item: { gap: Spacing.xs, marginTop: Spacing.sm, paddingTop: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
