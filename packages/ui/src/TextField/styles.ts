import { Platform, StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: 6, minWidth: 0 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: MinTouchTarget - 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    // The web focus ring is drawn on the row border instead.
    ...(Platform.OS === 'web' ? { outlineWidth: 0 } : null),
  },
  trailing: {
    width: MinTouchTarget,
    height: MinTouchTarget - 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  message: { paddingHorizontal: Spacing.xxs },
});
