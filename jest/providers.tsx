/** Test wrapper with the app's real providers. */
import type { ReactNode } from 'react';

import { AuthProvider } from '@/hooks/use-auth';
import { ScanHistoryProvider } from '@/hooks/use-scan-history';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ScanHistoryProvider>{children}</ScanHistoryProvider>
    </AuthProvider>
  );
}
