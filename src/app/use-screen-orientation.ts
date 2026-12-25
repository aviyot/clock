'use client';

import { useEffect, useState } from 'react';
import type { ScreenOrientationMode } from '../lib/clock-storage';

function getViewportOrientation(): ScreenOrientationMode {
  if (typeof window === 'undefined') {
    return 'portrait';
  }

  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(orientation: landscape)').matches
      ? 'landscape'
      : 'portrait';
  }

  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

function getScreenOrientation(): ScreenOrientationMode {
  const orientationType =
    typeof screen !== 'undefined' ? screen.orientation?.type : undefined;

  if (orientationType?.startsWith('portrait')) {
    return 'portrait';
  }

  if (orientationType?.startsWith('landscape')) {
    return 'landscape';
  }

  return getViewportOrientation();
}

export function useScreenOrientation(): ScreenOrientationMode {
  const [orientation, setOrientation] =
    useState<ScreenOrientationMode>('portrait');

  useEffect(() => {
    function syncFromViewport() {
      if (document.activeElement?.tagName === 'INPUT') {
        return;
      }
      setOrientation(getViewportOrientation());
    }

    function syncFromDeviceOrientation() {
      setOrientation(getScreenOrientation());
    }

    // Orientation can only be read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrientation(getViewportOrientation());

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: landscape)')
        : null;

    mediaQuery?.addEventListener('change', syncFromViewport);
    window.addEventListener('resize', syncFromViewport);
    window.addEventListener('orientationchange', syncFromDeviceOrientation);

    const hasScreenOrientationEvents =
      typeof screen !== 'undefined' &&
      typeof screen.orientation?.addEventListener === 'function';

    if (hasScreenOrientationEvents) {
      screen.orientation.addEventListener('change', syncFromDeviceOrientation);
    }

    return () => {
      mediaQuery?.removeEventListener('change', syncFromViewport);
      window.removeEventListener('resize', syncFromViewport);
      window.removeEventListener('orientationchange', syncFromDeviceOrientation);

      if (
        typeof screen !== 'undefined' &&
        typeof screen.orientation?.removeEventListener === 'function'
      ) {
        screen.orientation.removeEventListener(
          'change',
          syncFromDeviceOrientation,
        );
      }
    };
  }, []);

  return orientation;
}
