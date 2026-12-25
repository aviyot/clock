'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type UseWakeLockOptions = {
  onError?: (message: string) => void;
};

export function useWakeLock({ onError }: UseWakeLockOptions = {}) {
  const [isActive, setIsActive] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const wantedRef = useRef(false);
  const requestingRef = useRef(false);
  const releasingRef = useRef(false);
  const mountedRef = useRef(true);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const acquire = useCallback(async function acquire() {
    if (
      !mountedRef.current ||
      !wantedRef.current ||
      document.visibilityState !== 'visible' ||
      requestingRef.current ||
      releasingRef.current ||
      sentinelRef.current
    ) {
      return;
    }

    if (!navigator.wakeLock) {
      wantedRef.current = false;
      onErrorRef.current?.('Screen wake lock is not supported in this browser.');
      return;
    }

    requestingRef.current = true;
    setIsBusy(true);
    let retryWhenVisible = false;

    try {
      const sentinel = await navigator.wakeLock.request('screen');

      if (
        !mountedRef.current ||
        !wantedRef.current ||
        document.visibilityState !== 'visible'
      ) {
        await sentinel.release();
        retryWhenVisible = wantedRef.current;
        return;
      }

      sentinelRef.current = sentinel;
      setIsActive(true);
      sentinel.addEventListener('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setIsActive(false);
          if (document.visibilityState === 'visible' && !releasingRef.current) {
            wantedRef.current = false;
          }
        }
      });
    } catch (error) {
      console.error('Could not keep the screen awake:', error);
      if (
        mountedRef.current &&
        wantedRef.current &&
        document.visibilityState === 'visible'
      ) {
        wantedRef.current = false;
        onErrorRef.current?.('Unable to keep the screen awake.');
      } else {
        retryWhenVisible = mountedRef.current && wantedRef.current;
      }
    } finally {
      requestingRef.current = false;
      if (mountedRef.current) {
        setIsBusy(false);
      }
      if (
        mountedRef.current &&
        retryWhenVisible &&
        wantedRef.current &&
        document.visibilityState === 'visible'
      ) {
        void acquire();
      }
    }
  }, []);

  const disable = useCallback(async () => {
    wantedRef.current = false;
    const sentinel = sentinelRef.current;

    if (!sentinel || releasingRef.current) {
      return;
    }

    releasingRef.current = true;
    setIsBusy(true);
    try {
      await sentinel.release();
      if (sentinelRef.current === sentinel) {
        sentinelRef.current = null;
        setIsActive(false);
      }
    } catch (error) {
      console.error('Could not release the screen wake lock:', error);
      if (mountedRef.current) {
        wantedRef.current = true;
        onErrorRef.current?.('Unable to release the screen wake lock.');
      }
    } finally {
      releasingRef.current = false;
      if (mountedRef.current) {
        setIsBusy(false);
        if (wantedRef.current && document.visibilityState === 'visible') {
          void acquire();
        }
      }
    }
  }, [acquire]);

  const enable = useCallback(async (): Promise<boolean> => {
    if (!wantedRef.current) {
      wantedRef.current = true;
      await acquire();
      return true;
    }
    return false;
  }, [acquire]);

  const toggle = useCallback(() => {
    if (wantedRef.current) {
      void disable();
    } else {
      void enable();
    }
  }, [disable, enable]);

  useEffect(() => {
    mountedRef.current = true;
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible' && wantedRef.current) {
        if (sentinelRef.current?.released) {
          sentinelRef.current = null;
          setIsActive(false);
        }
        void acquire();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      mountedRef.current = false;
      wantedRef.current = false;
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      if (sentinel && !sentinel.released && !releasingRef.current) {
        void sentinel.release().catch((error: unknown) => {
          console.error('Could not release the screen wake lock:', error);
        });
      }
    };
  }, [acquire]);

  return { isActive, isBusy, enable, disable, toggle };
}
