export const DEFAULT_FONT_SIZE = 160;
export const MIN_FONT_SIZE = 16;
export const FONT_SIZE_STEP = 4;

export type ScreenOrientationMode = 'portrait' | 'landscape';
export type ClockLayout = 'stacked' | 'horizontal';
export type FontSizeMode = 'normal' | 'fullscreen';
export type SecondsMode = 'shown' | 'hidden';
export type LayoutFontSizes = Record<
  ClockLayout,
  Record<FontSizeMode, Record<SecondsMode, number>>
>;
export type FontSizes = Record<ScreenOrientationMode, LayoutFontSizes>;
export type ClockSizeProfile = {
  name: string;
  fontSizes: FontSizes;
};
export type ClockSettingsState = {
  fontSizes: FontSizes;
  clockLayout: ClockLayout;
  showSeconds: boolean;
  savedProfiles: ClockSizeProfile[];
};

export type StorageReader = Pick<Storage, 'getItem'>;
export type StorageWriter = Pick<Storage, 'setItem'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function clampFontSize(size: number): number {
  return Math.max(MIN_FONT_SIZE, size);
}

function createDefaultLayoutFontSizes(
  fallbackSize = DEFAULT_FONT_SIZE,
): LayoutFontSizes {
  const safeSize = clampFontSize(fallbackSize);
  return {
    stacked: {
      normal: { shown: safeSize, hidden: safeSize },
      fullscreen: { shown: safeSize, hidden: safeSize },
    },
    horizontal: {
      normal: { shown: safeSize, hidden: safeSize },
      fullscreen: { shown: safeSize, hidden: safeSize },
    },
  };
}

export function createDefaultFontSizes(fallbackSize = DEFAULT_FONT_SIZE): FontSizes {
  return {
    portrait: createDefaultLayoutFontSizes(fallbackSize),
    landscape: createDefaultLayoutFontSizes(fallbackSize),
  };
}

function cloneLayoutFontSizes(fontSizes: LayoutFontSizes): LayoutFontSizes {
  return {
    stacked: {
      normal: {
        shown: clampFontSize(fontSizes.stacked.normal.shown),
        hidden: clampFontSize(fontSizes.stacked.normal.hidden),
      },
      fullscreen: {
        shown: clampFontSize(fontSizes.stacked.fullscreen.shown),
        hidden: clampFontSize(fontSizes.stacked.fullscreen.hidden),
      },
    },
    horizontal: {
      normal: {
        shown: clampFontSize(fontSizes.horizontal.normal.shown),
        hidden: clampFontSize(fontSizes.horizontal.normal.hidden),
      },
      fullscreen: {
        shown: clampFontSize(fontSizes.horizontal.fullscreen.shown),
        hidden: clampFontSize(fontSizes.horizontal.fullscreen.hidden),
      },
    },
  };
}

export function cloneFontSizes(fontSizes: FontSizes): FontSizes {
  return {
    portrait: cloneLayoutFontSizes(fontSizes.portrait),
    landscape: cloneLayoutFontSizes(fontSizes.landscape),
  };
}

function areLayoutFontSizesEqual(a: LayoutFontSizes, b: LayoutFontSizes): boolean {
  return (
    a.stacked.normal.shown === b.stacked.normal.shown &&
    a.stacked.normal.hidden === b.stacked.normal.hidden &&
    a.stacked.fullscreen.shown === b.stacked.fullscreen.shown &&
    a.stacked.fullscreen.hidden === b.stacked.fullscreen.hidden &&
    a.horizontal.normal.shown === b.horizontal.normal.shown &&
    a.horizontal.normal.hidden === b.horizontal.normal.hidden &&
    a.horizontal.fullscreen.shown === b.horizontal.fullscreen.shown &&
    a.horizontal.fullscreen.hidden === b.horizontal.fullscreen.hidden
  );
}

export function areFontSizesEqual(a: FontSizes, b: FontSizes): boolean {
  return (
    areLayoutFontSizesEqual(a.portrait, b.portrait) &&
    areLayoutFontSizesEqual(a.landscape, b.landscape)
  );
}

export function findMatchingProfileName(
  profiles: ClockSizeProfile[],
  fontSizes: FontSizes,
): string {
  const match = profiles.find((profile) =>
    areFontSizesEqual(profile.fontSizes, fontSizes),
  );
  return match?.name ?? '';
}

export function upsertSizeProfile(
  profiles: ClockSizeProfile[],
  rawName: string,
  fontSizes: FontSizes,
): ClockSizeProfile[] {
  const name = rawName.trim();
  const normalizedName = name.toLowerCase();
  return [
    { name, fontSizes: cloneFontSizes(fontSizes) },
    ...profiles.filter((profile) => profile.name.toLowerCase() !== normalizedName),
  ];
}

export function deleteSizeProfile(
  profiles: ClockSizeProfile[],
  name: string,
): ClockSizeProfile[] {
  return profiles.filter((profile) => profile.name !== name);
}

function isSecondsFontSizes(
  value: unknown,
): value is Record<SecondsMode, number> {
  return (
    isRecord(value) &&
    typeof value.shown === 'number' &&
    Number.isFinite(value.shown) &&
    value.shown > 0 &&
    typeof value.hidden === 'number' &&
    Number.isFinite(value.hidden) &&
    value.hidden > 0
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
  fallbackSize: number,
): Record<SecondsMode, number> {
  const legacyModeSize =
    readSavedFontSize(
      storage.getItem(`fontSize:${layout}:${mode}`),
      `fontSize:${layout}:${mode}`,
    ) ?? fallbackSize;

  return {
    shown:
      readSavedFontSize(
        storage.getItem(`fontSize:${layout}:${mode}:shown`),
        `fontSize:${layout}:${mode}:shown`,
      ) ?? legacyModeSize,
    hidden:
      readSavedFontSize(
        storage.getItem(`fontSize:${layout}:${mode}:hidden`),
        `fontSize:${layout}:${mode}:hidden`,
      ) ?? legacyModeSize,
  };
}

function readLayoutFontSizes(
  storage: StorageReader,
  layout: ClockLayout,
  fallbackSize: number,
): Record<FontSizeMode, Record<SecondsMode, number>> {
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
    clockLayout: 'stacked',
    showSeconds: true,
    savedProfiles: [],
  };

  try {
    const legacyFontSize =
      readSavedFontSize(storage.getItem('fontSize'), 'fontSize') ??
      DEFAULT_FONT_SIZE;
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

    const savedLayout = storage.getItem('clockLayout');
    if (savedLayout === 'stacked' || savedLayout === 'horizontal') {
      defaults.clockLayout = savedLayout;
    } else if (savedLayout !== null) {
      console.warn('Ignoring invalid saved clock layout:', savedLayout);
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
