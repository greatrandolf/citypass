import { StyleSheet } from 'react-native';

import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';

export const styles = StyleSheet.create({
  root: { gap: Spacing.sm },
  stars: { flexDirection: 'row', gap: Spacing.xs },
  star: { width: MinTouchTarget, height: MinTouchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.full },
});
