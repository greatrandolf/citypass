import { StyleSheet } from 'react-native';

import { Radius } from '@/constants/theme';

export const styles = StyleSheet.create({
  photo: {
    borderRadius: Radius.lg,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  initials: { borderWidth: 0 },
  image: { ...StyleSheet.absoluteFill },
  hidden: { opacity: 0 },
});
