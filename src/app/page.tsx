'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SettingsMenu } from '../components/settings-menu';
import {
  FONT_SIZE_STEP,
  MIN_FONT_SIZE,
  clampFontSize,
  cloneClockLayouts,
  cloneFontSizes,
  createDefaultClockLayouts,
  createDefaultFontSizes,
  deleteSizeProfile as removeSizeProfile,
  findMatchingProfileName,
  loadClockSettings,
  resolveFontSize,
  saveClockLayouts,
  saveFontSizes,
  saveSelectedProfileName,
  saveShowSeconds,
  saveSizeProfiles,
  upsertSizeProfile,
  type ClockLayout,
  type ClockLayouts,
  type ClockSizeProfile,
  type FontSizeMode,
  type FontSizes,
  type SecondsMode,
} from '../lib/clock-storage';
import { useFullscreen } from './use-fullscreen';
import { useScreenOrientation } from './use-screen-orientation';
import { useWakeLock } from './use-wake-lock';

const SETTINGS_TIMEOUT = 5000;
const ALERT_TIMEOUT = 5000;

export default function ClockPage() {
  const [time, setTime] = useState<Date | null>(null);
  const [fontSizes, setFontSizes] = useState<FontSizes>(() =>
    createDefaultFontSizes(),
  );
  const [clockLayouts, setClockLayouts] = useState<ClockLayouts>(() =>
    createDefaultClockLayouts(),
  );
  const [showSeconds, setShowSeconds] = useState(true);
  const [savedProfiles, setSavedProfiles] = useState<ClockSizeProfile[]>([]);
  const [selectedProfileName, setSelectedProfileName] = useState('');
  const [profileName, setProfileName] = useState('');
  const [pendingDeleteProfile, setPendingDeleteProfile] = useState<string | null>(
    null,
  );
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const settingsTimer = useRef<number | null>(null);
  const alertTimer = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsMenuRef = useRef<HTMLElement | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const pendingDeleteRef = useRef<string | null>(null);
  const restoreDeleteFocusRef = useRef(false);

  const updatePendingDelete = useCallback((name: string | null) => {
    pendingDeleteRef.current = name;
    setPendingDeleteProfile(name);
  }, []);

  const resetScrollPosition = useCallback(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, []);

  const clearStatusMessage = useCallback(() => {
    setStatusMessage(null);
    if (alertTimer.current !== null) {
      window.clearTimeout(alertTimer.current);
      alertTimer.current = null;
    }
  }, []);

  const showStatusMessage = useCallback((message: string) => {
    setStatusMessage(message);
    if (alertTimer.current !== null) {
      window.clearTimeout(alertTimer.current);
    }
    alertTimer.current = window.setTimeout(() => {
      setStatusMessage(null);
      alertTimer.current = null;
    }, ALERT_TIMEOUT);
  }, []);

  const clearSettingsTimer = useCallback(() => {
    if (settingsTimer.current !== null) {
      window.clearTimeout(settingsTimer.current);
      settingsTimer.current = null;
    }
  }, []);

  const hideSettings = useCallback(() => {
    restoreDeleteFocusRef.current = false;
    updatePendingDelete(null);
    setSettingsVisible(false);
    clearSettingsTimer();
  }, [clearSettingsTimer, updatePendingDelete]);

  const showSettings = useCallback(() => {
    setSettingsVisible(true);
    clearSettingsTimer();

    function scheduleAutoHide() {
      settingsTimer.current = window.setTimeout(() => {
        const activeElement = document.activeElement;
        const menu = settingsMenuRef.current;
        const shouldKeepOpen =
          pendingDeleteRef.current !== null ||
          (menu !== null &&
            activeElement instanceof HTMLElement &&
            menu.contains(activeElement) &&
            (activeElement.tagName === 'INPUT' ||
              activeElement.tagName === 'SELECT' ||
              activeElement.matches(':focus-visible')));

        if (shouldKeepOpen) {
          scheduleAutoHide();
          return;
        }

        setSettingsVisible(false);
        settingsTimer.current = null;
      }, SETTINGS_TIMEOUT);
    }

    scheduleAutoHide();
  }, [clearSettingsTimer]);

  const screenOrientation = useScreenOrientation();
  const clockLayout = clockLayouts[screenOrientation];

  const {
    isActive: isScreenAwake,
    isBusy: isScreenBusy,
    enable: enableWakeLock,
    disable: disableWakeLock,
    toggle: toggleWakeLock,
  } = useWakeLock({ onError: showStatusMessage });

  const { isFullscreen, toggleFullscreen } = useFullscreen({
    clockLayout,
    enableWakeLock,
    disableWakeLock,
    onError: showStatusMessage,
  });

  useEffect(() => {
    let tickTimer: number | null = null;

    function clearTickTimer() {
      if (tickTimer !== null) {
        window.clearTimeout(tickTimer);
        tickTimer = null;
      }
    }

    function scheduleNextTick() {
      clearTickTimer();
      const now = new Date();
      setTime(now);
      const delay = 1000 - now.getMilliseconds();
      tickTimer = window.setTimeout(scheduleNextTick, delay);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        scheduleNextTick();
      }
    }

    scheduleNextTick();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const loaded = loadClockSettings(window.localStorage);
    // Browser storage can only be read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFontSizes(loaded.fontSizes);
    setClockLayouts(loaded.clockLayouts);
    setShowSeconds(loaded.showSeconds);
    setSavedProfiles(loaded.savedProfiles);
    setSelectedProfileName(loaded.selectedProfileName);

    return () => {
      clearTickTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearSettingsTimer();
      if (alertTimer.current !== null) {
        window.clearTimeout(alertTimer.current);
        alertTimer.current = null;
      }
    };
  }, [clearSettingsTimer]);

  useEffect(() => {
    if (!settingsVisible) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (pendingDeleteRef.current !== null) {
          restoreDeleteFocusRef.current = true;
          updatePendingDelete(null);
          showSettings();
          return;
        }
        hideSettings();
        settingsButtonRef.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (
        settingsMenuRef.current?.contains(target) ||
        settingsButtonRef.current?.contains(target)
      ) {
        return;
      }
      hideSettings();
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [settingsVisible, hideSettings, showSettings, updatePendingDelete]);

  useEffect(() => {
    resetScrollPosition();
  }, [screenOrientation, resetScrollPosition]);

  useEffect(() => {
    if (pendingDeleteProfile === null && restoreDeleteFocusRef.current) {
      restoreDeleteFocusRef.current = false;
      deleteButtonRef.current?.focus();
    }
  }, [pendingDeleteProfile]);

  function toggleSettings() {
    if (settingsVisible) {
      hideSettings();
    } else {
      showSettings();
    }
  }

  function changeFontSize(amount: number) {
    updatePendingDelete(null);
    showSettings();
    const mode: FontSizeMode = isFullscreen ? 'fullscreen' : 'normal';
    const secondsMode: SecondsMode = showSeconds ? 'shown' : 'hidden';
    const currentSize = resolveFontSize(
      fontSizes,
      screenOrientation,
      clockLayout,
      mode,
      secondsMode,
    );
    const nextSize = clampFontSize(currentSize + amount);
    if (nextSize === currentSize) {
      return;
    }

    const nextFontSizes: FontSizes = {
      ...fontSizes,
      [screenOrientation]: {
        ...fontSizes[screenOrientation],
        [clockLayout]: {
          ...fontSizes[screenOrientation][clockLayout],
          [mode]: {
            ...fontSizes[screenOrientation][clockLayout][mode],
            [secondsMode]: nextSize,
          },
        },
      },
    };
    const nextSelected = findMatchingProfileName(
      savedProfiles,
      nextFontSizes,
      clockLayouts,
      showSeconds,
    );
    setFontSizes(nextFontSizes);
    setSelectedProfileName(nextSelected);
    saveSelectedProfileName(nextSelected);
    if (!saveFontSizes(nextFontSizes)) {
      showStatusMessage('Unable to save the clock font size.');
    }
  }

  function saveSizeProfile() {
    updatePendingDelete(null);
    showSettings();
    const name = profileName.trim();
    if (name === '') {
      showStatusMessage('Enter a name for the size profile.');
      return;
    }

    const nextProfiles = upsertSizeProfile(savedProfiles, name, fontSizes, {
      clockLayouts,
      showSeconds,
    });
    if (!saveSizeProfiles(nextProfiles)) {
      showStatusMessage('Unable to save the clock size profile.');
      return;
    }

    clearStatusMessage();
    setSavedProfiles(nextProfiles);
    setSelectedProfileName(name);
    saveSelectedProfileName(name);
    setProfileName('');
  }

  function applySizeProfile(profileNameToApply: string) {
    updatePendingDelete(null);
    showSettings();
    if (profileNameToApply === '') {
      setSelectedProfileName('');
      saveSelectedProfileName('');
      return;
    }

    const profile = savedProfiles.find(
      (savedProfile) => savedProfile.name === profileNameToApply,
    );
    if (!profile) {
      console.error(
        'The selected clock size profile was not found:',
        profileNameToApply,
      );
      showStatusMessage('The selected size profile is no longer available.');
      return;
    }

    const nextFontSizes = cloneFontSizes(profile.fontSizes);
    if (!saveFontSizes(nextFontSizes)) {
      showStatusMessage('Unable to apply the clock size profile.');
      return;
    }

    if (profile.clockLayouts !== undefined) {
      const nextLayouts = cloneClockLayouts(profile.clockLayouts);
      setClockLayouts(nextLayouts);
      saveClockLayouts(nextLayouts);
    }

    if (profile.showSeconds !== undefined) {
      setShowSeconds(profile.showSeconds);
      saveShowSeconds(profile.showSeconds);
    }

    clearStatusMessage();
    setFontSizes(nextFontSizes);
    setSelectedProfileName(profile.name);
    saveSelectedProfileName(profile.name);
    resetScrollPosition();
  }

  function requestDeleteSizeProfile(profileNameToDelete: string) {
    if (profileNameToDelete === '') {
      return;
    }

    showSettings();
    updatePendingDelete(profileNameToDelete);
  }

  function cancelDeleteSizeProfile() {
    restoreDeleteFocusRef.current = true;
    updatePendingDelete(null);
    showSettings();
  }

  function confirmDeleteSizeProfile() {
    const profileNameToDelete = pendingDeleteRef.current;
    restoreDeleteFocusRef.current = false;
    updatePendingDelete(null);
    showSettings();
    if (!profileNameToDelete) {
      return;
    }

    const nextProfiles = removeSizeProfile(savedProfiles, profileNameToDelete);
    if (!saveSizeProfiles(nextProfiles)) {
      showStatusMessage('Unable to delete the clock size profile.');
      return;
    }

    clearStatusMessage();
    const nextSelected = findMatchingProfileName(
      nextProfiles,
      fontSizes,
      clockLayouts,
      showSeconds,
    );
    setSavedProfiles(nextProfiles);
    setSelectedProfileName(nextSelected);
    saveSelectedProfileName(nextSelected);
  }

  function toggleSeconds() {
    showSettings();
    const nextShowSeconds = !showSeconds;
    const nextSelected = findMatchingProfileName(
      savedProfiles,
      fontSizes,
      clockLayouts,
      nextShowSeconds,
    );
    setShowSeconds(nextShowSeconds);
    setSelectedProfileName(nextSelected);
    saveSelectedProfileName(nextSelected);
    if (!saveShowSeconds(nextShowSeconds)) {
      showStatusMessage('Unable to save the seconds setting.');
    }
  }

  function selectClockLayout(nextLayout: ClockLayout) {
    showSettings();
    if (nextLayout === clockLayout) {
      return;
    }

    const nextLayouts: ClockLayouts = {
      ...clockLayouts,
      [screenOrientation]: nextLayout,
    };
    const nextSelected = findMatchingProfileName(
      savedProfiles,
      fontSizes,
      nextLayouts,
      showSeconds,
    );
    setClockLayouts(nextLayouts);
    setSelectedProfileName(nextSelected);
    saveSelectedProfileName(nextSelected);
    resetScrollPosition();
    if (!saveClockLayouts(nextLayouts)) {
      showStatusMessage('Unable to save the clock layout.');
    }
  }

  const hours = time ? String(time.getHours()).padStart(2, '0') : '--';
  const minutes = time ? String(time.getMinutes()).padStart(2, '0') : '--';
  const seconds = time ? String(time.getSeconds()).padStart(2, '0') : '--';
  const mode: FontSizeMode = isFullscreen ? 'fullscreen' : 'normal';
  const secondsMode: SecondsMode = showSeconds ? 'shown' : 'hidden';
  const fontSize = resolveFontSize(
    fontSizes,
    screenOrientation,
    clockLayout,
    mode,
    secondsMode,
  );
  const displayedTime = showSeconds
    ? `${hours}:${minutes}:${seconds}`
    : `${hours}:${minutes}`;

  return (
    <main ref={mainRef}>
      <button
        ref={settingsButtonRef}
        type="button"
        className="settings-button"
        onClick={toggleSettings}
        aria-label="Settings"
        aria-expanded={settingsVisible}
        aria-controls={settingsVisible ? 'clock-settings' : undefined}
      >
        <span aria-hidden="true">☰</span>
      </button>

      <div
        className={`clock${clockLayout === 'horizontal' ? ' horizontal' : ''}`}
        role="timer"
        data-ready={time !== null ? 'true' : 'false'}
        style={{ fontSize }}
        aria-label={`Current time ${displayedTime}`}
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
      </div>

      {settingsVisible && (
        <SettingsMenu
          menuRef={settingsMenuRef}
          deleteButtonRef={deleteButtonRef}
          fontSize={fontSize}
          minFontSize={MIN_FONT_SIZE}
          fontSizeStep={FONT_SIZE_STEP}
          clockLayout={clockLayout}
          showSeconds={showSeconds}
          savedProfiles={savedProfiles}
          selectedProfileName={selectedProfileName}
          profileName={profileName}
          pendingDeleteProfile={pendingDeleteProfile}
          isScreenAwake={isScreenAwake}
          isScreenBusy={isScreenBusy}
          isFullscreen={isFullscreen}
          onInteract={showSettings}
          onChangeFontSize={changeFontSize}
          onSelectLayout={selectClockLayout}
          onToggleSeconds={toggleSeconds}
          onSelectProfile={applySizeProfile}
          onRequestDeleteProfile={requestDeleteSizeProfile}
          onConfirmDeleteProfile={confirmDeleteSizeProfile}
          onCancelDeleteProfile={cancelDeleteSizeProfile}
          onProfileNameChange={setProfileName}
          onSaveProfile={saveSizeProfile}
          onToggleWakeLock={toggleWakeLock}
          onToggleFullscreen={toggleFullscreen}
        />
      )}

      {statusMessage !== null && (
        <div className="status-alert" role="alert">
          <span>{statusMessage}</span>
          <button
            type="button"
            className="status-alert-dismiss"
            onClick={clearStatusMessage}
            aria-label="Dismiss notification"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
    </main>
  );
}
