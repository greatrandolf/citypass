/** sweeper-mobile-check-in AC-20: the inside / outside advice. */
import { pointInPolygon } from '@/utils/geo';

import { centerOf, outsideOf, square } from '../../../jest/fixtures/sweepers';

describe('pointInPolygon', () => {
  it('is true at the centre of a route square and false 500 m north of it', () => {
    expect(pointInPolygon(centerOf(0), square(0))).toBe(true);
    expect(pointInPolygon(outsideOf(0), square(0))).toBe(false);
    expect(pointInPolygon(centerOf(1), square(0))).toBe(false);
  });

  it('handles a concave shape and an empty polygon', () => {
    const l = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 2 },
      { lat: 1, lng: 2 },
      { lat: 1, lng: 1 },
      { lat: 2, lng: 1 },
      { lat: 2, lng: 0 },
    ];
    expect(pointInPolygon({ lat: 0.5, lng: 1.5 }, l)).toBe(true);
    expect(pointInPolygon({ lat: 1.5, lng: 1.5 }, l)).toBe(false);
    expect(pointInPolygon({ lat: 0, lng: 0 }, [])).toBe(false);
  });
});
