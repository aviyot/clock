export const DEFAULT_FONT_SIZE = 160;
export const MIN_FONT_SIZE = 16;
export const FONT_SIZE_STEP = 4;

export type ScreenOrientationMode = 'portrait' | 'landscape';
export type ClockLayout = 'stacked' | 'horizontal';
export type ClockLayouts = Record<ScreenOrientationMode, ClockLayout>;
export type FontSizeMode = 'normal' | 'fullscreen';
export type SecondsMode = 'shown' | 'hidden';
export type SecondsFontSizes = Partial<Record<SecondsMode, number>>;
export type LayoutFontSizes = Record<
  ClockLayout,
  Record<FontSizeMode, SecondsFontSizes>
>;
export type FontSizes = Record<ScreenOrientationMode, LayoutFontSizes>;
export type ClockSizeProfile = {
  name: string;
  fontSizes: FontSizes;
  clockLayouts?: ClockLayouts;
  showSeconds?: boolean;
};
export type ClockSettingsState = {
  fontSizes: FontSizes;
  clockLayouts: ClockLayouts;
  showSeconds: boolean;
  savedProfiles: ClockSizeProfile[];
  selectedProfileName: string;
};

export type StorageReader = Pick<Storage, 'getItem'>;
export type StorageWriter = Pick<Storage, 'setItem'>;

const ORIENTATIONS: ScreenOrientationMode[] = ['portrait', 'landscape'];
const LAYOUTS: ClockLayout[] = ['stacked', 'horizontal'];
const FONT_SIZE_MODES: FontSizeMode[] = ['normal', 'fullscreen'];
const SECONDS_MODES: SecondsMode[] = ['shown', 'hidden'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isClockLayout(value: unknown): value is ClockLayout {
  return value === 'stacked' || value === 'horizontal';
}

function isClockLayouts(value: unknown): value is ClockLayouts {
  return (
    isRecord(value) &&
    isClockLayout(value.portrait) &&
    isClockLayout(value.landscape)
  );
}

export function clampFontSize(size: number): number {
  return Math.max(MIN_FONT_SIZE, size);
}

export function createDefaultClockLayouts(
  fallbackLayout: ClockLayout = 'stacked',
): ClockLayouts {
  return {
    portrait: fallbackLayout,
    landscape: fallbackLayout,
  };
}

export function cloneClockLayouts(layouts: ClockLayouts): ClockLayouts {
  return {
    portrait: layouts.portrait,
    landscape: layouts.landscape,
  };
}

export function areClockLayoutsEqual(a: ClockLayouts, b: ClockLayouts): boolean {
  return a.portrait === b.portrait && a.landscape === b.landscape;
}

function createDefaultSecondsFontSizes(fallbackSize?: number): SecondsFontSizes {
  if (fallbackSize === undefined) {
    return {};
  }
  const safeSize = clampFontSize(fallbackSize);
  return { shown: safeSize, hidden: safeSize };
}

function createDefaultLayoutFontSizes(fallbackSize?: number): LayoutFontSizes {
  return {
    stacked: {
      normal: createDefaultSecondsFontSizes(fallbackSize),
      fullscreen: createDefaultSecondsFontSizes(fallbackSize),
    },
    horizontal: {
      normal: createDefaultSecondsFontSizes(fallbackSize),
      fullscreen: createDefaultSecondsFontSizes(fallbackSize),
    },
  };
}

export function createDefaultFontSizes(fallbackSize?: number): FontSizes {
  return {
    portrait: createDefaultLayoutFontSizes(fallbackSize),
    landscape: createDefaultLayoutFontSizes(fallbackSize),
  };
}

function cloneSecondsFontSizes(sizes: SecondsFontSizes): SecondsFontSizes {
  const cloned: SecondsFontSizes = {};
  if (sizes.shown !== undefined) {
    cloned.shown = clampFontSize(sizes.shown);
  }
  if (sizes.hidden !== undefined) {
    cloned.hidden = clampFontSize(sizes.hidden);
  }
  return cloned;
}

function cloneLayoutFontSizes(fontSizes: LayoutFontSizes): LayoutFontSizes {
  return {
    stacked: {
      normal: cloneSecondsFontSizes(fontSizes.stacked.normal),
      fullscreen: cloneSecondsFontSizes(fontSizes.stacked.fullscreen),
    },
    horizontal: {
      normal: cloneSecondsFontSizes(fontSizes.horizontal.normal),
      fullscreen: cloneSecondsFontSizes(fontSizes.horizontal.fullscreen),
    },
  };
}

export function cloneFontSizes(fontSizes: FontSizes): FontSizes {
  return {
    portrait: cloneLayoutFontSizes(fontSizes.portrait),
    landscape: cloneLayoutFontSizes(fontSizes.landscape),
  };
}

export function resolveFontSize(
  fontSizes: FontSizes,
  orientation: ScreenOrientationMode,
  layout: ClockLayout,
  mode: FontSizeMode,
  secondsMode: SecondsMode,
): number {
  const layoutSizes = fontSizes[orientation][layout];
  const otherSeconds: SecondsMode = secondsMode === 'shown' ? 'hidden' : 'shown';
  const otherMode: FontSizeMode = mode === 'normal' ? 'fullscreen' : 'normal';

  return (
    layoutSizes[mode][secondsMode] ??
    layoutSizes[mode][otherSeconds] ??
    layoutSizes[otherMode][secondsMode] ??
    layoutSizes[otherMode][otherSeconds] ??
    DEFAULT_FONT_SIZE
  );
}

export function areFontSizesEqual(a: FontSizes, b: FontSizes): boolean {
  for (const orientation of ORIENTATIONS) {
    for (const layout of LAYOUTS) {
      for (const mode of FONT_SIZE_MODES) {
        for (const secondsMode of SECONDS_MODES) {
          if (
            resolveFontSize(a, orientation, layout, mode, secondsMode) !==
            resolveFontSize(b, orientation, layout, mode, secondsMode)
          ) {
            return false;
          }
        }
      }
    }
  }
  return true;
}

export function doesProfileMatchSettings(
  profile: ClockSizeProfile,
  settings: {
    fontSizes: FontSizes;
    clockLayouts: ClockLayouts;
    showSeconds: boolean;
  },
): boolean {
  return (
    areFontSizesEqual(profile.fontSizes, settings.fontSizes) &&
    (profile.clockLayouts === undefined ||
      areClockLayoutsEqual(profile.clockLayouts, settings.clockLayouts)) &&
    (profile.showSeconds === undefined ||
      profile.showSeconds === settings.showSeconds)
  );
}

export function findMatchingProfileName(
  profiles: ClockSizeProfile[],
  fontSizes: FontSizes,
  clockLayouts?: ClockLayouts,
  showSeconds?: boolean,
): string {
  const match = profiles.find((profile) => {
    if (clockLayouts !== undefined && showSeconds !== undefined) {
      return doesProfileMatchSettings(profile, {
        fontSizes,
        clockLayouts,
        showSeconds,
      });
    }
    return areFontSizesEqual(profile.fontSizes, fontSizes);
  });
  return match?.name ?? '';
}

export function findProfileByName(
  profiles: ClockSizeProfile[],
  rawName: string,
): ClockSizeProfile | undefined {
  const normalizedName = rawName.trim().toLowerCase();
  if (normalizedName === '') {
    return undefined;
  }
  return profiles.find(
    (profile) => profile.name.toLowerCase() === normalizedName,
  );
}

export function upsertSizeProfile(
  profiles: ClockSizeProfile[],
  rawName: string,
  fontSizes: FontSizes,
  options?: { clockLayouts?: ClockLayouts; showSeconds?: boolean },
): ClockSizeProfile[] {
  const name = rawName.trim();
  const normalizedName = name.toLowerCase();
  const nextProfile: ClockSizeProfile = {
    name,
    fontSizes: cloneFontSizes(fontSizes),
    ...(options?.clockLayouts !== undefined
      ? { clockLayouts: cloneClockLayouts(options.clockLayouts) }
      : {}),
    ...(options?.showSeconds !== undefined
      ? { showSeconds: options.showSeconds }
      : {}),
  };
  return [
    nextProfile,
    ...profiles.filter((profile) => profile.name.toLowerCase() !== normalizedName),
  ];
}

export function deleteSizeProfile(
  profiles: ClockSizeProfile[],
  name: string,
): ClockSizeProfile[] {
  return profiles.filter((profile) => profile.name !== name);
}

function isSecondsFontSizes(value: unknown): value is SecondsFontSizes {
  if (!isRecord(value)) {
    return false;
  }
  if ('shown' in value && value.shown !== undefined && !isPositiveFiniteNumber(value.shown)) {
    return false;
  }
  if ('hidden' in value && value.hidden !== undefined && !isPositiveFiniteNumber(value.hidden)) {
    return false;
  }
  return true;
}

function isModeFontSizes(
  value: unknown,
): value is Record<FontSizeMode, SecondsFontSizes> {
  return (
    isRecord(value) &&
    isSecondsFontSizes(value.normal) &&
    isSecondsFontSizes(value.fullscreen)
  );
}

function isLayoutFontSizes(value: unknown): value is LayoutFontSizes {
  return (
    isRecord(value) &&
    isModeFontSizes(value.stacked) &&
    isModeFontSizes(value.horizontal)
  );
}

export function isFontSizes(value: unknown): value is FontSizes {
  return (
    isRecord(value) &&
    isLayoutFontSizes(value.portrait) &&
    isLayoutFontSizes(value.landscape)
  );
}

function normalizeFontSizes(value: unknown): FontSizes | undefined {
  if (isFontSizes(value)) {
    return cloneFontSizes(value);
  }

  if (isLayoutFontSizes(value)) {
    return {
      portrait: cloneLayoutFontSizes(value),
      landscape: cloneLayoutFontSizes(value),
    };
  }

  return undefined;
}

export function readSavedFontSize(
  value: string | null,
  storageKey: string,
): number | undefined {
  if (value === null || value.trim() === '') {
    return undefined;
  }

  const parsedSize = Number(value);
  if (Number.isFinite(parsedSize) && parsedSize > 0) {
    return clampFontSize(parsedSize);
  }

  console.warn(`Ignoring invalid saved clock font size for ${storageKey}:`, value);
  return undefined;
}

export function readSavedFontSizes(value: string | null): FontSizes | undefined {
  if (value === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    const normalized = normalizeFontSizes(parsed);
    if (normalized) {
      return normalized;
    }

    console.warn('Ignoring invalid saved clock font sizes.');
  } catch (error) {
    console.error('Could not parse saved clock font sizes:', error);
  }

  return undefined;
}

export function readSavedClockLayouts(
  value: string | null,
): ClockLayouts | undefined {
  if (value === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (isClockLayouts(parsed)) {
      return cloneClockLayouts(parsed);
    }

    console.warn('Ignoring invalid saved clock layouts.');
  } catch (error) {
    console.error('Could not parse saved clock layouts:', error);
  }

  return undefined;
}

export function readSavedProfiles(
  value: string | null,
): ClockSizeProfile[] | undefined {
  if (value === null) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      const seen = new Set<string>();
      const profiles: ClockSizeProfile[] = [];
      let ignoredCount = 0;

      for (const item of parsed) {
        if (
          !isRecord(item) ||
          typeof item.name !== 'string' ||
          item.name.trim() === ''
        ) {
          ignoredCount += 1;
          continue;
        }

        const normalizedFontSizes = normalizeFontSizes(item.fontSizes);
        if (!normalizedFontSizes) {
          ignoredCount += 1;
          continue;
        }

        let clockLayouts: ClockLayouts | undefined;
        if ('clockLayouts' in item && item.clockLayouts !== undefined) {
          if (!isClockLayouts(item.clockLayouts)) {
            ignoredCount += 1;
            continue;
          }
          clockLayouts = cloneClockLayouts(item.clockLayouts);
        } else if ('clockLayout' in item && item.clockLayout !== undefined) {
          if (!isClockLayout(item.clockLayout)) {
            ignoredCount += 1;
            continue;
          }
          clockLayouts = createDefaultClockLayouts(item.clockLayout);
        }

        let showSeconds: boolean | undefined;
        if ('showSeconds' in item && item.showSeconds !== undefined) {
          if (typeof item.showSeconds !== 'boolean') {
            ignoredCount += 1;
            continue;
          }
          showSeconds = item.showSeconds;
        }

        const name = item.name.trim();
        const normalizedName = name.toLowerCase();
        if (seen.has(normalizedName)) {
          ignoredCount += 1;
          continue;
        }

        seen.add(normalizedName);
        profiles.push({
          name,
          fontSizes: normalizedFontSizes,
          ...(clockLayouts !== undefined ? { clockLayouts } : {}),
          ...(showSeconds !== undefined ? { showSeconds } : {}),
        });
      }

      if (ignoredCount > 0) {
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

function readDisplayModeFontSizes(
  storage: StorageReader,
  layout: ClockLayout,
  mode: FontSizeMode,
  fallbackSize: number | undefined,
): SecondsFontSizes {
  const legacyModeSize =
    readSavedFontSize(
      storage.getItem(`fontSize:${layout}:${mode}`),
      `fontSize:${layout}:${mode}`,
    ) ?? fallbackSize;

  const shown =
    readSavedFontSize(
      storage.getItem(`fontSize:${layout}:${mode}:shown`),
      `fontSize:${layout}:${mode}:shown`,
    ) ?? legacyModeSize;
  const hidden =
    readSavedFontSize(
      storage.getItem(`fontSize:${layout}:${mode}:hidden`),
      `fontSize:${layout}:${mode}:hidden`,
    ) ?? legacyModeSize;

  const result: SecondsFontSizes = {};
  if (shown !== undefined) {
    result.shown = shown;
  }
  if (hidden !== undefined) {
    result.hidden = hidden;
  }
  return result;
}

function readLayoutFontSizes(
  storage: StorageReader,
  layout: ClockLayout,
  fallbackSize: number | undefined,
): Record<FontSizeMode, SecondsFontSizes> {
  const legacyLayoutSize =
    readSavedFontSize(
      storage.getItem(`fontSize:${layout}`),
      `fontSize:${layout}`,
    ) ?? fallbackSize;

  return {
    normal: readDisplayModeFontSizes(storage, layout, 'normal', legacyLayoutSize),
    fullscreen: readDisplayModeFontSizes(
      storage,
      layout,
      'fullscreen',
      legacyLayoutSize,
    ),
  };
}

export function loadClockSettings(storage: StorageReader): ClockSettingsState {
  const defaults: ClockSettingsState = {
    fontSizes: createDefaultFontSizes(),
    clockLayouts: createDefaultClockLayouts(),
    showSeconds: true,
    savedProfiles: [],
    selectedProfileName: '',
  };

  try {
    const legacyFontSize = readSavedFontSize(
      storage.getItem('fontSize'),
      'fontSize',
    );
    const savedFontSizes = readSavedFontSizes(storage.getItem('clockFontSizes'));

    if (savedFontSizes) {
      defaults.fontSizes = savedFontSizes;
    } else {
      const migratedLayout: LayoutFontSizes = {
        stacked: readLayoutFontSizes(storage, 'stacked', legacyFontSize),
        horizontal: readLayoutFontSizes(storage, 'horizontal', legacyFontSize),
      };
      defaults.fontSizes = {
        portrait: cloneLayoutFontSizes(migratedLayout),
        landscape: cloneLayoutFontSizes(migratedLayout),
      };
    }

    const savedLayouts = readSavedClockLayouts(storage.getItem('clockLayouts'));
    if (savedLayouts) {
      defaults.clockLayouts = savedLayouts;
    } else {
      const savedLayout = storage.getItem('clockLayout');
      if (isClockLayout(savedLayout)) {
        defaults.clockLayouts = createDefaultClockLayouts(savedLayout);
      } else if (savedLayout !== null) {
        console.warn('Ignoring invalid saved clock layout:', savedLayout);
      }
    }

    const savedSecondsSetting = storage.getItem('showSeconds');
    if (savedSecondsSetting === 'true' || savedSecondsSetting === 'false') {
      defaults.showSeconds = savedSecondsSetting === 'true';
    } else if (savedSecondsSetting !== null) {
      console.warn('Ignoring invalid saved seconds setting:', savedSecondsSetting);
    }

    const savedProfiles = readSavedProfiles(
      storage.getItem('clockSizeProfiles'),
    );
    if (savedProfiles !== undefined) {
      defaults.savedProfiles = savedProfiles;
    }

    const savedSelectedProfile = storage.getItem('selectedClockProfile');
    if (savedSelectedProfile === null) {
      defaults.selectedProfileName = findMatchingProfileName(
        defaults.savedProfiles,
        defaults.fontSizes,
        defaults.clockLayouts,
        defaults.showSeconds,
      );
    } else if (
      savedSelectedProfile !== '' &&
      defaults.savedProfiles.some(
        (profile) => profile.name === savedSelectedProfile,
      )
    ) {
      defaults.selectedProfileName = savedSelectedProfile;
    } else {
      defaults.selectedProfileName = '';
    }
  } catch (error) {
    console.error('Could not read the saved clock settings:', error);
  }

  return defaults;
}

export function saveFontSizes(
  fontSizes: FontSizes,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('clockFontSizes', JSON.stringify(fontSizes));
    return true;
  } catch (error) {
    console.error('Could not save the clock font size:', error);
    return false;
  }
}

export function saveClockLayouts(
  layouts: ClockLayouts,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('clockLayouts', JSON.stringify(layouts));
    return true;
  } catch (error) {
    console.error('Could not save the clock layouts:', error);
    return false;
  }
}

export function saveClockLayout(
  layout: ClockLayout,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('clockLayout', layout);
    return true;
  } catch (error) {
    console.error('Could not save the clock layout:', error);
    return false;
  }
}

export function saveShowSeconds(
  showSeconds: boolean,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('showSeconds', String(showSeconds));
    return true;
  } catch (error) {
    console.error('Could not save the seconds setting:', error);
    return false;
  }
}

export function saveSizeProfiles(
  profiles: ClockSizeProfile[],
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('clockSizeProfiles', JSON.stringify(profiles));
    return true;
  } catch (error) {
    console.error('Could not save the clock size profiles:', error);
    return false;
  }
}

export function saveSelectedProfileName(
  name: string,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem('selectedClockProfile', name);
    return true;
  } catch (error) {
    console.error('Could not save the selected clock profile:', error);
    return false;
  }
}
