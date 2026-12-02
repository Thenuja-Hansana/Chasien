import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

function subscribe(listener: () => void) {
  const subscription = AppState.addEventListener('change', listener);
  return () => subscription.remove();
}

const read = () => AppState.currentState === 'active';

/**
 * Whether the app is in the foreground right now. The feed's autoplay
 * pauses when it isn't: a video shouldn't keep playing (and downloading)
 * behind the home screen or another app. `useOnForeground()` is for
 * running something once on the way back; this is for rendering from it.
 */
export function useAppActive(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
