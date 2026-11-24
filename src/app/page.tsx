'use client';

import { useEffect, useRef, useState } from 'react';
import { useWakeLock } from './use-wake-lock';

const DEFAULT_FONT_SIZE = 160;
const SETTINGS_TIMEOUT = 5000;

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'portrait') => Promise<void>;
};

export default function ClockPage() {
  const [time, setTime] = useState<Date | null>(null);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const [settingsVisible, setSettingsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const settingsTimer = useRef<number | null>(null);
  const {
    isActive: isScreenAwake,
    isBusy: isScreenBusy,
    enable: enableWakeLock,
    disable: disableWakeLock,
    toggle: toggleWakeLock,
  } = useWakeLock();

  useEffect(() => {
    function updateTime() {
      setTime(new Date());
    }

    updateTime();
    const interval = window.setInterval(updateTime, 1000);
    settingsTimer.current = window.setTimeout(
      () => setSettingsVisible(false),
      SETTINGS_TIMEOUT,
    );

    try {
      const savedSize = window.localStorage.getItem('fontSize');
      if (savedSize !== null && savedSize.trim() !== '') {
        const parsedSize = Number(savedSize);
        if (Number.isFinite(parsedSize)) {
          // Browser storage can only be read after hydration.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setFontSize(parsedSize);
        } else {
          console.warn('Ignoring invalid saved clock font size:', savedSize);
        }
      }
    } catch (error) {
      console.error('Could not read the saved clock font size:', error);
    }

    return () => {
      window.clearInterval(interval);
      if (settingsTimer.current !== null) {
        window.clearTimeout(settingsTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleFullscreenChange() {
      const fullscreen = Boolean(document.fullscreenElement);
      setIsFullscreen(fullscreen);
      const orientation = screen.orientation as LockableOrientation | undefined;

      if (fullscreen && typeof orientation?.lock === 'function') {
        try {
          void orientation.lock('portrait').catch((error: unknown) => {
            console.warn('Could not lock screen orientation:', error);
          });
        } catch (error) {
          console.warn('Could not lock screen orientation:', error);
        }
      } else if (!fullscreen) {
        if (typeof orientation?.unlock === 'function') {
          try {
            orientation.unlock();
          } catch (error) {
            console.warn('Could not unlock screen orientation:', error);
          }
        }
        void disableWakeLock();
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [disableWakeLock]);

  function showSettings() {
    setSettingsVisible(true);
    if (settingsTimer.current !== null) {
      window.clearTimeout(settingsTimer.current);
    }
    settingsTimer.current = window.setTimeout(
      () => setSettingsVisible(false),
      SETTINGS_TIMEOUT,
    );
  }

  function changeFontSize(amount: number) {
    showSettings();
    const nextSize = fontSize + amount;
    setFontSize(nextSize);
    try {
      window.localStorage.setItem('fontSize', String(nextSize));
    } catch (error) {
      console.error('Could not save the clock font size:', error);
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
        if (document.fullscreenElement) {
          await enableWakeLock();
        }
      }
    } catch (error) {
      console.error('Could not change fullscreen mode:', error);
      window.alert('Unable to change fullscreen mode.');
    }
  }

  const hours = time ? String(time.getHours()).padStart(2, '0') : '--';
  const minutes = time ? String(time.getMinutes()).padStart(2, '0') : '--';
  const seconds = time ? String(time.getSeconds()).padStart(2, '0') : '--';

  return (
    <main>
      <button
        type="button"
        className="clock"
        style={{ fontSize }}
        onClick={showSettings}
        aria-label={`Current time ${hours}:${minutes}:${seconds}. Show settings`}
      >
        <span>{hours}</span>
        <span>{minutes}</span>
        <span>{seconds}</span>
      </button>

      {settingsVisible && (
        <>
          <div className="font-controls">
            <button type="button" onClick={() => changeFontSize(4)} aria-label="Increase font size">
              +
            </button>
            <button type="button" onClick={() => changeFontSize(-4)} aria-label="Decrease font size">
              -
            </button>
          </div>
          <button
            type="button"
            className="screen-toggle"
            onClick={toggleWakeLock}
            aria-label="Keep screen awake"
            aria-pressed={isScreenAwake}
            disabled={isScreenBusy}
          >
            <span>SCREEN</span>
            <span className={`toggle-status ${isScreenAwake ? 'on' : 'off'}`}>
              {isScreenAwake ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            type="button"
            className="fullscreen-toggle"
            onClick={toggleFullscreen}
            aria-label="Fullscreen"
            aria-pressed={isFullscreen}
          >
            <span>FULL SCREEN</span>
            <span className={`toggle-status ${isFullscreen ? 'on' : 'off'}`}>
              {isFullscreen ? 'ON' : 'OFF'}
            </span>
          </button>
        </>
      )}
    </main>
  );
}
