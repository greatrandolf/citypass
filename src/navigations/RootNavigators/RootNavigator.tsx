import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { WebThemeSync } from '@/components/web-theme-sync';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { CheckInOutboxProvider } from '@/hooks/use-check-in-outbox';
import { ScanHistoryProvider } from '@/hooks/use-scan-history';
import { useTheme, useThemeName } from '@/hooks/use-theme';
import { hasAnyModule, landingPath, sweepReportPhotos } from '@/services';

import { APP_FONTS } from './fonts';
import { RestoringScreen } from './RestoringScreen';
import { styles } from './styles';

// Keep the native splash up until fonts are loaded and the session is restored.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

function useNavigationTheme(): Theme {
  const name = useThemeName();
  const t = useTheme();
  return useMemo(() => {
    const base = name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: t.primary,
        background: t.background,
        card: t.surfaceContainerLowest,
        text: t.onSurface,
        border: t.outlineVariant,
        notification: t.error,
      },
    };
  }, [name, t]);
}

function RootStack({ fontsReady }: { fontsReady: boolean }) {
  const { status, session, enrolledAccount } = useAuth();
  const navTheme = useNavigationTheme();
  // Also wait for the enrolled-phone check, so the login screen opens straight in the right mode.
  const ready = fontsReady && status !== 'restoring' && enrolledAccount !== undefined;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  return (
    <ThemeProvider value={navTheme}>
      <WebThemeSync />
      {/* The navy header is the top of every signed-in screen and of the login screen. */}
      <StatusBar style="light" />
      {ready ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: navTheme.colors.background } }}>
          {/* Signed in: /login sends Vendor users to the Scanner, sweeper-only users to their route list. */}
          <Stack.Protected guard={status === 'signed-out'} redirectTo={landingPath(session?.user.roles)}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={status === 'signed-in'} redirectTo="/login">
            {/* The outermost failing guard picks the redirect: signed out → /login, no module → /home. The
                modules drawer in (app) guards each module and sends the user to their landing path. */}
            <Stack.Protected guard={hasAnyModule(session?.user.roles)} redirectTo="/home">
              <Stack.Screen name="(app)" />
            </Stack.Protected>
            <Stack.Screen name="(home)" />
          </Stack.Protected>
        </Stack>
      ) : (
        <RestoringScreen />
      )}
    </ThemeProvider>
  );
}

let photosSwept = false;

/** Root navigator: fonts, splash, providers, and the auth and module guards for each route group. */
export function RootNavigator() {
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);
  // Once per app start: delete report photos left behind when the app was killed (scan-report-photo D3).
  useEffect(() => {
    if (photosSwept) return;
    photosSwept = true;
    sweepReportPhotos();
  }, []);
  return (
    // The modules drawer (react-native-drawer-layout) needs a gesture-handler root.
    <GestureHandlerRootView style={styles.gestureRoot}>
      <AuthProvider>
        <ScanHistoryProvider>
          {/* Unsent street-sweeping check-ins: loaded at start, sent for Street Sweepers users. */}
          <CheckInOutboxProvider>
            {/* A font load error falls back to system fonts rather than blocking the app. */}
            <RootStack fontsReady={fontsLoaded || !!fontError} />
          </CheckInOutboxProvider>
        </ScanHistoryProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
