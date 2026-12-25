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

test('hides seconds and preserves a separate font size for that mode', async ({ page }) => {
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
  await expect(clock).toHaveCSS('font-size', '160px');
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

test('saves and applies named size profiles across display modes', async ({ page }) => {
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
  await decrease.click();
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await increase.click();
  await secondsToggle.click();
  await increase.click();

  await page.getByRole('textbox', { name: 'Profile name' }).fill('Desk');
  await page.getByRole('button', { name: 'Save size profile' }).click();
  await expect(profiles).toHaveValue('Desk');
  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '160px');
  await expect(profiles).toHaveValue('');
  await profiles.selectOption('Desk');
  await expect(clock).toHaveCSS('font-size', '164px');

  await page.getByRole('button', { name: 'Stacked clock layout' }).click();
  await secondsToggle.click();
  await expect(clock).toHaveCSS('font-size', '156px');
  await page.reload();
  await openSettings(page);
  await expect(clock).toHaveCSS('font-size', '156px');
  await profiles.selectOption('Desk');
  await increase.click();
  await expect(profiles).toHaveValue('');
  await profiles.selectOption('Desk');
  await expect(clock).toHaveCSS('font-size', '156px');
  await page.getByRole('button', { name: 'Horizontal clock layout' }).click();
  await expect(clock).toHaveClass(/horizontal/);
  await expect(clock).toHaveCSS('font-size', '164px');
  await secondsToggle.click();
  await expect(clock).toHaveCSS('font-size', '164px');
});

test('deletes a saved size profile and persists removal', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await openSettings(page);

  const profiles = page.getByRole('combobox', { name: 'Saved size profiles' });
  const deleteButton = page.getByRole('button', { name: 'Delete size profile' });
  const profileName = page.getByRole('textbox', { name: 'Profile name' });
  const saveButton = page.getByRole('button', { name: 'Save size profile' });

  await expect(deleteButton).toBeDisabled();
  await profileName.fill('Bedside');
  await saveButton.click();
  await expect(profiles).toHaveValue('Bedside');
  await expect(deleteButton).toBeEnabled();

  await deleteButton.click();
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
  const desktopOverflow = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(desktopOverflow).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(mobileOverflow).toBeLessThanOrEqual(0);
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

test('saves font sizes separately in normal and fullscreen modes', async ({ page }) => {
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
  await expect(clock).toHaveCSS('font-size', '160px');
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
