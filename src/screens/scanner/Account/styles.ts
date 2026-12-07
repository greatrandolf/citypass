import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: Spacing.md },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  card: { borderRadius: Radius.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  names: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
