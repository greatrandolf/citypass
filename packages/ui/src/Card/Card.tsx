import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { styles } from './styles';

export type CardProps = ViewProps & { compact?: boolean };

/** The reference's `card-elevated`: lowest surface, outline-variant border, 12 px radius. */
export function Card({ style, compact, ...rest }: CardProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        compact && styles.compact,
        { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant },
        style,
      ]}
      {...rest}
    />
  );
}
