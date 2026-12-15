import { ScrollView, Text, View } from 'react-native';

import { Card } from '@packages/ui/Card';
import { Icon } from '@packages/ui/Icon';

import { AppHeader } from '@/components/AppHeader';
import { DocumentTitle } from '@/components/DocumentTitle';
import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MenuButton } from '@/navigations/ModulesNavigator';

import { styles } from './styles';

export const CI_WEB_UNSUPPORTED = 'CI Location is available in the Android app.';

/**
 * Web: the tab stays visible (same tab bar on every platform) but CI Location needs the phone's
 * camera, GPS and photo resize, so no camera or location API is touched here.
 */
export function CiLocationScreen() {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]} testID="ci-location-screen">
      <DocumentTitle title="CI Location" />
      <AppHeader title="CI Location" subtitle="Verify a vendor's store location" leading={<MenuButton />} />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <View style={styles.column}>
          <Card compact style={[styles.card, styles.center]} testID="ci-location-web">
            <Icon name="camera-off" size={32} color={theme.onSurfaceVariant} />
            <Text style={[Typography.titleMd, styles.centerText, { color: theme.onSurface }]}>{CI_WEB_UNSUPPORTED}</Text>
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}
