'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { ClockLayout, ClockSizeProfile } from '../lib/clock-storage';

type SettingsMenuProps = {
  menuRef: RefObject<HTMLElement | null>;
  deleteButtonRef: RefObject<HTMLButtonElement | null>;
  fontSize: number;
  minFontSize: number;
  fontSizeStep: number;
  clockLayout: ClockLayout;
  showSeconds: boolean;
  savedProfiles: ClockSizeProfile[];
  selectedProfileName: string;
  profileName: string;
  pendingDeleteProfile: string | null;
  isScreenAwake: boolean;
  isScreenBusy: boolean;
  isFullscreen: boolean;
  onInteract: () => void;
  onChangeFontSize: (amount: number) => void;
  onSelectLayout: (layout: ClockLayout) => void;
  onToggleSeconds: () => void;
  onSelectProfile: (name: string) => void;
  onRequestDeleteProfile: (name: string) => void;
  onConfirmDeleteProfile: () => void;
  onCancelDeleteProfile: () => void;
  onProfileNameChange: (name: string) => void;
  onSaveProfile: () => void;
  onToggleWakeLock: () => void;
  onToggleFullscreen: () => void;
};

export function SettingsMenu({
  menuRef,
  deleteButtonRef,
  fontSize,
  minFontSize,
  fontSizeStep,
  clockLayout,
  showSeconds,
  savedProfiles,
  selectedProfileName,
  profileName,
  pendingDeleteProfile,
  isScreenAwake,
  isScreenBusy,
  isFullscreen,
  onInteract,
  onChangeFontSize,
  onSelectLayout,
  onToggleSeconds,
  onSelectProfile,
  onRequestDeleteProfile,
  onConfirmDeleteProfile,
  onCancelDeleteProfile,
  onProfileNameChange,
  onSaveProfile,
  onToggleWakeLock,
  onToggleFullscreen,
}: SettingsMenuProps) {
  const cancelDeleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const isConfirmingDelete =
    pendingDeleteProfile !== null && pendingDeleteProfile === selectedProfileName;

  useEffect(() => {
    if (isConfirmingDelete) {
      cancelDeleteButtonRef.current?.focus();
    }
  }, [isConfirmingDelete]);
  return (
    <section
      id="clock-settings"
      ref={menuRef}
      className="settings-menu"
      aria-label="Clock settings"
      onFocusCapture={onInteract}
      onPointerDownCapture={onInteract}
    >
      <div className="font-setting">
        <span className="settings-label">FONT SIZE</span>
        <div className="font-controls">
          <button
            type="button"
            className="font-size-button"
            onClick={() => onChangeFontSize(-fontSizeStep)}
            disabled={fontSize <= minFontSize}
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
            onClick={() => onChangeFontSize(fontSizeStep)}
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
            onClick={() => onSelectLayout('stacked')}
            aria-label="Stacked clock layout"
            aria-pressed={clockLayout === 'stacked'}
          >
            STACKED
          </button>
          <button
            type="button"
            className="layout-tab"
            onClick={() => onSelectLayout('horizontal')}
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
        onClick={onToggleSeconds}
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
            onChange={(event) => onSelectProfile(event.currentTarget.value)}
            aria-label="Saved size profiles"
            disabled={savedProfiles.length === 0}
          >
            <option value="">Choose a profile</option>
            {savedProfiles.map((profile) => (
              <option key={profile.name} value={profile.name}>
                {profile.name}
              </option>
            ))}
          </select>
          <button
            ref={deleteButtonRef}
            type="button"
            className="profile-delete"
            onClick={() => onRequestDeleteProfile(selectedProfileName)}
            disabled={selectedProfileName === '' || isConfirmingDelete}
            aria-label="Delete size profile"
          >
            DELETE
          </button>
        </div>
        {isConfirmingDelete && (
          <div
            className="profile-confirm"
            role="group"
            aria-label={`Confirm deleting ${pendingDeleteProfile}`}
          >
            <p className="profile-confirm-text">
              Delete &ldquo;{pendingDeleteProfile}&rdquo;?
            </p>
            <div className="profile-confirm-actions">
              <button
                ref={cancelDeleteButtonRef}
                type="button"
                className="profile-confirm-cancel"
                aria-label="Cancel deleting size profile"
                onClick={onCancelDeleteProfile}
              >
                CANCEL
              </button>
              <button
                type="button"
                className="profile-confirm-delete"
                aria-label="Confirm deleting size profile"
                onClick={onConfirmDeleteProfile}
              >
                CONFIRM
              </button>
            </div>
          </div>
        )}
        <form
          className="profile-row"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveProfile();
          }}
        >
          <input
            id="profile-name"
            type="text"
            value={profileName}
            onChange={(event) => {
              onProfileNameChange(event.currentTarget.value);
              onInteract();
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
        onClick={() => {
          onInteract();
          onToggleWakeLock();
        }}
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
        onClick={() => {
          onInteract();
          void onToggleFullscreen();
        }}
        aria-label="Fullscreen"
        aria-pressed={isFullscreen}
      >
        <span>FULL SCREEN</span>
        <span className={`toggle-status ${isFullscreen ? 'on' : 'off'}`}>
          {isFullscreen ? 'ON' : 'OFF'}
        </span>
      </button>
    </section>
  );
}
