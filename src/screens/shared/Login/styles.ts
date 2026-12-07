import { StyleSheet } from 'react-native';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  brand: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    // Room for the card to overlap the navy area.
    paddingBottom: Spacing.xl + Spacing.lg,
  },
  center: { textAlign: 'center' },
  // The seal box animates its size; the 72 px mark inside scales from its top-left corner to fill it.
  seal: { overflow: 'visible' },
  sealInner: { position: 'absolute', top: 0, left: 0, transformOrigin: 'top left' },
  subtitle: { overflow: 'hidden', justifyContent: 'center' },
  card: {
    width: '100%',
    maxWidth: MaxContentWidth - Spacing.xl,
    alignSelf: 'center',
    marginTop: -Spacing.xl,
    marginHorizontal: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  secondary: { alignItems: 'center', marginTop: Spacing.sm, gap: Spacing.xs },
  footer: { marginTop: Spacing.lg, textAlign: 'center', paddingHorizontal: Spacing.md },
});
