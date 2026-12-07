import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.smd },
  frame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { ...StyleSheet.absoluteFill },
  message: { alignItems: 'center', gap: Spacing.smd, maxWidth: 300, paddingHorizontal: Spacing.lg },
  messageText: { textAlign: 'center' },
});
