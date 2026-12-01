'use client';

import { useEffect, useRef, useState } from 'react';
import { useWakeLock } from './use-wake-lock';

const DEFAULT_FONT_SIZE = 160;
const SETTINGS_TIMEOUT = 5000;

type ClockLayout = 'stacked' | 'horizontal';
type FontSizeMode = 'normal' | 'fullscreen';
type SecondsMode = 'shown' | 'hidden';
type FontSizes = Record<
  ClockLayout,
  Record<FontSizeMode, Record<SecondsMode, number>>
>;
type ClockSizeProfile = {
  name: string;
  fontSizes: FontSizes;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'portrait') => Promise<void>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSecondsFontSizes(
  value: unknown,
): value is Record<SecondsMode, number> {
  return (
    isRecord(value) &&
    typeof value.shown === 'number' &&
    Number.isFinite(value.shown) &&
    typeof value.hidden === 'number' &&
    Number.isFinite(value.hidden)
  );
}

function isModeFontSizes(
  value: unknown,
): value is Record<FontSizeMode, Record<SecondsMode, number>> {
  return (
    isRecord(value) &&
    isSecondsFontSizes(value.normal) &&
    isSecondsFontSizes(value.fullscreen)
  );
}

function isFontSizes(value: unknown): value is FontSizes {
  return (
    isRecord(value) &&
    isModeFontSizes(value.stacked) &&
    isModeFontSizes(value.horizontal)
  );
}

function isClockSizeProfile(value: unknown): value is ClockSizeProfile {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    value.name.trim() !== '' &&
    isFontSizes(value.fontSizes)
  );
}

function readSavedFontSizes(value: string | null): FontSizes | undefined {
  if (value === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (isFontSizes(parsed)) {
      return parsed;
    }

    console.warn('Ignoring invalid saved clock font sizes.');
  } catch (error) {
    console.error('Could not parse saved clock font sizes:', error);
  }

  return undefined;
}

function readSavedProfiles(value: string | null): ClockSizeProfile[] | undefined {
  if (value === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      const profiles = parsed.filter(isClockSizeProfile);
      if (profiles.length !== parsed.length) {
        console.warn('Ignoring invalid saved clock size profiles.');
      }
      return profiles;
    }

    console.warn('Ignoring invalid saved clock size profiles.');
  } catch (error) {
    console.error('Could not parse saved clock size profiles:', error);
  }

  return undefined;
}

function readSavedFontSize(value: string | null, storageKey: string) {
  if (value === null || value.trim() === '') {
    return undefined;
  }

  const parsedSize = Number(value);
  if (Number.isFinite(parsedSize)) {
    return parsedSize;
  }

  console.warn(`Ignoring invalid saved clock font size for ${storageKey}:`, value);
  return undefined;
}

function readDisplayModeFontSizes(
  layout: ClockLayout,
  mode: FontSizeMode,
  fallbackSize: number,
): Record<SecondsMode, number> {
  const legacyModeSize =
    readSavedFontSize(
      window.localStorage.getItem(`fontSize:${layout}:${mode}`),
      `fontSize:${layout}:${mode}`,
    ) ?? fallbackSize;

  return {
    shown:
      readSavedFontSize(
        window.localStorage.getItem(`fontSize:${layout}:${mode}:shown`),
        `fontSize:${layout}:${mode}:shown`,
      ) ?? legacyModeSize,
    hidden:
      readSavedFontSize(
        window.localStorage.getItem(`fontSize:${layout}:${mode}:hidden`),
        `fontSize:${layout}:${mode}:hidden`,
      ) ?? legacyModeSize,
  };
}

function readLayoutFontSizes(
  layout: ClockLayout,
  fallbackSize: number,
): Record<FontSizeMode, Record<SecondsMode, number>> {
  const legacyLayoutSize =
    readSavedFontSize(
      window.localStorage.getItem(`fontSize:${layout}`),
      `fontSize:${layout}`,
    ) ?? fallbackSize;

  return {
    normal: readDisplayModeFontSizes(layout, 'normal', legacyLayoutSize),
    fullscreen: readDisplayModeFontSizes(layout, 'fullscreen', legacyLayoutSize),
  };
}

export default function ClockPage() {
  const [time, setTime] = useState<Date | null>(null);
  const [fontSizes, setFontSizes] = useState<FontSizes>({
    stacked: {
      normal: { shown: DEFAULT_FONT_SIZE, hidden: DEFAULT_FONT_SIZE },
      fullscreen: { shown: DEFAULT_FONT_SIZE, hidden: DEFAULT_FONT_SIZE },
    },
    horizontal: {
      normal: { shown: DEFAULT_FONT_SIZE, hidden: DEFAULT_FONT_SIZE },
      fullscreen: { shown: DEFAULT_FONT_SIZE, hidden: DEFAULT_FONT_SIZE },
    },
  });
  const [clockLayout, setClockLayout] = useState<ClockLayout>('stacked');
  const [showSeconds, setShowSeconds] = useState(true);
  const [savedProfiles, setSavedProfiles] = useState<ClockSizeProfile[]>([]);
  const [selectedProfileName, setSelectedProfileName] = useState('');
  const [profileName, setProfileName] = useState('');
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
      const legacyFontSize =
        readSavedFontSize(window.localStorage.getItem('fontSize'), 'fontSize') ??
        DEFAULT_FONT_SIZE;
      const savedFontSizes = readSavedFontSizes(
        window.localStorage.getItem('clockFontSizes'),
      );

      // Browser storage can only be read after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFontSizes(
        savedFontSizes ?? {
          stacked: readLayoutFontSizes('stacked', legacyFontSize),
          horizontal: readLayoutFontSizes('horizontal', legacyFontSize),
        },
      );

      const savedLayout = window.localStorage.getItem('clockLayout');
      if (savedLayout === 'stacked' || savedLayout === 'horizontal') {
        setClockLayout(savedLayout);
      } else if (savedLayout !== null) {
        console.warn('Ignoring invalid saved clock layout:', savedLayout);
      }

      const savedSecondsSetting = window.localStorage.getItem('showSeconds');
      if (savedSecondsSetting === 'true' || savedSecondsSetting === 'false') {
        setShowSeconds(savedSecondsSetting === 'true');
      } else if (savedSecondsSetting !== null) {
        console.warn('Ignoring invalid saved seconds setting:', savedSecondsSetting);
      }

      const savedProfiles = readSavedProfiles(
        window.localStorage.getItem('clockSizeProfiles'),
      );
      if (savedProfiles !== undefined) {
        setSavedProfiles(savedProfiles);
      }
    } catch (error) {
      console.error('Could not read the saved clock settings:', error);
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
    settingsTimer.current = window.setTimeout(() => {
      if (document.activeElement?.id === 'profile-name') {
        showSettings();
        return;
      }
      setSettingsVisible(false);
    }, SETTINGS_TIMEOUT);
  }

  function toggleSettings() {
    if (settingsVisible) {
      setSettingsVisible(false);
      if (settingsTimer.current !== null) {
        window.clearTimeout(settingsTimer.current);
        settingsTimer.current = null;
      }
    } else {
      showSettings();
    }
  }

  function changeFontSize(amount: number) {
    showSettings();
    const mode: FontSizeMode = isFullscreen ? 'fullscreen' : 'normal';
    const secondsMode: SecondsMode = showSeconds ? 'shown' : 'hidden';
    const nextSize = fontSizes[clockLayout][mode][secondsMode] + amount;
    const nextFontSizes: FontSizes = {
      ...fontSizes,
      [clockLayout]: {
        ...fontSizes[clockLayout],
        [mode]: {
          ...fontSizes[clockLayout][mode],
          [secondsMode]: nextSize,
        },
      },
    };
    setFontSizes(nextFontSizes);
    try {
      window.localStorage.setItem('clockFontSizes', JSON.stringify(nextFontSizes));
    } catch (error) {
      console.error('Could not save the clock font size:', error);
    }
  }

  function saveSizeProfile() {
    showSettings();
    const name = profileName.trim();
    if (name === '') {
      window.alert('Enter a name for the size profile.');
      return;
    }

    const nextProfiles = [
      { name, fontSizes },
      ...savedProfiles.filter(
        (profile) => profile.name.toLowerCase() !== name.toLowerCase(),
      ),
    ];

    try {
      window.localStorage.setItem('clockSizeProfiles', JSON.stringify(nextProfiles));
    } catch (error) {
      console.error('Could not save the clock size profile:', error);
      window.alert('Unable to save the clock size profile.');
      return;
    }

    setSavedProfiles(nextProfiles);
    setSelectedProfileName(name);
    setProfileName('');
  }

  function applySizeProfile(profileNameToApply: string) {
    showSettings();
    const profile = savedProfiles.find(
      (savedProfile) => savedProfile.name === profileNameToApply,
    );
    if (!profile) {
      console.error('The selected clock size profile was not found:', profileNameToApply);
      window.alert('The selected size profile is no longer available.');
      return;
    }

    try {
      window.localStorage.setItem(
        'clockFontSizes',
        JSON.stringify(profile.fontSizes),
      );
    } catch (error) {
      console.error('Could not apply the clock size profile:', error);
      window.alert('Unable to apply the clock size profile.');
      return;
    }

    setFontSizes(profile.fontSizes);
    setSelectedProfileName(profile.name);
  }

  function toggleSeconds() {
    showSettings();
    const nextShowSeconds = !showSeconds;
    setShowSeconds(nextShowSeconds);
    try {
      window.localStorage.setItem('showSeconds', String(nextShowSeconds));
    } catch (error) {
      console.error('Could not save the seconds setting:', error);
    }
  }

  function selectClockLayout(nextLayout: ClockLayout) {
    showSettings();
    if (nextLayout === clockLayout) {
      return;
    }

    setClockLayout(nextLayout);
    try {
      window.localStorage.setItem('clockLayout', nextLayout);
    } catch (error) {
      console.error('Could not save the clock layout:', error);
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
  const mode: FontSizeMode = isFullscreen ? 'fullscreen' : 'normal';
  const secondsMode: SecondsMode = showSeconds ? 'shown' : 'hidden';
  const fontSize = fontSizes[clockLayout][mode][secondsMode];
  const displayedTime = showSeconds ? `${hours}:${minutes}:${seconds}` : `${hours}:${minutes}`;

  return (
    <main>
      <button
        type="button"
        className="settings-button"
        onClick={toggleSettings}
        aria-label="Settings"
        aria-expanded={settingsVisible}
        aria-controls="clock-settings"
      >
        <span aria-hidden="true">☰</span>
      </button>

      <button
        type="button"
        className={`clock${clockLayout === 'horizontal' ? ' horizontal' : ''}`}
        style={{ fontSize }}
        onClick={showSettings}
        aria-label={`Current time ${displayedTime}. Show settings`}
      >
        <span>{hours}</span>
        {clockLayout === 'horizontal' && (
          <span className="clock-separator" aria-hidden="true">
            :
          </span>
        )}
        <span>{minutes}</span>
        {showSeconds && (
          <>
            {clockLayout === 'horizontal' && (
              <span className="clock-separator" aria-hidden="true">
                :
              </span>
            )}
            <span>{seconds}</span>
          </>
        )}
      </button>

      {settingsVisible && (
        <section id="clock-settings" className="settings-menu" aria-label="Clock settings">
          <div className="font-setting">
            <span className="settings-label">FONT SIZE</span>
            <div className="font-controls">
              <button
                type="button"
                className="font-size-button"
                onClick={() => changeFontSize(-4)}
                aria-label="Decrease font size"
              >
                <span aria-hidden="true">−</span>
              </button>
              <output className="font-size-value" aria-label="Current font size">
                {fontSize}px
              </output>
              <button
                type="button"
                className="font-size-button"
                onClick={() => changeFontSize(4)}
                aria-label="Increase font size"
              >
                <span aria-hidden="true">+</span>
              </button>
            </div>
          </div>
          <div className="layout-setting">
            <span className="settings-label">LAYOUT</span>
            <div className="layout-tabs" role="group" aria-label="Clock layout">
              <button
                type="button"
                className="layout-tab"
                onClick={() => selectClockLayout('stacked')}
                aria-label="Stacked clock layout"
                aria-pressed={clockLayout === 'stacked'}
              >
                STACKED
              </button>
              <button
                type="button"
                className="layout-tab"
                onClick={() => selectClockLayout('horizontal')}
                aria-label="Horizontal clock layout"
                aria-pressed={clockLayout === 'horizontal'}
              >
                HORIZONTAL
              </button>
            </div>
          </div>
          <button
            type="button"
            className="seconds-toggle"
            onClick={toggleSeconds}
            aria-label="Show seconds"
            aria-pressed={showSeconds}
          >
            <span>SECONDS</span>
            <span className={`toggle-status ${showSeconds ? 'on' : 'off'}`}>
              {showSeconds ? 'ON' : 'OFF'}
            </span>
          </button>
          <div className="profile-setting">
            <span className="settings-label">SIZE PROFILES</span>
            <div className="profile-row">
              <select
                value={selectedProfileName}
                onChange={(event) => {
                  const selectedName = event.currentTarget.value;
                  if (selectedName === '') {
                    setSelectedProfileName('');
                  } else {
                    applySizeProfile(selectedName);
                  }
                }}
                aria-label="Saved size profiles"
                disabled={savedProfiles.length === 0}
              >
                <option value="">Choose a profile</option>
                {savedProfiles.map((profile, index) => (
                  <option key={`${profile.name}-${index}`} value={profile.name}>
                    {profile.name}
                  </option>
                ))}
              </select>
            </div>
            <form
              className="profile-row"
              onSubmit={(event) => {
                event.preventDefault();
                saveSizeProfile();
              }}
            >
              <input
                id="profile-name"
                type="text"
                value={profileName}
                onFocus={showSettings}
                onBlur={showSettings}
                onChange={(event) => {
                  setProfileName(event.currentTarget.value);
                  showSettings();
                }}
                aria-label="Profile name"
                placeholder="Profile name"
                maxLength={40}
              />
              <button
                type="submit"
                className="profile-action"
                disabled={profileName.trim() === ''}
                aria-label="Save size profile"
              >
                SAVE
              </button>
            </form>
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
        </section>
      )}
    </main>
  );
}
