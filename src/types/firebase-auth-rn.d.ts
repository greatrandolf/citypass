/**
 * `getReactNativePersistence` exists in the React Native build of `@firebase/auth` (resolved by
 * Metro through the `react-native` export condition), but `firebase/auth`'s public typings omit it.
 * Declare it here so the native auth module type-checks.
 */
import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
