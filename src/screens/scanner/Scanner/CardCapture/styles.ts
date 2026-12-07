import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  card: { gap: Spacing.smd, borderRadius: Radius.lg, borderWidth: 2 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.smd },
  headingText: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  action: { flexGrow: 1, flexBasis: 128 },
});
