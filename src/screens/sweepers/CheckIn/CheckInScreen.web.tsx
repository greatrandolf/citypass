import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';
import { IconButton } from '@packages/ui/IconButton';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export const WEB_UNSUPPORTED = 'Check-ins are available in the Android app.';

/**
 * Web: the route renders (typed routes and SSR still build) but check-ins need the phone's camera,
 * GPS and photo resize, so no camera or location API is touched here (plan M9).
 */
export function CheckInScreen() {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="check-in-screen">
      <DocumentTitle title="Check-in" />
      <AppHeader
        title="Check-in"
        subtitle="Street Sweepers"
        leading={
          <IconButton
            icon="arrow-back"
            label="Back"
            variant="header"
            onPress={() => (router.canGoBack() ? router.back() : router.navigate('/sweepers'))}
          />
        }
      />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <View style={styles.column}>
          <Card compact style={[styles.card, styles.center]} testID="check-in-web">
            <Icon name="camera-off" size={32} color={theme.onSurfaceVariant} />
            <Text style={[Typography.titleMd, { color: theme.onSurface }]}>{WEB_UNSUPPORTED}</Text>
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}
