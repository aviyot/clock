import { expect, test, type Page } from '@playwright/test';

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
}

test('displays local time and updates at the next second', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:59.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:59.000Z'));
  await page.goto('/');

  const digits = page.locator('.clock > span:not(.clock-separator)');
  await expect(digits).toHaveText(['03', '04', '59']);
  await page.clock.fastForward(1000);
  await expect(digits).toHaveText(['03', '05', '00']);
});

test('separates the time components in horizontal layout', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:05.000Z'));
  await page.goto('/');
  await openSettings(page);

  const separators = page.locator('.clock-separator');
  await expect(separators).toHaveCount(0);

  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(separators).toHaveText([':', ':']);
  await expect(page.locator('.clock')).toHaveAttribute(
    'aria-label',
    'Current time 03:04:05',
  );
});

test('allows font sizes above the former horizontal layout limit', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('clockLayout', 'horizontal');
    localStorage.setItem('fontSize:horizontal:normal:shown', '400');
  });
  await page.goto('/');

  await expect(page.locator('.clock')).toHaveClass(/horizontal/);
  await expect(page.locator('.clock')).toHaveCSS('font-size', '400px');
});

test('hides seconds, inherits initial font size, and preserves a separate font size', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:05.000Z'));
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const digits = page.locator('.clock > span:not(.clock-separator)');
  const secondsToggle = page.getByRole('button', { name: 'Show seconds' });
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });

  await increase.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await secondsToggle.click();
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(digits).toHaveText(['03', '04']);
  await expect(clock).toHaveAttribute('aria-label', 'Current time 03:04');
  // Inherits 164px on first switch instead of jumping back to 160px
  await expect(clock).toHaveCSS('font-size', '164px');
  await decrease.click();
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '156px');

  await page.reload();
  await openSettings(page);
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(digits).toHaveText(['03', '04']);
  await expect(clock).toHaveCSS('font-size', '156px');
  await increase.click();
  await secondsToggle.click();
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(digits).toHaveText(['03', '04', '05']);
  await expect(clock).toHaveCSS('font-size', '164px');
});

test('saves and applies named size profiles across display modes', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });
  const secondsToggle = page.getByRole('button', { name: 'Show seconds' });
  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });

  await increase.click();
  await secondsToggle.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await decrease.click();
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '156px');
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(clock).toHaveCSS('font-size', '160px');
  await increase.click();
  await secondsToggle.click();
  await increase.click();
  await expect(clock).toHaveCSS('font-size', '168px');

  await page.getByRole('textbox', { name: 'Profile name' }).fill('Desk');
  await page.getByRole('button', { name: 'Save size profile' }).click();
  await expect(profiles).toHaveValue('Desk');
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await expect(profiles).toHaveValue('Desk');
  await expect(
    page.getByRole('group', { name: 'Unsaved changes to Desk' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Revert size profile changes' }).click();
  await expect(clock).toHaveCSS('font-size', '168px');

  // Switching display modes does NOT mark the size profile as modified
  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  await secondsToggle.click();
  await expect(clock).toHaveCSS('font-size', '156px');
  await expect(profiles).toHaveValue('Desk');
  await expect(
    page.getByRole('group', { name: 'Unsaved changes to Desk' }),
  ).not.toBeVisible();

  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '156px');
  await expect(profiles).toHaveValue('Desk');
  await expect(
    page.getByRole('group', { name: 'Unsaved changes to Desk' }),
  ).not.toBeVisible();

  // Applying a profile restores font sizes without overriding layout/seconds
  await increase.click();
  await expect(
    page.getByRole('group', { name: 'Unsaved changes to Desk' }),
  ).toBeVisible();
  await profiles.selectOption('Desk');
  await expect(clock).not.toHaveClass(/horizontal/);
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(clock).toHaveCSS('font-size', '156px');

  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await secondsToggle.click();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(clock).toHaveCSS('font-size', '168px');
});

test('supports updating, reverting, and confirming overwrite for saved profiles', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.goto('/');
  await openSettings(page);

  const menu = page.getByRole('region', { name: 'Clock settings' });
  const clock = page.locator('.clock');
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const secondsToggle = page.getByRole('button', { name: 'Show seconds' });
  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });
  const profileName = page.getByRole('textbox', { name: 'Profile name' });
  const saveButton = page.getByRole('button', { name: 'Save size profile' });
  const alert = page.locator('.status-alert[role="alert"]');

  await profileName.fill('Desk');
  await saveButton.click();
  await expect(profiles).toHaveValue('Desk');
  await expect(alert).toContainText('Saved profile "Desk".');

  // Changing layout or seconds alone does NOT mark the size profile as modified
  const dirtyGroup = page.getByRole('group', { name: 'Unsaved changes to Desk' });
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await secondsToggle.click();
  await expect(profiles).toHaveValue('Desk');
  await expect(dirtyGroup).not.toBeVisible();

  // Changing font size marks the profile as modified; reverting preserves layout/seconds
  await increase.click();
  await expect(dirtyGroup).toContainText('Unsaved changes');

  await page.getByRole('button', { name: 'Revert size profile changes' }).click();
  await expect(dirtyGroup).not.toBeVisible();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(clock).toHaveCSS('font-size', '160px');

  await increase.click();
  await expect(dirtyGroup).toBeVisible();
  await page.getByRole('button', { name: 'Update size profile' }).click();
  await expect(dirtyGroup).not.toBeVisible();
  await expect(alert).toContainText('Updated profile "Desk".');

  await page.reload();
  await openSettings(page);
  await expect(profiles).toHaveValue('Desk');
  await expect(dirtyGroup).not.toBeVisible();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(secondsToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(clock).toHaveCSS('font-size', '164px');

  // Saving an existing name (case-insensitive) asks before overwriting
  await increase.click();
  await profileName.fill('desk');
  await saveButton.click();
  const overwriteGroup = page.getByRole('group', {
    name: 'Confirm overwriting Desk',
  });
  await expect(overwriteGroup).toContainText('Overwrite “Desk”?');
  await expect(saveButton).toBeDisabled();

  await page.getByRole('button', { name: 'Cancel overwriting size profile' }).click();
  await expect(overwriteGroup).not.toBeVisible();
  await expect(profileName).toBeFocused();
  await expect(profiles).toHaveValue('Desk');

  await saveButton.click();
  await expect(overwriteGroup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overwriteGroup).not.toBeVisible();
  await expect(menu).toBeVisible();
  await expect(profileName).toBeFocused();

  await saveButton.click();
  await expect(overwriteGroup).toBeVisible();
  await page.getByRole('button', { name: 'Confirm overwriting size profile' }).click();
  await expect(overwriteGroup).not.toBeVisible();
  await expect(profiles).toHaveValue('desk');
  await expect(alert).toContainText('Updated profile "desk".');

  await page.reload();
  await openSettings(page);
  await expect(profiles).toHaveValue('desk');
  await expect(clock).toHaveCSS('font-size', '168px');
});

test('deletes a saved size profile and persists removal', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await openSettings(page);

  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });
  const deleteButton = page.getByRole('button', { name: 'Delete size profile' });
  const profileName = page.getByRole('textbox', { name: 'Profile name' });
  const saveButton = page.getByRole('button', { name: 'Save size profile' });

  const menu = page.getByRole('region', { name: 'Clock settings' });
  await expect(deleteButton).toBeDisabled();
  await profileName.fill('Bedside');
  await saveButton.click();
  await expect(profiles).toHaveValue('Bedside');
  await expect(deleteButton).toBeEnabled();

  await deleteButton.click();
  const confirmGroup = page.getByRole('group', {
    name: 'Confirm deleting Bedside',
  });
  await expect(confirmGroup).toContainText('Delete “Bedside”?');
  await expect(profiles).toHaveValue('Bedside');
  await page.getByRole('button', { name: 'Cancel deleting size profile' }).click();
  await expect(confirmGroup).not.toBeVisible();
  await expect(profiles).toHaveValue('Bedside');

  await deleteButton.click();
  await expect(confirmGroup).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmGroup).not.toBeVisible();
  await expect(menu).toBeVisible();
  await expect(deleteButton).toBeFocused();
  await expect(profiles).toHaveValue('Bedside');

  await deleteButton.click();
  await expect(confirmGroup).toBeVisible();
  await page.getByRole('button', { name: 'Confirm deleting size profile' }).click();
  await expect(confirmGroup).not.toBeVisible();
  await expect(profiles).toBeDisabled();
  await expect(deleteButton).toBeDisabled();

  await page.reload();
  await openSettings(page);
  await expect(profiles).toBeDisabled();
  await expect(profiles.locator('option')).toHaveCount(1);
});

test('clamps font size at minimum and recovers from corrupted storage', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded-corrupt-storage') === '1') {
      return;
    }
    sessionStorage.setItem('seeded-corrupt-storage', '1');
    localStorage.setItem('clockFontSizes', '{invalid-json');
    localStorage.setItem('fontSize:stacked:normal:shown', '-12');
    localStorage.setItem('clockLayout', 'diagonal');
    localStorage.setItem('showSeconds', 'maybe');
  });
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const decrease = page.getByRole('button', { name: 'Decrease font size' });
  await expect(clock).toHaveCSS('font-size', '160px');
  await expect(clock).not.toHaveClass(/horizontal/);
  await expect(page.getByRole('button', { name: 'Show seconds' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.evaluate(() => {
    localStorage.setItem('fontSize:stacked:normal:shown', '20');
    localStorage.removeItem('clockFontSizes');
  });
  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '20px');
  await expect(decrease).toBeEnabled();
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '16px');
  await expect(decrease).toBeDisabled();
});

test('closes the settings menu with Escape and outside click', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');

  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const menu = page.getByRole('region', { name: 'Clock settings' });

  await settings.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).not.toBeVisible();
  await expect(settings).toBeFocused();

  await settings.click();
  await expect(menu).toBeVisible();
  await page.mouse.click(20, 20);
  await expect(menu).not.toBeVisible();
});

test('has no vertical overflow on desktop and mobile viewports', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await expect(page.locator('.clock')).toHaveAttribute('data-ready', 'true');
  const desktopOverflow = await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) {
      throw new Error('Missing main element');
    }
    return {
      docY: document.documentElement.scrollHeight - window.innerHeight,
      mainY: main.scrollHeight - main.clientHeight,
      mainX: main.scrollWidth - main.clientWidth,
    };
  });
  expect(desktopOverflow.docY).toBeLessThanOrEqual(0);
  expect(desktopOverflow.mainY).toBeLessThanOrEqual(0);
  expect(desktopOverflow.mainX).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) {
      throw new Error('Missing main element');
    }
    return {
      docY: document.documentElement.scrollHeight - window.innerHeight,
      mainY: main.scrollHeight - main.clientHeight,
      mainX: main.scrollWidth - main.clientWidth,
    };
  });
  expect(mobileOverflow.docY).toBeLessThanOrEqual(0);
  expect(mobileOverflow.mainY).toBeLessThanOrEqual(0);
  expect(mobileOverflow.mainX).toBeLessThanOrEqual(0);
});

test('keeps settings button and menu fixed when horizontal clock overflows viewport', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:05.000Z'));

  for (const scenario of [
    { name: 'desktop', viewport: { width: 1280, height: 720 }, overflowFontSize: 400 },
    { name: 'mobile', viewport: { width: 390, height: 844 }, overflowFontSize: 160 },
  ]) {
    await page.setViewportSize(scenario.viewport);
    await page.goto('/');
    await page.evaluate((fontSize) => {
      localStorage.setItem('clockLayout', 'horizontal');
      localStorage.setItem(
        'clockFontSizes',
        JSON.stringify({
          stacked: {
            normal: { shown: 160, hidden: 160 },
            fullscreen: { shown: 160, hidden: 160 },
          },
          horizontal: {
            normal: { shown: 80, hidden: 80 },
            fullscreen: { shown: 80, hidden: 80 },
          },
        }),
      );
      localStorage.setItem(
        'clockSizeProfiles',
        JSON.stringify([
          {
            name: 'Fit',
            fontSizes: {
              stacked: {
                normal: { shown: 160, hidden: 160 },
                fullscreen: { shown: 160, hidden: 160 },
              },
              horizontal: {
                normal: { shown: 80, hidden: 80 },
                fullscreen: { shown: 80, hidden: 80 },
              },
            },
          },
          {
            name: 'Wide',
            fontSizes: {
              stacked: {
                normal: { shown: 160, hidden: 160 },
                fullscreen: { shown: 160, hidden: 160 },
              },
              horizontal: {
                normal: { shown: fontSize, hidden: fontSize },
                fullscreen: { shown: fontSize, hidden: fontSize },
              },
            },
          },
        ]),
      );
    }, scenario.overflowFontSize);
    await page.reload();
    await expect(page.locator('.clock')).toHaveAttribute('data-ready', 'true');
    await openSettings(page);

    const getPositions = () =>
      page.evaluate(() => {
        const button = document.querySelector('.settings-button')?.getBoundingClientRect();
        const menu = document.querySelector('.settings-menu')?.getBoundingClientRect();
        if (!button || !menu) {
          throw new Error('Missing settings controls');
        }
        return {
          docSW: document.documentElement.scrollWidth,
          docCW: document.documentElement.clientWidth,
          button: { top: button.top, left: button.left, right: button.right },
          menu: { top: menu.top, left: menu.left, right: menu.right },
        };
      });

    const before = await getPositions();
    await page.getByRole('combobox', { name: 'Saved size profiles' }).selectOption('Wide');

    const overflowCheck = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) {
        throw new Error('Missing main element');
      }
      main.scrollLeft = 200;
      return {
        mainOverflowX: main.scrollWidth - main.clientWidth,
        docSW: document.documentElement.scrollWidth,
        docCW: document.documentElement.clientWidth,
      };
    });
    expect(overflowCheck.mainOverflowX, scenario.name).toBeGreaterThan(0);
    expect(overflowCheck.docSW, scenario.name).toBe(overflowCheck.docCW);

    const after = await getPositions();
    expect(after.button, scenario.name).toEqual(before.button);
    expect(after.menu, scenario.name).toEqual(before.menu);
    expect(after.docSW, scenario.name).toBe(after.docCW);
  }
});

test('centers the stacked clock vertically and horizontally', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:05.000Z'));

  for (const scenario of [
    { name: 'desktop-160-seconds', viewport: { width: 1280, height: 720 }, fontSize: 160, showSeconds: true },
    { name: 'desktop-240-seconds', viewport: { width: 1280, height: 720 }, fontSize: 240, showSeconds: true },
    { name: 'desktop-240-no-seconds', viewport: { width: 1280, height: 720 }, fontSize: 240, showSeconds: false },
    { name: 'mobile-160-seconds', viewport: { width: 390, height: 844 }, fontSize: 160, showSeconds: true },
    { name: 'mobile-160-no-seconds', viewport: { width: 390, height: 844 }, fontSize: 160, showSeconds: false },
  ]) {
    await page.setViewportSize(scenario.viewport);
    await page.goto('/');
    await page.evaluate(
      ({ fontSize, showSeconds }) => {
        localStorage.setItem('clockLayout', 'stacked');
        localStorage.setItem('showSeconds', String(showSeconds));
        localStorage.setItem(
          'clockFontSizes',
          JSON.stringify({
            stacked: {
              normal: { shown: fontSize, hidden: fontSize },
              fullscreen: { shown: fontSize, hidden: fontSize },
            },
            horizontal: {
              normal: { shown: 160, hidden: 160 },
              fullscreen: { shown: 160, hidden: 160 },
            },
          }),
        );
      },
      scenario,
    );
    await page.reload();
    await expect(page.locator('.clock')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('.clock')).toHaveCSS('opacity', '1');

    const boxGaps = await page.evaluate(() => {
      const clock = document.querySelector('.clock')?.getBoundingClientRect();
      if (!clock) {
        throw new Error('Missing clock element');
      }
      return {
        top: clock.top,
        bottom: window.innerHeight - clock.bottom,
        left: clock.left,
        right: window.innerWidth - clock.right,
      };
    });
    expect(Math.abs(boxGaps.top - boxGaps.bottom), `${scenario.name} box Y`).toBeLessThanOrEqual(2);
    expect(Math.abs(boxGaps.left - boxGaps.right), `${scenario.name} box X`).toBeLessThanOrEqual(2);

    const png = await page.screenshot();
    const inkGaps = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Missing canvas context');
      }
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let minY = canvas.height;
      let maxY = 0;
      let minX = canvas.width;
      let maxX = 0;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          if (x > canvas.width - 80 && y < 80) {
            continue;
          }
          const idx = (y * canvas.width + x) * 4;
          if (data[idx] > 100 && data[idx + 1] > 50 && data[idx + 2] < 50) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
      }
      return {
        top: minY,
        bottom: canvas.height - 1 - maxY,
        left: minX,
        right: canvas.width - 1 - maxX,
      };
    }, png.toString('base64'));
    expect(Math.abs(inkGaps.top - inkGaps.bottom), `${scenario.name} ink Y`).toBeLessThanOrEqual(2);
    expect(Math.abs(inkGaps.left - inkGaps.right), `${scenario.name} ink X`).toBeLessThanOrEqual(2);
  }
});

test('does not leave scrollbars when switching from an overflowing profile back to a fitting profile', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.clock.pauseAt(new Date('2025-01-02T03:04:05.000Z'));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    const profiles = [
      {
        name: 'Fit',
        fontSizes: {
          stacked: {
            normal: { shown: 240, hidden: 240 },
            fullscreen: { shown: 240, hidden: 240 },
          },
          horizontal: {
            normal: { shown: 304, hidden: 304 },
            fullscreen: { shown: 304, hidden: 304 },
          },
        },
      },
      {
        name: 'Overflow',
        fontSizes: {
          stacked: {
            normal: { shown: 350, hidden: 350 },
            fullscreen: { shown: 350, hidden: 350 },
          },
          horizontal: {
            normal: { shown: 450, hidden: 450 },
            fullscreen: { shown: 450, hidden: 450 },
          },
        },
      },
    ];
    localStorage.setItem('clockSizeProfiles', JSON.stringify(profiles));
    localStorage.setItem('clockFontSizes', JSON.stringify(profiles[0].fontSizes));
    localStorage.setItem('clockLayout', 'horizontal');
  });

  await page.goto('/');
  await expect(page.locator('.clock')).toHaveAttribute('data-ready', 'true');
  await openSettings(page);

  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });
  const getMainMetrics = () =>
    page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) {
        throw new Error('Missing main element');
      }
      return {
        scrollWidth: main.scrollWidth,
        clientWidth: main.clientWidth,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        scrollLeft: main.scrollLeft,
        scrollTop: main.scrollTop,
      };
    });

  // Horizontal layout
  let metrics = await getMainMetrics();
  expect(metrics.scrollWidth).toBe(metrics.clientWidth);
  expect(metrics.scrollHeight).toBe(metrics.clientHeight);

  await profiles.selectOption('Overflow');
  await page.evaluate(() => {
    const main = document.querySelector('main');
    if (main) {
      main.scrollTo(150, 0);
    }
  });
  metrics = await getMainMetrics();
  expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

  await profiles.selectOption('Fit');
  metrics = await getMainMetrics();
  expect(metrics.scrollWidth).toBe(metrics.clientWidth);
  expect(metrics.scrollHeight).toBe(metrics.clientHeight);
  expect(metrics.scrollLeft).toBe(0);
  expect(metrics.scrollTop).toBe(0);

  // Stacked layout
  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  metrics = await getMainMetrics();
  expect(metrics.scrollWidth).toBe(metrics.clientWidth);
  expect(metrics.scrollHeight).toBe(metrics.clientHeight);

  await profiles.selectOption('Overflow');
  await page.evaluate(() => {
    const main = document.querySelector('main');
    if (main) {
      main.scrollTo(0, 150);
    }
  });
  metrics = await getMainMetrics();
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

  await profiles.selectOption('Fit');
  metrics = await getMainMetrics();
  expect(metrics.scrollWidth).toBe(metrics.clientWidth);
  expect(metrics.scrollHeight).toBe(metrics.clientHeight);
  expect(metrics.scrollLeft).toBe(0);
  expect(metrics.scrollTop).toBe(0);
});

test('keeps the settings menu open while typing a profile name', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await openSettings(page);

  const profileName = page.getByRole('textbox', { name: 'Profile name' });
  await profileName.focus();
  await page.clock.fastForward(6000);
  await expect(profileName).toBeVisible();
  await profileName.fill('My profile');
  await profileName.blur();
  await page.clock.fastForward(5000);
  await expect(profileName).not.toBeVisible();
});

test('saves font size and hides and restores the controls', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });
  const fontSizeValue = page.locator('.font-size-value');

  await increase.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await expect(fontSizeValue).toHaveText('164px');
  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '164px');
  await expect(fontSizeValue).toHaveText('164px');

  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '160px');
  await expect(fontSizeValue).toHaveText('160px');
  await page.clock.fastForward(5000);
  await expect(increase).not.toBeVisible();
  await openSettings(page);
  await expect(increase).toBeVisible();
});

test('restarts the hide timer after each font size change', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await openSettings(page);

  const increase = page.getByRole('button', { name: 'Increase font size' });

  await page.clock.fastForward(4000);
  await increase.click();
  await page.clock.fastForward(4000);
  await expect(increase).toBeVisible();
  await page.clock.fastForward(1000);
  await expect(increase).not.toBeVisible();
});

test('opens the settings menu and saves the horizontal clock layout', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');

  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  const clock = page.locator('.clock');

  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await clock.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Increase font size' }).click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  await expect(page.getByRole('button', { name: 'Stacked clock layout' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '160px');
  await page.getByRole('button', { name: 'Decrease font size' }).click();
  await expect(clock).toHaveCSS('font-size', '156px');
  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  await expect(clock).not.toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '164px');
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '156px');
  await expect(page.getByRole('button', { name: 'Horizontal clock layout' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '156px');
  await expect(page.getByRole('button', { name: 'Horizontal clock layout' })).toBeVisible();
  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  await expect(clock).not.toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '164px');
});

test('manages wake lock and fullscreen, including visibility changes', async ({ page }) => {
  await page.addInitScript(() => {
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Element.prototype.requestFullscreen = async function () {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    document.exitFullscreen = async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(screen, 'orientation', {
      configurable: true,
      value: { lock: async () => {}, unlock: () => {} },
    });

    let releaseCurrent = async () => {};
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          const events = new EventTarget();
          let released = false;
          const sentinel = {
            addEventListener: events.addEventListener.bind(events),
            get released() {
              return released;
            },
            release: async () => {
              released = true;
              events.dispatchEvent(new Event('release'));
            },
          };
          releaseCurrent = sentinel.release;
          return sentinel;
        },
      },
    });
    window.addEventListener('test-release-wake-lock', () => {
      void releaseCurrent();
    });
  });
  await page.goto('/');
  await openSettings(page);

  const screenToggle = page.getByRole('button', { name: 'Keep screen awake' });
  const fullscreenToggle = page.getByRole('button', { name: 'Fullscreen' });

  await screenToggle.click();
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    window.dispatchEvent(new Event('test-release-wake-lock'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
  await screenToggle.click();
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'false');

  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => document.exitFullscreen());
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'false');
});

test('saves font sizes separately for portrait and landscape screen orientations', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });
  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });

  await expect(clock).toHaveCSS('font-size', '160px');
  await increase.click();
  await increase.click();
  await increase.click();
  await expect(clock).toHaveCSS('font-size', '172px');

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(clock).toHaveCSS('font-size', '160px');
  await decrease.click();
  await decrease.click();
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '148px');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(clock).toHaveCSS('font-size', '172px');

  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '172px');

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(clock).toHaveCSS('font-size', '148px');

  await page.getByRole('textbox', { name: 'Profile name' }).fill('Phone');
  await page.getByRole('button', { name: 'Save size profile' }).click();
  await expect(profiles).toHaveValue('Phone');

  await increase.click();
  await expect(clock).toHaveCSS('font-size', '152px');
  await expect(profiles).toHaveValue('Phone');
  await expect(
    page.getByRole('group', { name: 'Unsaved changes to Phone' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Revert size profile changes' }).click();
  await expect(clock).toHaveCSS('font-size', '148px');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(clock).toHaveCSS('font-size', '172px');
});

test('saves clock layout separately for portrait and landscape screen orientations', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  await expect(clock).not.toHaveClass(/horizontal/);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(clock).toHaveClass(/horizontal/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(clock).not.toHaveClass(/horizontal/);

  await page.reload();
  await openSettings(page);
  await expect(clock).not.toHaveClass(/horizontal/);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(clock).toHaveClass(/horizontal/);
});

test('remembers the selected profile across reloads even when two profiles have identical settings', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:05.000Z') });
  await page.goto('/');
  await openSettings(page);

  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });
  const profileName = page.getByRole('textbox', { name: 'Profile name' });
  const saveButton = page.getByRole('button', { name: 'Save size profile' });

  await profileName.fill('Alpha');
  await saveButton.click();
  await profileName.fill('Beta');
  await saveButton.click();
  await expect(profiles).toHaveValue('Beta');

  await profiles.selectOption('Alpha');
  await expect(profiles).toHaveValue('Alpha');

  await page.reload();
  await openSettings(page);
  await expect(profiles).toHaveValue('Alpha');
});

test('saves font sizes separately in normal and fullscreen modes, inheriting initial size', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Element.prototype.requestFullscreen = async function () {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    document.exitFullscreen = async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => ({
          addEventListener: () => {},
          released: false,
          release: async () => {},
        }),
      },
    });
  });
  await page.goto('/');
  await openSettings(page);

  const clock = page.locator('.clock');
  const fullscreenToggle = page.getByRole('button', { name: 'Fullscreen' });
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });

  await increase.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'true');
  // Inherits 164px from normal mode on first entry into fullscreen
  await expect(clock).toHaveCSS('font-size', '164px');
  await decrease.click();
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '156px');
  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(clock).toHaveCSS('font-size', '164px');

  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '164px');
  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(clock).toHaveCSS('font-size', '156px');
});

test('reports when screen wake lock is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto('/');
  await openSettings(page);

  await page.getByRole('button', { name: 'Keep screen awake' }).click();
  const alert = page.locator('.status-alert[role="alert"]');
  await expect(alert).toContainText('not supported');
  await page.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(alert).not.toBeVisible();
});

test('reports a denied wake-lock request', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          throw new DOMException('Permission denied', 'NotAllowedError');
        },
      },
    });
  });
  await page.goto('/');
  await openSettings(page);

  const screenToggle = page.getByRole('button', { name: 'Keep screen awake' });
  await screenToggle.click();
  const alert = page.locator('.status-alert[role="alert"]');
  await expect(alert).toContainText('Unable to keep the screen awake');
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'false');
});

test('locks orientation to match layout and preserves manually enabled wake lock', async ({ page }) => {
  await page.addInitScript(() => {
    const lockedOrientations: string[] = [];
    (window as unknown as { __lockedOrientations: string[] }).__lockedOrientations =
      lockedOrientations;

    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Element.prototype.requestFullscreen = async function () {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    document.exitFullscreen = async () => {
      fullscreenElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(screen, 'orientation', {
      configurable: true,
      value: {
        lock: async (orientation: string) => {
          lockedOrientations.push(orientation);
        },
        unlock: () => {},
      },
    });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          const events = new EventTarget();
          let released = false;
          return {
            addEventListener: events.addEventListener.bind(events),
            get released() {
              return released;
            },
            release: async () => {
              released = true;
              events.dispatchEvent(new Event('release'));
            },
          };
        },
      },
    });
  });
  await page.goto('/');
  await openSettings(page);

  const screenToggle = page.getByRole('button', { name: 'Keep screen awake' });
  const fullscreenToggle = page.getByRole('button', { name: 'Fullscreen' });
  await screenToggle.click();
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');

  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __lockedOrientations: string[] })
          .__lockedOrientations,
    ),
  ).toEqual(['portrait']);

  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __lockedOrientations: string[] })
            .__lockedOrientations,
      ),
    )
    .toEqual(['portrait', 'landscape']);

  await page.evaluate(() => document.exitFullscreen());
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
});

test('reacquires wake lock when fullscreen starts during a release', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });
    Element.prototype.requestFullscreen = async function () {
      fullscreenElement = document.documentElement;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    Object.defineProperty(screen, 'orientation', {
      configurable: true,
      value: { lock: async () => {}, unlock: () => {} },
    });

    let completeRelease: (() => void) | undefined;
    let requests = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          requests += 1;
          document.documentElement.dataset.wakeLockRequests = String(requests);
          const events = new EventTarget();
          let released = false;
          return {
            addEventListener: events.addEventListener.bind(events),
            get released() {
              return released;
            },
            release: () =>
              new Promise<void>((resolve) => {
                completeRelease = () => {
                  released = true;
                  events.dispatchEvent(new Event('release'));
                  resolve();
                };
              }),
          };
        },
      },
    });
    window.addEventListener('test-complete-release', () => completeRelease?.());
  });
  await page.goto('/');
  await openSettings(page);

  const screenToggle = page.getByRole('button', { name: 'Keep screen awake' });
  const fullscreenToggle = page.getByRole('button', { name: 'Fullscreen' });
  await screenToggle.click();
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
  await screenToggle.click();
  await expect(screenToggle).toBeDisabled();
  await fullscreenToggle.click();
  await expect(fullscreenToggle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('test-complete-release')));

  await expect(screenToggle).toBeEnabled();
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-wake-lock-requests', '2');
});

test('loads the clock again without a network connection', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.locator('.clock > span').first()).toHaveText(/^\d{2}$/);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.clock > span').first()).toHaveText(/^\d{2}$/);
  await openSettings(page);
  await expect(page.getByRole('button', { name: 'Increase font size' })).toBeVisible();
});

test('serves installable icons and lets the old Angular worker unregister', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest: { icons: { src: string; sizes: string }[] } = await response.json();
  const installIcons = manifest.icons.filter((icon) =>
    ['192x192', '512x512'].includes(icon.sizes),
  );
  expect(installIcons).toHaveLength(2);
  for (const icon of installIcons) {
    const iconResponse = await request.get(`/${icon.src.replace(/^\/+/, '')}`);
    expect(iconResponse.ok()).toBe(true);
    expect(iconResponse.headers()['content-type']).toMatch(/^image\/png/);
  }
  expect((await request.get('/ngsw.json')).status()).toBe(404);
});
