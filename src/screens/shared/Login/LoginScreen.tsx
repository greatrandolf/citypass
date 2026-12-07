import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@packages/ui/BrandMark';
import { Button } from '@packages/ui/Button';

import { DocumentTitle } from '@/components/DocumentTitle';
import { Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

import { LoginForm } from './LoginForm';
import { PinSignIn } from './PinSignIn';
import { styles } from './styles';

export const ACTIVATE_LINK_TEXT = 'Activate account';

/** Seal size with the keyboard closed / open. */
export const SEAL_SIZE = 72;
export const COMPACT_SEAL_SIZE = 36;
/** Room for the subtitle line (labelLg) when it collapses. */
const SUBTITLE_HEIGHT = 24;
const BRAND_TOP = 40;
const COMPACT_BRAND_TOP = Spacing.md;
const COMPACT_DURATION_MS = 220;

/**
 * Navy brand area with the seal, then the sign-in card. On a phone enrolled for PIN sign-in the card
 * shows the PIN pad instead of the email form (which stays one tap away).
 *
 * Keyboard: while it is open the brand area shrinks (smaller seal, no subtitle, less top padding)
 * and the card scrolls into view, so the fields and the Sign in button stay above the keyboard.
 */
export function LoginScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { enrolledAccount } = useAuth();
  const [useEmail, setUseEmail] = useState(false);
  const pinMode = !!enrolledAccount && !useEmail;

  const keyboardHeight = useKeyboardHeight();
  const compact = keyboardHeight > 0;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const cardY = useRef(0);

  // 0 = full brand area, 1 = compact. Reanimated's default ReduceMotion.System skips the animation
  // when the OS asks for reduced motion.
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(compact ? 1 : 0, { duration: COMPACT_DURATION_MS });
    if (compact) {
      // After the brand area starts shrinking, bring the card to the top of the visible area.
      const id = setTimeout(
        () => scrollRef.current?.scrollTo({ y: Math.max(0, cardY.current - Spacing.md), animated: true }),
        COMPACT_DURATION_MS,
      );
      return () => clearTimeout(id);
    }
  }, [compact, progress]);

  const brandStyle = useAnimatedStyle(() => ({
    paddingTop: insets.top + interpolate(progress.value, [0, 1], [BRAND_TOP, COMPACT_BRAND_TOP]),
  }));
  const sealStyle = useAnimatedStyle(() => {
    const size = interpolate(progress.value, [0, 1], [SEAL_SIZE, COMPACT_SEAL_SIZE]);
    return { width: size, height: size };
  });
  const sealScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(progress.value, [0, 1], [1, COMPACT_SEAL_SIZE / SEAL_SIZE]) }],
  }));
  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.6], [1, 0], 'clamp'),
    height: interpolate(progress.value, [0, 1], [SUBTITLE_HEIGHT, 0]),
  }));

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.surface }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DocumentTitle title="Sign in" />
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={[
          styles.scroll,
          // Android (edge-to-edge) does not resize for the keyboard: pad so every control can scroll above it.
          { paddingBottom: insets.bottom + 24 + (Platform.OS === 'android' ? keyboardHeight : 0) },
        ]}
        keyboardShouldPersistTaps="handled">
        <Animated.View
          style={[styles.brand, { backgroundColor: theme.header }, brandStyle]}
          testID="login-brand">
          <Animated.View style={[styles.seal, sealStyle]} testID="login-seal">
            <Animated.View style={[styles.sealInner, sealScaleStyle]}>
              <BrandMark size={SEAL_SIZE} accessibilityLabel="Cebu City seal" />
            </Animated.View>
          </Animated.View>
          <Text accessibilityRole="header" style={[Typography.headlineLg, styles.center, { color: theme.onHeader }]}>
            CityPass Verifier
          </Text>
          <Animated.View
            style={[styles.subtitle, subtitleStyle]}
            accessibilityElementsHidden={compact}
            importantForAccessibility={compact ? 'no-hide-descendants' : 'auto'}
            testID="login-subtitle">
            <Text style={[Typography.labelLg, styles.center, { color: theme.headerAccent }]}>Cebu City Field Inspector</Text>
          </Animated.View>
        </Animated.View>
        <View
          style={[styles.card, { backgroundColor: theme.surfaceContainerLowest, borderColor: theme.outlineVariant }]}
          onLayout={(e) => (cardY.current = e.nativeEvent.layout.y)}
          testID="login-card">
          {pinMode ? <PinSignIn account={enrolledAccount} onUseEmail={() => setUseEmail(true)} /> : <LoginForm />}
        </View>
        <View style={styles.secondary}>
          {enrolledAccount && useEmail ? (
            <Button label="Use PIN instead" variant="text" icon="key" onPress={() => setUseEmail(false)} testID="use-pin" />
          ) : null}
          {!enrolledAccount ? (
            <Button
              label={ACTIVATE_LINK_TEXT}
              role="link"
              variant="text"
              icon="qr-code-scanner"
              onPress={() => router.push('/activate')}
              testID="activate-link"
            />
          ) : null}
        </View>
        <Text style={[Typography.labelSm, styles.footer, { color: theme.onSurfaceVariant }]}>
          Authorized Cebu City field staff only.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
