import { Image } from 'expo-image';

import { styles } from './styles';

/** Official seal of the City of Cebu (bundled PNG, transparent corners). */
export const CEBU_CITY_SEAL = require('@/assets/images/cebu-city-seal.png');

export type BrandMarkProps = {
  size?: number;
  /** Accessible name. Omit to hide the mark from assistive tech when text names the brand. */
  accessibilityLabel?: string;
};

/** The City of Cebu official seal, used wherever the app shows its brand mark. No remote image. */
export function BrandMark({ size = 40, accessibilityLabel }: BrandMarkProps) {
  const a11y = accessibilityLabel
    ? { accessible: true, role: 'img' as const, 'aria-label': accessibilityLabel }
    : { 'aria-hidden': true as const };
  return (
    <Image
      source={CEBU_CITY_SEAL}
      style={[styles.root, { width: size, height: size }]}
      contentFit="contain"
      {...a11y}
    />
  );
}
