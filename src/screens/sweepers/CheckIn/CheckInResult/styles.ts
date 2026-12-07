import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  lines: { gap: Spacing.xxs, marginTop: Spacing.xs },
  actions: { gap: Spacing.sm, marginTop: Spacing.sm },
  action: { alignSelf: 'flex-start', marginTop: Spacing.sm },
  reason: { marginTop: Spacing.xs },
});
