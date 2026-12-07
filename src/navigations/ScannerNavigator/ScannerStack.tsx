import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/** Signed-in area: the bottom tabs, with the scan result (and a QR owner's profile) pushed on top of them. */
export function ScannerStack() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="result/[scanId]" />
      <Stack.Screen name="vendor/[scanId]" />
    </Stack>
  );
}
