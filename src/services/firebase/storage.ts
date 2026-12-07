/** Vendor photo download URLs (Storage rules: officers and inspectors may read `vendor-photos/**`). */
import { getDownloadURL, ref } from 'firebase/storage';

import { getPhotoStorage } from './sdk';

export function photoDownloadUrl(path: string): Promise<string> {
  return getDownloadURL(ref(getPhotoStorage(), path));
}
