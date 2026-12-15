import { Stack } from 'expo-router';

import { useAuth } from '@/hooks/use-auth';
import { ReportOutboxProvider } from '@/hooks/use-report-outbox';
import { useTheme } from '@/hooks/use-theme';
import { canUseScanner } from '@/services';

/**
 * Signed-in area: the bottom tabs, with the scan result (and a QR owner's profile) pushed on top of
 * them. The report outbox (inspector-reports-log D10) serves the result screen and the history.
 * The pushed scan routes need `inspector` (ci-location-role D3); a CI-only user goes to CI Location.
 */
export function ScannerStack() {
  const theme = useTheme();
  const scanner = canUseScanner(useAuth().session?.user.roles);
  return (
    <ReportOutboxProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={scanner} redirectTo="/ci-location">
          <Stack.Screen name="result/[scanId]" />
          <Stack.Screen name="vendor/[scanId]" />
        </Stack.Protected>
      </Stack>
    </ReportOutboxProvider>
  );
}
