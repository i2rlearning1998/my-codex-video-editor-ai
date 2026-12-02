import { test, expect, showCategory } from './fixtures';

// STUDIO M1: the library follows the template the host has open. With a
// template type known, the browse panel shows a "Show all" switch; without
// one it does not (the editor on its own lists everything).
test.use({ viewport: { width: 1920, height: 1080 } });

test('[SM1-024] the Show all switch appears only when the host names a template type, and it can be turned on and off', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__AIVE_E2E_HOST__ = {
      userId: 'tester',
      context: { category: 'video', type: 'reel' },
    };
  });
  await page.goto('/');
  await showCategory(page, 'Elements');
  const panel = page.locator('#library-elements');
  const box = panel.locator('[data-action="library-show-all"]');
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(box).not.toBeChecked();
});

test('[SM1-025] with no host context there is no Show all switch', async ({
  page,
}) => {
  await page.goto('/');
  await showCategory(page, 'Elements');
  // The switch is built into the panel but stays hidden without a host context.
  await expect(
    page.locator('#library-elements [data-action="library-show-all"]'),
  ).toBeHidden();
});
