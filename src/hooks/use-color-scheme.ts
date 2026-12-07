import { useColorScheme as useOSColorScheme } from 'react-native';

export type ResolvedScheme = 'light' | 'dark';

/** The OS color scheme (live). */
export function useColorScheme(): ResolvedScheme {
  return useOSColorScheme() === 'dark' ? 'dark' : 'light';
}
