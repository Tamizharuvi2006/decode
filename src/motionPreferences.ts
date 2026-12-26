import { useSyncExternalStore } from 'react';

export const lowPowerQuery = '(max-width: 700px), (pointer: coarse)';
const quietMotionQuery = lowPowerQuery + ', (prefers-reduced-motion: reduce), (forced-colors: active)';

function subscribe(callback: () => void) {
  const query = matchMedia(quietMotionQuery);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function getSnapshot() {
  return matchMedia(quietMotionQuery).matches;
}

export function useQuietMotion() {
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
