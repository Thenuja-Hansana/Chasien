import { setVideoCacheSizeAsync } from 'expo-video';
import { Platform } from 'react-native';

/**
 * How much of the phone the video cache may use (APK Beta Phase, the clip
 * item; Thenuja's choice, 2026-12-02). expo-video's default is 1 GB;
 * 512 MB holds days of clips without taking over a tester's storage. When
 * it's full, the least recently played clips go first.
 *
 * What the cache keys on is the full URL (Android) or its hash (iOS), so
 * it only helps because a video's read URL is the same all day
 * (presignStableRead() in supabase/functions/_shared/storage.ts). The
 * players that use it pass `useCaching: true`: the feed
 * (PostMediaCarousel), the clips viewer and the story viewer.
 */
export const VIDEO_CACHE_BYTES = 512 * 1024 * 1024;

/**
 * Called once, as the app's root layout module loads: expo-video only
 * accepts a new size while no player exists, and that's before any screen
 * renders. The size persists, so a run that fails (a player already
 * exists) changes nothing that matters; it's set again on the next start.
 * Android and iOS only: the web has no video cache.
 */
export function configureVideoCache() {
  if (Platform.OS === 'web') return;
  setVideoCacheSizeAsync(VIDEO_CACHE_BYTES).catch(() => undefined);
}
