import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FONT_SIZE,
  MIN_FONT_SIZE,
  clampFontSize,
  createDefaultClockLayouts,
  createDefaultFontSizes,
  deleteSizeProfile,
  doesProfileMatchSettings,
  findMatchingProfileName,
  findProfileByName,
  loadClockSettings,
  readSavedClockLayouts,
  readSavedFontSize,
  readSavedFontSizes,
  readSavedProfiles,
  resolveFontSize,
  saveClockLayout,
  saveClockLayouts,
  saveFontSizes,
  saveSelectedProfileName,
  saveShowSeconds,
  saveSizeProfiles,
  upsertSizeProfile,
  type StorageReader,
  type StorageWriter,
} from './clock-storage.ts';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

function suppressConsole(fn: () => void) {
  const originalWarn = console.warn;
  const originalError = console.error;
  console.warn = () => {};
  console.error = () => {};
  try {
    fn();
  } finally {
    console.warn = originalWarn;
    console.error = originalError;
  }
}

test('clampFontSize enforces minimum font size', () => {
  assert.equal(clampFontSize(-20), MIN_FONT_SIZE);
  assert.equal(clampFontSize(0), MIN_FONT_SIZE);
  assert.equal(clampFontSize(MIN_FONT_SIZE - 1), MIN_FONT_SIZE);
  assert.equal(clampFontSize(MIN_FONT_SIZE), MIN_FONT_SIZE);
  assert.equal(clampFontSize(220), 220);
});

test('readSavedFontSize rejects invalid values and clamps small positive values', () => {
  suppressConsole(() => {
    assert.equal(readSavedFontSize(null, 'fontSize'), undefined);
    assert.equal(readSavedFontSize('   ', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('abc', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('NaN', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('Infinity', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('0', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('-12', 'fontSize'), undefined);
    assert.equal(readSavedFontSize('8', 'fontSize'), MIN_FONT_SIZE);
    assert.equal(readSavedFontSize('180', 'fontSize'), 180);
  });
});

test('resolveFontSize inherits within the same orientation and layout only', () => {
  const sizes = createDefaultFontSizes();
  // Initially all slots fall back to DEFAULT_FONT_SIZE
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'normal', 'shown'),
    DEFAULT_FONT_SIZE,
  );

  sizes.portrait.stacked.normal.shown = 180;
  // Same orientation + layout inherits across hidden and fullscreen
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'normal', 'hidden'),
    180,
  );
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'fullscreen', 'shown'),
    180,
  );
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'fullscreen', 'hidden'),
    180,
  );

  // Different layout or orientation does NOT inherit
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'horizontal', 'normal', 'shown'),
    DEFAULT_FONT_SIZE,
  );
  assert.equal(
    resolveFontSize(sizes, 'landscape', 'stacked', 'normal', 'shown'),
    DEFAULT_FONT_SIZE,
  );

  // Specific override takes precedence over inherited fallback
  sizes.portrait.stacked.normal.hidden = 152;
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'normal', 'hidden'),
    152,
  );
  assert.equal(
    resolveFontSize(sizes, 'portrait', 'stacked', 'fullscreen', 'hidden'),
    152,
  );
});

test('loadClockSettings migrates legacy fontSize and clockLayout key hierarchy', () => {
  const storage = createMemoryStorage({
    fontSize: '120',
    'fontSize:horizontal': '140',
    'fontSize:horizontal:normal': '152',
    'fontSize:horizontal:normal:shown': '200',
    clockLayout: 'horizontal',
    showSeconds: 'false',
  });

  const loaded = loadClockSettings(storage);
  const expectedLayout = {
    stacked: {
      normal: { shown: 120, hidden: 120 },
      fullscreen: { shown: 120, hidden: 120 },
    },
    horizontal: {
      normal: { shown: 200, hidden: 152 },
      fullscreen: { shown: 140, hidden: 140 },
    },
  };
  assert.deepEqual(loaded.clockLayouts, {
    portrait: 'horizontal',
    landscape: 'horizontal',
  });
  assert.equal(loaded.showSeconds, false);
  assert.deepEqual(loaded.fontSizes, {
    portrait: expectedLayout,
    landscape: expectedLayout,
  });
});

test('readSavedClockLayouts validates and persists per-orientation layouts', () => {
  suppressConsole(() => {
    assert.equal(readSavedClockLayouts('{bad'), undefined);
    assert.equal(
      readSavedClockLayouts(JSON.stringify({ portrait: 'diagonal', landscape: 'horizontal' })),
      undefined,
    );
  });

  const memory = createMemoryStorage();
  const layouts = { portrait: 'stacked' as const, landscape: 'horizontal' as const };
  assert.equal(saveClockLayouts(layouts, memory), true);
  assert.deepEqual(readSavedClockLayouts(memory.dump().clockLayouts), layouts);
});

test('readSavedFontSizes rejects corrupted JSON, zero, and negative sizes, and clamps small positive sizes', () => {
  suppressConsole(() => {
    assert.equal(readSavedFontSizes('{bad json'), undefined);
    assert.equal(readSavedFontSizes('null'), undefined);

    const withNegative = createDefaultFontSizes(160);
    withNegative.portrait.stacked.normal.shown = -4;
    assert.equal(readSavedFontSizes(JSON.stringify(withNegative)), undefined);

    const withZero = createDefaultFontSizes(160);
    withZero.landscape.horizontal.fullscreen.hidden = 0;
    assert.equal(readSavedFontSizes(JSON.stringify(withZero)), undefined);

    const withTooSmall = createDefaultFontSizes(160);
    withTooSmall.portrait.stacked.normal.shown = 8;
    const parsed = readSavedFontSizes(JSON.stringify(withTooSmall));
    assert.ok(parsed);
    assert.equal(parsed.portrait.stacked.normal.shown, MIN_FONT_SIZE);
    assert.equal(parsed.landscape.stacked.normal.shown, 160);
  });
});

test('migrates v1 layout-only clockFontSizes and profiles into independent portrait and landscape entries', () => {
  const v1Sizes = {
    stacked: {
      normal: { shown: 180, hidden: 150 },
      fullscreen: { shown: 190, hidden: 160 },
    },
    horizontal: {
      normal: { shown: 120, hidden: 110 },
      fullscreen: { shown: 130, hidden: 116 },
    },
  };

  const storage = createMemoryStorage({
    clockFontSizes: JSON.stringify(v1Sizes),
    clockSizeProfiles: JSON.stringify([{ name: 'Classic', fontSizes: v1Sizes }]),
  });

  const loaded = loadClockSettings(storage);
  assert.deepEqual(loaded.fontSizes.portrait, v1Sizes);
  assert.deepEqual(loaded.fontSizes.landscape, v1Sizes);
  assert.equal(loaded.savedProfiles.length, 1);
  assert.equal(loaded.savedProfiles[0].name, 'Classic');
  assert.equal(loaded.savedProfiles[0].clockLayouts, undefined);
  assert.equal(loaded.savedProfiles[0].showSeconds, undefined);
  assert.equal(loaded.selectedProfileName, 'Classic');

  // Legacy size-only profile matches regardless of layout/seconds
  assert.equal(
    doesProfileMatchSettings(loaded.savedProfiles[0], {
      fontSizes: loaded.fontSizes,
      clockLayouts: { portrait: 'horizontal', landscape: 'stacked' },
      showSeconds: false,
    }),
    true,
  );

  // Mutating portrait does not affect landscape
  loaded.fontSizes.portrait.stacked.normal.shown = 220;
  assert.equal(loaded.fontSizes.landscape.stacked.normal.shown, 180);
  assert.equal(
    findMatchingProfileName(loaded.savedProfiles, loaded.fontSizes),
    '',
  );
});

test('readSavedProfiles validates full profiles, trims names, deduplicates case-insensitively, and clamps sizes', () => {
  const deskSizes = createDefaultFontSizes(160);
  deskSizes.portrait.stacked.normal.shown = 8;
  const dupSizes = createDefaultFontSizes(192);
  const invalidSizes = createDefaultFontSizes(160);
  invalidSizes.landscape.horizontal.normal.hidden = -1;

  suppressConsole(() => {
    const profiles = readSavedProfiles(
      JSON.stringify([
        {
          name: '  Desk  ',
          fontSizes: deskSizes,
          clockLayouts: { portrait: 'stacked', landscape: 'horizontal' },
          showSeconds: false,
        },
        { name: 'desk', fontSizes: dupSizes },
        { name: '   ', fontSizes: dupSizes },
        { name: 'Broken', fontSizes: invalidSizes },
        {
          name: 'BadLayout',
          fontSizes: dupSizes,
          clockLayouts: { portrait: 'stacked', landscape: 'warp' },
        },
        { name: 'BadSeconds', fontSizes: dupSizes, showSeconds: 'yes' },
        'not-an-object',
      ]),
    );

    assert.ok(profiles);
    assert.equal(profiles.length, 1);
    assert.equal(profiles[0].name, 'Desk');
    assert.equal(profiles[0].fontSizes.portrait.stacked.normal.shown, MIN_FONT_SIZE);
    assert.equal(profiles[0].fontSizes.landscape.stacked.normal.shown, 160);
    assert.deepEqual(profiles[0].clockLayouts, {
      portrait: 'stacked',
      landscape: 'horizontal',
    });
    assert.equal(profiles[0].showSeconds, false);
  });
});

test('persists selectedClockProfile to disambiguate identical profiles', () => {
  const sizes = createDefaultFontSizes(168);
  const layouts = { portrait: 'stacked' as const, landscape: 'horizontal' as const };
  const profiles = [
    { name: 'First', fontSizes: sizes, clockLayouts: layouts, showSeconds: true },
    { name: 'Second', fontSizes: sizes, clockLayouts: layouts, showSeconds: true },
  ];

  const storage = createMemoryStorage({
    clockFontSizes: JSON.stringify(sizes),
    clockLayouts: JSON.stringify(layouts),
    showSeconds: 'true',
    clockSizeProfiles: JSON.stringify(profiles),
    selectedClockProfile: 'Second',
  });

  const loaded = loadClockSettings(storage);
  assert.equal(loaded.selectedProfileName, 'Second');

  // Cleared selection stays cleared on reload
  saveSelectedProfileName('', storage);
  assert.equal(loadClockSettings(storage).selectedProfileName, '');

  // Deleted/unknown selection clears cleanly
  saveSelectedProfileName('Missing', storage);
  assert.equal(loadClockSettings(storage).selectedProfileName, '');
});

test('upsertSizeProfile, findProfileByName, deleteSizeProfile, and findMatchingProfileName work cleanly with isolation', () => {
  const baseSizes = createDefaultFontSizes(DEFAULT_FONT_SIZE);
  const baseLayouts: { portrait: 'stacked' | 'horizontal'; landscape: 'stacked' | 'horizontal' } = {
    portrait: 'stacked',
    landscape: 'horizontal',
  };
  const updatedSizes = createDefaultFontSizes(176);

  const first = upsertSizeProfile([], '  Desk ', baseSizes, {
    clockLayouts: baseLayouts,
    showSeconds: false,
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].name, 'Desk');
  assert.equal(findProfileByName(first, 'DESK')?.name, 'Desk');

  // Mutating caller objects does not affect saved profile
  baseSizes.portrait.stacked.normal.shown = 300;
  baseLayouts.landscape = 'stacked';
  assert.equal(first[0].fontSizes.portrait.stacked.normal.shown, DEFAULT_FONT_SIZE);
  assert.equal(first[0].clockLayouts?.landscape, 'horizontal');

  // Case-insensitive overwrite moves updated profile to front
  const second = upsertSizeProfile(first, 'Night', updatedSizes, {
    clockLayouts: createDefaultClockLayouts(),
    showSeconds: true,
  });
  const overwritten = upsertSizeProfile(second, 'desk', updatedSizes, {
    clockLayouts: createDefaultClockLayouts(),
    showSeconds: true,
  });
  assert.deepEqual(
    overwritten.map((p) => p.name),
    ['desk', 'Night'],
  );

  assert.equal(
    findMatchingProfileName(
      overwritten,
      updatedSizes,
      createDefaultClockLayouts(),
      true,
    ),
    'desk',
  );
  assert.equal(
    findMatchingProfileName(
      overwritten,
      updatedSizes,
      createDefaultClockLayouts(),
      false,
    ),
    '',
  );
  const portraitChanged = createDefaultFontSizes(176);
  portraitChanged.portrait.stacked.normal.shown = 180;
  assert.equal(findMatchingProfileName(overwritten, portraitChanged), '');

  const afterDelete = deleteSizeProfile(overwritten, 'desk');
  assert.deepEqual(
    afterDelete.map((p) => p.name),
    ['Night'],
  );
});

test('loadClockSettings and save helpers handle throwing storage safely', () => {
  const throwingReader: StorageReader = {
    getItem() {
      throw new Error('storage disabled');
    },
  };
  const throwingWriter: StorageWriter = {
    setItem() {
      throw new Error('quota exceeded');
    },
  };

  suppressConsole(() => {
    const loaded = loadClockSettings(throwingReader);
    assert.deepEqual(loaded.fontSizes, createDefaultFontSizes());
    assert.deepEqual(loaded.clockLayouts, createDefaultClockLayouts());
    assert.equal(loaded.showSeconds, true);
    assert.deepEqual(loaded.savedProfiles, []);
    assert.equal(loaded.selectedProfileName, '');

    assert.equal(saveFontSizes(createDefaultFontSizes(), throwingWriter), false);
    assert.equal(saveClockLayout('horizontal', throwingWriter), false);
    assert.equal(saveClockLayouts(createDefaultClockLayouts(), throwingWriter), false);
    assert.equal(saveShowSeconds(false, throwingWriter), false);
    assert.equal(saveSizeProfiles([], throwingWriter), false);
    assert.equal(saveSelectedProfileName('Desk', throwingWriter), false);
  });

  const memory = createMemoryStorage();
  const sizes = createDefaultFontSizes(172);
  assert.equal(saveFontSizes(sizes, memory), true);
  assert.equal(saveClockLayout('horizontal', memory), true);
  assert.equal(
    saveClockLayouts({ portrait: 'stacked', landscape: 'horizontal' }, memory),
    true,
  );
  assert.equal(saveShowSeconds(false, memory), true);
  assert.equal(saveSizeProfiles([{ name: 'Desk', fontSizes: sizes }], memory), true);
  assert.equal(saveSelectedProfileName('Desk', memory), true);
  assert.equal(memory.dump().clockLayout, 'horizontal');
  assert.equal(memory.dump().showSeconds, 'false');
  assert.equal(memory.dump().selectedClockProfile, 'Desk');
});
