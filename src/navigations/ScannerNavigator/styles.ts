import { StyleSheet } from 'react-native';

import { MinTouchTarget } from '@/constants/theme';

export const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  item: { minHeight: MinTouchTarget },
});
