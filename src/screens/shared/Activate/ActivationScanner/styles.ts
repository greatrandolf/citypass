import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 1, borderRadius: Radius.xl, borderWidth: 1, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  reticle: { width: '62%', aspectRatio: 1, borderWidth: 3, borderRadius: Radius.lg },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.smd, padding: Spacing.lg },
  messageText: { textAlign: 'center' },
  overlay: { alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
});
