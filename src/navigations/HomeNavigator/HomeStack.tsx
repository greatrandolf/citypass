import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/** Signed-in area for roles without Verifier screens: the "No modules available yet" home. */
export function HomeStack() {
  const theme = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }} />;
}
