import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/** Street Sweepers module: the route list, with a route's check-in and (sweeper-only users) Account pushed on top. */
export function SweepersStack() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="check-in/[routeId]" />
      <Stack.Screen name="account" />
    </Stack>
  );
}
