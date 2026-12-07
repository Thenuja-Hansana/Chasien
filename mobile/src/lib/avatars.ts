import { useEffect, useSyncExternalStore } from 'react';

import { signProfileMediaUrls } from '@/lib/profileMedia';

/**
 * Profile photos for every place a person appears: post and clip authors,
 * stories, comments, likes, chat messages, DMs, notifications, search,
 * friends (Thenuja, 2026-12-07). Until then only the profile screen showed
 * the photo, and everywhere else drew the letter.
 *
 * A list hands <Avatar photoPath> the storage path it already reads with
 * the person's name (`profiles.avatar_url`). This file turns paths into
 * signed URLs and shares them: every avatar that mounts in the same moment
 * is signed in one request to the `media` function, and a path signed once
 * is reused by every screen after it, so scrolling a feed doesn't sign the
 * same face again for each post.
 *
 * A changed photo shows everywhere because the photo is read where it's
 * shown, not copied onto posts or stories, and every upload gets a new path
 * (lib/profileMedia.ts), so a cached URL or image never stands in for a
 * newer one.
 *
 * Profile photos are readable by anyone signed in (media_access(),
 * 20261202120000), and avatar_url is in profiles' column grant
 * (20261002130000), so nothing here reaches past what a Room already shows.
 */

/** Signed read URLs live an hour (the `media` function). Signing again a little before keeps a newly mounted avatar from getting a dead URL. */
const SIGN_AGAIN_AFTER_MS = 45 * 60 * 1000;
/** A path that failed to sign (offline, say) is tried again after this long, not on every render. */
const RETRY_AFTER_MS = 60 * 1000;

type Entry = { url: string | null; signedAt: number };

const entries = new Map<string, Entry>();
const queued = new Set<string>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function flush() {
  flushTimer = null;
  const paths = [...queued];
  queued.clear();
  if (paths.length === 0) return;
  for (const path of paths) inFlight.add(path);
  // signBucketUrls never rejects: a path it couldn't sign is just missing
  // from the map. A missing one keeps its earlier URL, if any — the image
  // is cached by path (cachedImageSource), so it usually still shows.
  void signProfileMediaUrls(paths).then((signed) => {
    const now = Date.now();
    for (const path of paths) {
      entries.set(path, { url: signed.get(path) ?? entries.get(path)?.url ?? null, signedAt: now });
      inFlight.delete(path);
    }
    for (const listener of listeners) listener();
  });
}

function request(path: string) {
  if (queued.has(path) || inFlight.has(path)) return;
  const entry = entries.get(path);
  if (entry) {
    const age = Date.now() - entry.signedAt;
    if (entry.url ? age < SIGN_AGAIN_AFTER_MS : age < RETRY_AFTER_MS) return;
  }
  queued.add(path);
  // One tick's wait gathers every avatar a list mounts in the same commit.
  if (!flushTimer) flushTimer = setTimeout(flush, 0);
}

/**
 * A signed URL for a profile photo path, or null while it signs and when
 * there's no photo. The caller draws the letter underneath (Avatar does).
 */
export function useProfilePhotoUrl(path: string | null | undefined): string | null {
  const url = useSyncExternalStore(subscribe, () => (path ? (entries.get(path)?.url ?? null) : null));
  useEffect(() => {
    if (path) request(path);
  }, [path]);
  return url;
}
