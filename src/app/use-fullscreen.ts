'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClockLayout } from '../lib/clock-storage';

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'portrait' | 'landscape') => Promise<void>;
};

type UseFullscreenOptions = {
  clockLayout: ClockLayout;
  enableWakeLock: () => Promise<boolean>;
  disableWakeLock: () => Promise<void>;
  onError: (message: string) => void;
};

function lockOrientationForLayout(layout: ClockLayout) {
  const orientation = screen.orientation as LockableOrientation | undefined;
  if (typeof orientation?.lock !== 'function') {
    return;
  }

  const target = layout === 'horizontal' ? 'landscape' : 'portrait';
  try {
    void orientation.lock(target).catch((error: unknown) => {
      console.warn('Could not lock screen orientation:', error);
    });
  } catch (error) {
    console.warn('Could not lock screen orientation:', error);
  }
}

function unlockOrientation() {
  const orientation = screen.orientation as LockableOrientation | undefined;
  if (typeof orientation?.unlock !== 'function') {
    return;
  }

  try {
    orientation.unlock();
  } catch (error) {
    console.warn('Could not unlock screen orientation:', error);
  }
}

export function useFullscreen({
  clockLayout,
  enableWakeLock,
  disableWakeLock,
  onError,
}: UseFullscreenOptions) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wakeLockEnabledByFullscreenRef = useRef(false);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    function handleFullscreenChange() {
      const fullscreen = Boolean(document.fullscreenElement);
      setIsFullscreen(fullscreen);

      if (!fullscreen) {
        unlockOrientation();
        if (wakeLockEnabledByFullscreenRef.current) {
          wakeLockEnabledByFullscreenRef.current = false;
          void disableWakeLock();
        }
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [disableWakeLock]);

  useEffect(() => {
    if (isFullscreen) {
      lockOrientationForLayout(clockLayout);
    }
  }, [isFullscreen, clockLayout]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }

      if (
        typeof document.documentElement.requestFullscreen !== 'function' ||
        document.fullscreenEnabled === false
      ) {
        onErrorRef.current('Fullscreen mode is not supported in this browser.');
        return;
      }

      await document.documentElement.requestFullscreen();
      if (document.fullscreenElement) {
        const enabledByFullscreen = await enableWakeLock();
        if (enabledByFullscreen) {
          wakeLockEnabledByFullscreenRef.current = true;
        }
      }
    } catch (error) {
      console.error('Could not change fullscreen mode:', error);
      onErrorRef.current('Unable to change fullscreen mode.');
    }
  }, [enableWakeLock]);

  return { isFullscreen, toggleFullscreen };
}
