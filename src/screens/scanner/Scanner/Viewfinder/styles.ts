import { StyleSheet } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

/** The printed ID card is portrait, about 54 × 86 mm. */
export const ID_CARD_ASPECT = 54 / 86;

export const styles = StyleSheet.create({
  frame: {
    width: '100%',
    // Taller than 3:4 so the portrait ID card fills most of the preview.
    aspectRatio: 2 / 3,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  fill: { ...StyleSheet.absoluteFill },
  // The pills float over the camera so the ID frame can use the full height.
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, padding: Spacing.smd, alignItems: 'center' },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 1, padding: Spacing.smd, alignItems: 'center' },
  pill: { paddingHorizontal: Spacing.smd, paddingVertical: Spacing.xs, borderRadius: Radius.full, overflow: 'hidden' },
  monoPill: {
    paddingHorizontal: Spacing.smd,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.lg },
  /**
   * The whole-ID frame shown while scanning and while the card is read. The camera finds the QR
   * anywhere in the preview; the frame makes the inspector hold the entire card in view, so the
   * photo taken when the QR is found has every printed line in it.
   */
  idFrame: {
    height: '80%',
    maxWidth: '90%',
    aspectRatio: ID_CARD_ASPECT,
    borderRadius: Radius.lg,
    borderWidth: 3,
  },
  /** While the card is being read: the same frame, dashed. */
  idFrameReading: { borderStyle: 'dashed' },
  /** The card-read progress bar: across the bottom of the card guide, inset from its edges. */
  progressSlot: { position: 'absolute', left: Spacing.smd, right: Spacing.smd, bottom: Spacing.smd },
  /** Where the QR sits on the printed card (bottom right). */
  qrHint: { position: 'absolute', right: '8%', bottom: '6%', opacity: 0.9 },
  message: { alignItems: 'center', gap: Spacing.smd, maxWidth: 300 },
  messageText: { textAlign: 'center' },
  overlay: { alignItems: 'center', justifyContent: 'center', gap: Spacing.smd },
});
