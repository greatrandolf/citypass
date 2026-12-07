import { ActivityIndicator, Text, View } from 'react-native';

import { BrandMark } from '@packages/ui/BrandMark';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

/** Full-screen branded loader while fonts load and the session is restored (also the SSR output). */
export function RestoringScreen() {
  const theme = useTheme();
  return (
    <View
      style={[styles.restoring, { backgroundColor: theme.background }]}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading CityPass Verifier"
      accessibilityState={{ busy: true }}>
      <BrandMark size={56} />
      <Text style={[Typography.titleMdDisplay, styles.restoringText, { color: theme.primary }]}>CityPass Verifier</Text>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}
