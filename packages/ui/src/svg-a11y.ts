import { Platform } from 'react-native';

/**
 * Accessibility props for a react-native-svg `<Svg>`. On web the library forwards props straight
 * to the DOM, so React Native names (`accessible`, `accessibilityLabel`, `testID`) would become
 * invalid attributes; there we emit ARIA and `data-testid` instead.
 */
export function svgA11yProps(label: string | undefined, testID?: string): object {
  if (Platform.OS === 'web') {
    return {
      ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }),
      ...(testID ? { 'data-testid': testID } : null),
    };
  }
  return {
    testID,
    ...(label
      ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: label }
      : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' }),
  };
}
