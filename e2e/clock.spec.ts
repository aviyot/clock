import { expect, test } from '@playwright/test';

test('displays local time and updates at the next second', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-02T03:04:59.000Z') });
  await page.goto('/');

  const digits = page.locator('.clock > span');
  await expect(digits).toHaveText(['03', '04', '59']);
  await page.clock.fastForward(1000);
  await expect(digits).toHaveText(['03', '05', '00']);
});

test('saves font size and hides and restores the controls', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');

  const clock = page.locator('.clock');
  const increase = page.getByRole('button', { name: 'Increase font size' });
  const decrease = page.getByRole('button', { name: 'Decrease font size' });

  await increase.click();
  await expect(clock).toHaveCSS('font-size', '164px');
  await page.reload();
  await expect(clock).toHaveCSS('font-size', '164px');

  await decrease.click();
  await expect(clock).toHaveCSS('font-size', '160px');
  await page.clock.fastForward(5000);
  await expect(increase).not.toBeVisible();
  await clock.click();
  await expect(increase).toBeVisible();
});

test('restarts the hide timer after each font size change', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');

  const increase = page.getByRole('button', { name: 'Increase font size' });

  await page.clock.fastForward(4000);
  await increase.click();
  await page.clock.fastForward(4000);
  await expect(increase).toBeVisible();
  await page.clock.fastForward(1000);
  await expect(increase).not.toBeVisible();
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

test('reports when screen wake lock is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: undefined,
    });
  });
  await page.goto('/');

  const dialog = page.waitForEvent('dialog');
  const click = page.getByRole('button', { name: 'Keep screen awake' }).click();
  const message = await dialog;
  expect(message.message()).toContain('not supported');
  await message.accept();
  await click;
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

  const screenToggle = page.getByRole('button', { name: 'Keep screen awake' });
  const dialog = page.waitForEvent('dialog');
  const click = screenToggle.click();
  const message = await dialog;
  expect(message.message()).toContain('Unable to keep the screen awake');
  await message.accept();
  await click;
  await expect(screenToggle).toHaveAttribute('aria-pressed', 'false');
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
