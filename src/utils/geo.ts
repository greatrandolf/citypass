/**
 * Point-in-polygon for the check-in advice ("Inside the route area"). The same even-odd ray casting
 * as the portal's `src/utils/geo.ts` and the backend's `sweepers/geo.ts` (kept as a copy: no
 * cross-project imports), on `{ lat, lng }` points. Advice only: the server decides (plan M5).
 */
import type { LatLng } from '@/services/sweepers';

/** Even-odd ray casting. Fine for the small, simple route polygons. Edges are not guaranteed either way. */
export function pointInPolygon(point: LatLng, polygon: readonly LatLng[]): boolean {
  const { lat, lng } = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const { lat: yi, lng: xi } = polygon[i];
    const { lat: yj, lng: xj } = polygon[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}
