import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  dialog: { width: '100%', maxWidth: 400, gap: Spacing.smd, padding: Spacing.lg, borderRadius: Radius.xl, borderWidth: 1 },
  actions: { gap: Spacing.sm, marginTop: Spacing.sm },
});
