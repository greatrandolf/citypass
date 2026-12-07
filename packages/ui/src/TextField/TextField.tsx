import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from '../Icon';
import { styles } from './styles';

export type TextFieldAction = { icon: IconName; label: string; onPress: () => void };

export type TextFieldProps = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  /** Visible label; also the input's accessible name. */
  label: string;
  error?: string;
  helperText?: string;
  trailingAction?: TextFieldAction;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  style?: StyleProp<ViewStyle>;
  mono?: boolean;
};

export function TextField({
  label,
  error,
  helperText,
  trailingAction,
  inputRef,
  style,
  mono,
  onFocus,
  onBlur,
  editable = true,
  ...inputProps
}: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.error : focused ? theme.primary : theme.outlineVariant;
  return (
    <View style={[styles.root, style]}>
      <Text style={[Typography.labelMd, { color: theme.onSurface }]} accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      <View
        style={[
          styles.inputRow,
          {
            borderColor,
            backgroundColor: editable ? theme.surfaceContainerLowest : theme.surfaceContainer,
            // A 2 px ring on focus without shifting layout.
            boxShadow: focused ? `0 0 0 1px ${borderColor}` : undefined,
          },
        ]}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={label}
          accessibilityHint={error ?? helperText}
          aria-invalid={!!error}
          placeholderTextColor={theme.onSurfaceVariant}
          editable={editable}
          {...inputProps}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[mono ? Typography.monoMd : Typography.bodyMd, styles.input, { color: theme.onSurface }]}
        />
        {trailingAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={trailingAction.label}
            onPress={trailingAction.onPress}
            style={({ pressed }) => [styles.trailing, pressed && { backgroundColor: theme.surfaceContainerHigh }]}>
            <Icon name={trailingAction.icon} size={20} color={theme.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[Typography.labelMd, styles.message, { color: theme.error }]}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={[Typography.labelSm, styles.message, { color: theme.onSurfaceVariant }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}
