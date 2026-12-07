import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius } from '@/constants/theme';

export const styles = StyleSheet.create({
  base: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    flexShrink: 0,
  },
  disabled: { opacity: 0.45 },
});
