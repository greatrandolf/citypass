import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@packages/ui/BrandMark';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type AppHeaderProps = {
  title: string;
  /** Gold line under the title. */
  subtitle: string;
  /** Left of the title (e.g. a back button). Defaults to the city seal. */
  leading?: ReactNode;
  /** Right edge (e.g. the torch button, or the seal on the result screen). */
  trailing?: ReactNode;
  testID?: string;
};

/** The city seal on the navy header (always the light palette, as on the printed card). */
export function HeaderSeal({ size = 36 }: { size?: number }) {
  return <BrandMark size={size} accessibilityLabel="Cebu City seal" />;
}

/** Navy app bar with the seal, title and gold subtitle. Stays navy in dark mode. */
export function AppHeader({ title, subtitle, leading, trailing, testID = 'app-header' }: AppHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={testID}
      style={[styles.root, { backgroundColor: theme.header, paddingTop: insets.top + 14, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
      <View style={styles.row}>
        <View style={styles.lead}>
          {leading ?? <HeaderSeal />}
          <View style={styles.titles}>
            <Text accessibilityRole="header" numberOfLines={1} style={[Typography.titleMdDisplay, { color: theme.onHeader }]}>
              {title}
            </Text>
            <Text numberOfLines={1} style={[Typography.labelSm, { color: theme.headerAccent }]}>
              {subtitle}
            </Text>
          </View>
        </View>
        {trailing}
      </View>
    </View>
  );
}
