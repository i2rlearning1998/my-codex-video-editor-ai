import { test, expect, menuAction } from './fixtures';

test.use({ viewport: { width: 1920, height: 1080 } });

// FINAL2 U1: Settings (no place to enter an API key: owner rule 2026-12-02)
// and Appearance › Accent colour (kept per theme).
test('[F2-001] Settings has no keys tab or key field; offline engines show their status', async ({
  page,
}) => {
  await page.goto('/');
  await menuAction(page, '#open-settings');
  const dialog = page.locator('.modal-dialog');
  await expect(dialog.locator('[data-settings-tab="keys"]')).toHaveCount(0);
  await expect(dialog.locator('.key-block[data-provider]')).toHaveCount(0);
  // Offline engines.
  await dialog.locator('[data-settings-tab="offline"]').click();
  // FIX1 F3 (D-289): the offline voice is behind a flag (off), so it is
  // not listed; Whisper still is.
  await expect(dialog.locator('[data-engine="local-tts"]')).toHaveCount(0);
  await expect(dialog.locator('[data-engine="local-whisper"]')).toHaveCount(1);
  await page.screenshot({ path: 'reports/final-ui/u1-settings-offline.png' });
});

test('[F2-002] Accent colour: a light and a dark choice are kept separately, follow the theme switch and survive a reload; purple keeps the default tokens', async ({
  page,
}) => {
  await page.goto('/');
  const accent = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent')
        .trim(),
    );
  expect(await accent()).toBe('#7c5cff');
  await menuAction(page, '#open-settings');
  const dialog = page.locator('.modal-dialog');
  await dialog.locator('[data-settings-tab="appearance"]').click();
  await dialog
    .locator('[data-accent-mode="dark"][data-accent-id="teal"]')
    .click();
  await dialog
    .locator('[data-accent-mode="light"][data-accent-id="pink"]')
    .click();
  await expect.poll(accent).toBe('#2dd4bf');
  await page.screenshot({ path: 'reports/final-ui/u1-settings-accent.png' });
  await dialog.locator('#settings-done').click();
  await page.evaluate(() => {
    localStorage.setItem('aive.theme', 'light');
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect.poll(accent).not.toBe('#2dd4bf');
  // P2-R1: the editor (and its accent) starts after its login check.
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'pink');
  await page.evaluate(() => localStorage.setItem('aive.theme', 'dark'));
  await page.reload();
  await expect.poll(accent).toBe('#2dd4bf');
});
