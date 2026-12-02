import type { Page } from '@playwright/test';
import { test, expect, hook, showCategory, menuAction } from './fixtures';
import { MEDIA_HOST, proofConfig, stage } from './round-c1-helpers';

// STUDIO M1: stock comes only from the providers the owner set up in Admin
// (Platform Config; searches run on the server, which holds the keys). The
// editor never asks for an API key. These replace the older tests that typed
// Pexels / Pixabay / Iconify keys (F2-003, F2-004, FN3-002, FX1-005..007).
test.use({ viewport: { width: 1920, height: 1080 } });

const PLAN = {
  format: 'video-plan',
  version: 4,
  meta: { title: 'x' },
  scenes: [{ id: 'a', layers: [{ id: 't', kind: 'title', text: 'x' }] }],
};
const elements = (page: Page) => page.locator('#library-elements');
const panel = (page: Page) => elements(page).locator('.stock-panel');
const openTile = async (page: Page, tile: string) => {
  await showCategory(page, 'Elements');
  const back = elements(page).locator('[data-action="browse-back"]');
  while (await back.isVisible()) await back.click();
  await elements(page).locator(`[data-tile="${tile}"]`).click();
  if (tile === 'photos' || tile === 'videos')
    await elements(page).locator('.browse-chip[data-chip="stock"]').click();
};
type Asset = {
  id: string;
  type: string;
  width?: number;
  metadata: Record<string, unknown>;
};
const assets = async (page: Page) =>
  (await hook(page)).project.assets as unknown as Asset[];

test("[SM1-001] Photos from the owner's provider: search, add with the credit kept, credit in Media details, drag to the timeline; Charts and Frames stay disabled", async ({
  page,
}) => {
  await stage(page, PLAN);
  await page.goto('/');
  await showCategory(page, 'Elements');
  for (const tile of ['charts', 'frames', 'grids', '3d', 'animations'])
    await expect(
      elements(page).locator(`[data-tile="${tile}"]`),
    ).toBeDisabled();
  await openTile(page, 'photos');
  await panel(page).locator('.stock-search').fill('fort');
  const card = panel(page).locator('.stock-item').first();
  await expect(card.locator('.shelf-name')).toHaveText(
    /old stone fort history/,
  );
  await expect(card.locator('.stock-licence')).toBeVisible();
  const before = (await hook(page)).project.compositions[0]!.layers.length;
  await card.hover();
  await card.locator('[data-action="stock-plus"]').click();
  await expect
    .poll(async () =>
      (await assets(page)).some((asset) => asset.metadata.stockLicense),
    )
    .toBe(true);
  const stock = (await assets(page)).find(
    (asset) => asset.metadata.stockLicense,
  )!;
  expect((stock.metadata.stockLicense as { author: string }).author).toContain(
    'Fake Stock',
  );
  await expect
    .poll(async () => (await hook(page)).project.compositions[0]!.layers.length)
    .toBe(before + 1);
  await showCategory(page, 'Media');
  await page
    .locator(`[data-item-id="${stock.id}"]`)
    .first()
    .click({ button: 'right' });
  await page.locator('#media-menu [data-action="media-details"]').click();
  await expect(page.locator('.media-details')).toContainText('Fake Stock');
  await page.keyboard.press('Escape');
  // Drag a card to the timeline: a second clip at the drop time.
  await showCategory(page, 'Elements');
  const from = (await panel(page)
    .locator('.stock-card')
    .first()
    .boundingBox())!;
  const view = (await page
    .locator('#timeline-foundation .timeline-scroll')
    .boundingBox())!;
  const layers = (await hook(page)).project.compositions[0]!.layers.length;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 3);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 30, { steps: 3 });
  await page.mouse.move(view.x + view.width - 120, view.y + 30, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () => (await hook(page)).project.compositions[0]!.layers.length)
    .toBe(layers + 1);
});

test('[SM1-002] Adding photos, videos and icons never shows a Restored note and never undoes anything; an icon lands centred at 30 % of the canvas', async ({
  page,
}) => {
  await stage(page, PLAN);
  await page.goto('/');
  let restored = 0;
  await page.exposeFunction('__restoredSeen', () => restored++);
  await page.evaluate(() =>
    new MutationObserver(() => {
      for (const toast of document.querySelectorAll('.toast'))
        if (/Restored/.test(toast.textContent ?? ''))
          (window as unknown as { __restoredSeen(): void }).__restoredSeen();
    }).observe(document.body, { childList: true, subtree: true }),
  );
  const add = async (tile: string, query: string) => {
    await openTile(page, tile);
    await panel(page).locator('.stock-search').fill(query);
    const card = panel(page).locator('.stock-item').first();
    await expect(card).toBeVisible();
    const before = (await hook(page)).project.assets.length;
    await card.hover();
    await card.locator('[data-action="stock-plus"]').click();
    await expect
      .poll(async () => (await hook(page)).project.assets.length)
      .toBeGreaterThan(before);
    expect((await hook(page)).history.canRedo).toBe(false);
  };
  await add('photos', 'fort');
  await add('videos', 'river');
  await add('icons', 'pin');
  const state = await hook(page);
  const composition = state.project.compositions[0]!;
  const layer = composition.layers.find(
    (l) => l.id === state.session.selectedIds[0],
  )!;
  const asset = (await assets(page)).find((a) => a.id === layer.assetId)!;
  const width = (asset.width ?? 0) * layer.transform.scale.value[0];
  expect(width).toBeGreaterThanOrEqual(
    0.25 * Math.min(composition.width, composition.height),
  );
  const centre = layer.transform.position.value[0] + width / 2;
  expect(Math.abs(centre - composition.width / 2)).toBeLessThan(2);
  // Stickers list from the same owner provider.
  await openTile(page, 'stickers');
  await panel(page).locator('.stock-search').fill('star');
  await expect(panel(page).locator('.stock-item').first()).toBeVisible();
  expect(restored).toBe(0);
  await expect(page.locator('.toast', { hasText: 'Restored' })).toHaveCount(0);
});

test('[SM1-003] A blocked download says so on the card with Retry, and Retry adds it; the editor never crashes', async ({
  page,
}) => {
  await stage(page, PLAN);
  let blocked = true;
  await page.route(`https://${MEDIA_HOST}/files/**`, async (route) => {
    if (blocked) return route.fulfill({ status: 200, body: 'x' }); // no CORS headers
    return route.fallback();
  });
  await page.goto('/');
  await openTile(page, 'photos');
  await panel(page).locator('.stock-search').fill('fort');
  const card = panel(page).locator('.stock-item').first();
  await expect(card).toBeVisible();
  await card.hover();
  await card.locator('[data-action="stock-plus"]').click();
  const failed = card.locator('.stock-progress[data-state="error"]');
  await expect(failed).toBeVisible();
  await expect(page.locator('.editor-shell')).toBeVisible();
  blocked = false;
  await failed.locator('[data-action="stock-retry"]').click();
  await expect
    .poll(async () => (await assets(page)).some((a) => a.metadata.stockLicense))
    .toBe(true);
});

test('[SM1-004] No place to enter an API key anywhere: Settings has no keys tab, and with no provider set up the stock page says it is not available, with no key button', async ({
  page,
}) => {
  await stage(
    page,
    PLAN,
    proofConfig((c) => {
      for (const p of c.mediaProviders) p.enabled = false;
    }),
  );
  await page.goto('/');
  await openTile(page, 'photos');
  await expect(panel(page).locator('.stock-message')).toBeVisible();
  await expect(panel(page).locator('.stock-message button')).toHaveCount(0);
  await expect(panel(page).locator('.stock-message')).not.toContainText(/key/i);
  await menuAction(page, '#open-settings');
  const dialog = page.locator('.modal-dialog');
  await expect(dialog.locator('[data-settings-tab="keys"]')).toHaveCount(0);
  await expect(dialog.locator('.key-block[data-provider]')).toHaveCount(0);
  await expect(dialog.getByText(/api key/i)).toHaveCount(0);
});
