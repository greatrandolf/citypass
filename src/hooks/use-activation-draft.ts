/**
 * The scanned activation (token + who it is for), handed from the scan step to the PIN step in
 * memory only, never as a route param, so the token never enters navigation history or a URL.
 * Cleared after the PIN step succeeds or the user scans again.
 */
import { useSyncExternalStore } from 'react';

import type { ActivationPreview } from '@/services';

export type ActivationDraft = { token: string; preview: ActivationPreview };

let draft: ActivationDraft | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of [...listeners]) l();
}

export function setActivationDraft(next: ActivationDraft): void {
  draft = next;
  emit();
}

export function clearActivationDraft(): void {
  if (!draft) return;
  draft = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useActivationDraft(): ActivationDraft | null {
  return useSyncExternalStore(subscribe, () => draft, () => null);
}
