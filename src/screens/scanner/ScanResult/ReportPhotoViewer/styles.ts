import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.smd,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  headerTitle: { flex: 1, minWidth: 0 },
  close: { borderRadius: Radius.full },
  content: { flexGrow: 1, padding: Spacing.md, gap: Spacing.md },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', gap: Spacing.md },
  status: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.smd,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  statusBody: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  frame: { width: '100%', aspectRatio: 3 / 4, borderRadius: Radius.lg, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.lg },
  center: { textAlign: 'center' },
});
