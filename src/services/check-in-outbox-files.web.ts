/** Web: check-ins are Android-only (plan M9), so the outbox has no files. */
import type { CheckInOutboxFiles } from '@/utils/check-in-outbox';

export const checkInOutboxFiles: CheckInOutboxFiles = {
  async list() {
    return [];
  },
  async readMeta() {
    return null;
  },
  async readPhoto() {
    return null;
  },
  async write() {
    throw new Error('Check-ins are available in the Android app.');
  },
  async writeMeta() {
    throw new Error('Check-ins are available in the Android app.');
  },
  async remove() {
    // Nothing is ever stored on web.
  },
};
