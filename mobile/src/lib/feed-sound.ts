import { useSyncExternalStore } from 'react';

/**
 * Whether the feed's videos play with sound: one setting for every feed
 * video, muted by default (APK Beta Phase, the clip item; Thenuja's
 * request, 2026-12-02). Unmute one, and the next one scrolled to plays
 * with sound too, as on Instagram. Kept in memory only, so every app
 * start begins muted.
 *
 * A tiny store rather than a context: the button that changes it and the
 * players that follow it sit in different cards of the same list, and
 * nothing else needs to re-render when it flips.
 */
let muted = true;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => muted;

/** The current setting, re-rendering the caller when it changes. */
export function useFeedMuted(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}

export function toggleFeedMuted() {
  muted = !muted;
  for (const listener of listeners) listener();
}
