import Head from 'expo-router/head';
import { Platform } from 'react-native';

export const APP_TITLE = 'CityPass Verifier';

/**
 * Sets the browser tab title on web as "<title> — CityPass Verifier". Renders nothing on native,
 * where `expo-router/head` would register Handoff activities instead.
 */
export function DocumentTitle({ title }: { title: string }) {
  if (Platform.OS !== 'web') return null;
  return (
    <Head>
      <title>{`${title} — ${APP_TITLE}`}</title>
    </Head>
  );
}
