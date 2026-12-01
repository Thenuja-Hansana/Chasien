import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Runs `callback` each time the app comes back to the foreground, i.e.
 * someone switches back to Chasien from another app.
 *
 * Coming back from another app isn't a navigation focus change, so
 * `useFocusEffect` doesn't run again. A screen waiting on something that
 * happens outside the app (verify-email.tsx, after its link is tapped in a
 * mail app) needs this to notice without being left and reopened.
 *
 * The callback runs even when its screen isn't the one on display (a
 * screen further down the stack stays mounted), so a caller that navigates
 * checks `useIsFocused()` first. Same shape as useOnReconnect()
 * (lib/network.tsx): the latest callback is kept in a ref, so a caller can
 * pass an inline function without re-subscribing on every render.
 */
export function useOnForeground(callback: () => void) {
  const latest = useRef(callback);

  useEffect(() => {
    latest.current = callback;
  });

  useEffect(() => {
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && previous !== 'active') latest.current();
      previous = next;
    });
    return () => subscription.remove();
  }, []);
}
