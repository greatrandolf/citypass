import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { borderRadius: Radius.full },
  content: { padding: Spacing.md },
  card: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', borderRadius: Radius.lg },
  section: { gap: Spacing.md },
  heading: { gap: Spacing.xs },
  center: { textAlign: 'center' },
  rescan: { alignSelf: 'flex-start', marginTop: Spacing.sm },
});
