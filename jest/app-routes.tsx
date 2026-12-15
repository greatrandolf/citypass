/** The real route modules, for `renderRouter`. Lives outside `src/app/` (not a route) and `__tests__/` (not a test). */
import type { MockContextConfig } from 'expo-router/testing-library';

export function appRoutes(): MockContextConfig {
  return {
    _layout: require('@/app/_layout'),
    '(auth)/_layout': require('@/app/(auth)/_layout'),
    '(auth)/login': require('@/app/(auth)/login'),
    '(auth)/activate/index': require('@/app/(auth)/activate/index'),
    '(auth)/activate/pin': require('@/app/(auth)/activate/pin'),
    '(app)/_layout': require('@/app/(app)/_layout'),
    '(app)/(scanner)/_layout': require('@/app/(app)/(scanner)/_layout'),
    '(app)/(scanner)/(tabs)/_layout': require('@/app/(app)/(scanner)/(tabs)/_layout'),
    '(app)/(scanner)/(tabs)/index': require('@/app/(app)/(scanner)/(tabs)/index'),
    '(app)/(scanner)/(tabs)/ci-location': require('@/app/(app)/(scanner)/(tabs)/ci-location'),
    '(app)/(scanner)/(tabs)/results': require('@/app/(app)/(scanner)/(tabs)/results'),
    '(app)/(scanner)/(tabs)/account': require('@/app/(app)/(scanner)/(tabs)/account'),
    '(app)/(scanner)/result/[scanId]': require('@/app/(app)/(scanner)/result/[scanId]'),
    '(app)/(scanner)/vendor/[scanId]': require('@/app/(app)/(scanner)/vendor/[scanId]'),
    '(app)/sweepers/_layout': require('@/app/(app)/sweepers/_layout'),
    '(app)/sweepers/index': require('@/app/(app)/sweepers/index'),
    '(app)/sweepers/check-in/[routeId]': require('@/app/(app)/sweepers/check-in/[routeId]'),
    '(app)/sweepers/account': require('@/app/(app)/sweepers/account'),
    '(home)/_layout': require('@/app/(home)/_layout'),
    '(home)/home': require('@/app/(home)/home'),
  };
}
