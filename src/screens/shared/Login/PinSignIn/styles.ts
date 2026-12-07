import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.md },
  heading: { gap: Spacing.xs },
  links: { gap: Spacing.xs, alignItems: 'stretch' },
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Spacing.sm, marginTop: Spacing.sm },
});
