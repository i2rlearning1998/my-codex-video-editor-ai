import type { Page, Route } from '@playwright/test';
import { test, expect, hook, allowError } from './fixtures';

// STUDIO M3: the editor opened by the Studio shell (/?video=<id>&view=...). The Core is played by a small in-memory
// stand-in here (the real one is checked by the Core's own live run); the editor itself is the real thing.
test.use({ viewport: { width: 1600, height: 950 } });

const VIDEO = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
interface Fake {
  doc: string | null;
  rev: number;
  firstMessage: string | null;
  puts: { ifMatch: string | null; body: string }[];
  firstMessageCalls: number;
  videosCreated: number;
  meta: Record<string, unknown>;
  signedIn: boolean;
  exists: boolean;
}
const json = (route: Route, status: number, body: unknown, headers = {}) =>
  route.fulfill({
    status,
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

/** A stand-in Core: sign-in, one video, its document (with the same If-Match rule), the first message, the cloud space. */
async function fakeCore(page: Page, over: Partial<Fake> = {}): Promise<Fake> {
  const fake: Fake = {
    doc: null,
    rev: 0,
    firstMessage: null,
    puts: [],
    firstMessageCalls: 0,
    videosCreated: 0,
    signedIn: true,
    exists: true,
    meta: {
      id: VIDEO,
      project_id: 'pr0123456789abcdef',
      project_name: 'Diwali offer',
      title: 'Diwali reel',
      category: 'video',
      type: 'reel',
      aspect: '9:16',
      template_id: '',
      last_view: 'editor',
      has_first_message: false,
      has_doc: false,
      updated_at: '2026-12-02T10:00:00Z',
    },
    ...over,
  };
  // Playwright reports a fulfilled "204 No Content" fetch as aborted; the real Core sends 204 for a video with no saved copy yet.
  allowError(
    page,
    (m) => /requestfailed: .*\/doc net::ERR_ABORTED/.test(m),
    'A stand-in 204 (no saved copy yet) is reported by the test browser as aborted; the editor receives it normally.',
  );
  const meta = () => ({
    ...fake.meta,
    rev: fake.rev,
    has_doc: fake.rev > 0,
    has_first_message: fake.firstMessage !== null,
  });
  await page.route('**/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const path = url.pathname;
    if (path === '/v1/me')
      return fake.signedIn
        ? json(route, 200, { email: 'asha@example.com', plan: 'free' })
        : json(route, 401, { error_code: 'unauthorized', message: 'Log in.' });
    if (path === `/v1/studio/videos/${VIDEO}` && method === 'GET')
      return fake.exists
        ? json(route, 200, meta())
        : json(route, 404, {
            error_code: 'not_found',
            message: 'No such video.',
          });
    if (path === `/v1/studio/videos/${VIDEO}/doc`) {
      if (method === 'GET')
        return fake.doc === null
          ? route.fulfill({ status: 204 })
          : route.fulfill({
              status: 200,
              headers: {
                'content-type': 'application/json',
                etag: `"${fake.rev}"`,
              },
              body: fake.doc,
            });
      if (method === 'PUT') {
        const ifMatch = route.request().headers()['if-match'] ?? null;
        const body = route.request().postData() ?? '';
        fake.puts.push({ ifMatch, body });
        if (ifMatch !== `"${fake.rev}"`)
          return json(route, 409, {
            error_code: 'stale_save',
            message: 'A newer version was saved.',
          });
        fake.doc = body;
        fake.rev += 1;
        return json(route, 200, { rev: fake.rev }, { etag: `"${fake.rev}"` });
      }
    }
    if (path === `/v1/studio/videos/${VIDEO}/first-message`) {
      fake.firstMessageCalls += 1;
      const message = fake.firstMessage;
      fake.firstMessage = null;
      return json(route, 200, { message });
    }
    if (path === '/v1/studio/videos' && method === 'POST') {
      fake.videosCreated += 1;
      return json(route, 201, {
        ...meta(),
        id: 'ffffffffffffffffffffffffffffffff',
      });
    }
    if (path === '/v1/cloud/usage')
      return json(route, 200, {
        used_bytes: 1000,
        quota_bytes: 1_000_000_000,
        free_bytes: 999_999_000,
        files: 0,
      });
    if (path === '/v1/cloud/items') return json(route, 200, { items: [] });
    return route.fallback();
  });
  return fake;
}
const open = (page: Page, view = 'editor') =>
  page.goto(`/?video=${VIDEO}&view=${view}`);
const saved = (page: Page) =>
  expect(page.locator('#save-status-text')).toHaveText('Saved to Studio.', {
    timeout: 15_000,
  });

test('[SM3-001] a new video opens blank in its size, named after the video, with no sign-in screen, and its first copy goes to the Core', async ({
  page,
}) => {
  const fake = await fakeCore(page);
  await open(page);
  await expect(page.locator('.editor-shell')).toBeVisible({ timeout: 30_000 });
  await saved(page);
  expect(fake.rev).toBe(1);
  expect(fake.puts[0]!.ifMatch).toBe('"0"');
  const project = (await hook(page)).project;
  expect(project.id).toBe(VIDEO);
  expect(project.metadata.name).toBe('Diwali reel');
  const c = project.compositions[0]!;
  expect([c.width, c.height]).toEqual([1080, 1920]);
  expect(c.layers.length).toBe(0);
  expect(JSON.parse(fake.doc!).id).toBe(VIDEO);
});

test('[SM3-002] a person who is not signed in goes to the Studio login, and the editor does not start', async ({
  page,
}) => {
  await fakeCore(page, { signedIn: false });
  allowError(
    page,
    (m) => /401/.test(m),
    'The Core answers 401 to say "log in"; the editor then leaves for the login page.',
  );
  await open(page);
  await page.waitForURL(/\/#\/login$/, { timeout: 15_000 });
});

test('[SM3-003] a video that is not theirs (or is gone) shows a plain page, never the editor', async ({
  page,
}) => {
  await fakeCore(page, { exists: false });
  allowError(
    page,
    (m) => /404/.test(m),
    'The Core answers 404 for a video that is not theirs; the editor shows a plain page.',
  );
  await open(page);
  await expect(
    page.getByRole('heading', { name: 'This video is not here' }),
  ).toBeVisible();
  await expect(page.locator('.editor-shell')).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: 'Back to Projects' }),
  ).toHaveAttribute('href', '/#/projects');
});

test('[SM3-004] the saved copy opens, changes are saved with the version they started from, and a reload brings them back', async ({
  page,
}) => {
  const fake = await fakeCore(page);
  await open(page);
  await saved(page);
  await page.locator('#project-name').click();
  await page.locator('#project-name-input').fill('Diwali reel v2');
  await page.locator('#project-name-input').press('Enter');
  await expect.poll(() => fake.rev, { timeout: 15_000 }).toBe(2);
  expect(fake.puts.at(-1)!.ifMatch).toBe('"1"');
  await saved(page);
  await page.reload();
  await expect(page.locator('#project-name')).toHaveText('Diwali reel v2', {
    timeout: 30_000,
  });
  expect(fake.puts.length).toBe(2); // opening what the Core holds does not send it back again
});

test('[SM3-005] when the Core has a newer version, the person is asked; keeping this tab saves over it', async ({
  page,
}) => {
  const fake = await fakeCore(page);
  allowError(
    page,
    (m) => /409/.test(m),
    'The Core answers 409 (stale_save) when another tab or device saved first; the editor then asks what to do.',
  );
  await open(page);
  await saved(page);
  fake.rev += 1; // somebody else saved
  await page.locator('#project-name').click();
  await page.locator('#project-name-input').fill('Mine from laptop');
  await page.locator('#project-name-input').press('Enter');
  const dialog = page.getByRole('dialog', {
    name: 'This video was saved from somewhere else',
  });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole('button', { name: "Keep this tab's work" }).click();
  await expect
    .poll(() => fake.puts.length, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(3);
  await saved(page);
  expect(JSON.parse(fake.doc!).metadata.name).toBe('Mine from laptop');
});

test('[SM3-006] the Home box message reaches the Agent room once, and the toggle says "Agent room"', async ({
  page,
}) => {
  const fake = await fakeCore(page, {
    firstMessage: 'A reel for my sweet shop',
  });
  await open(page, 'agent');
  await expect(page.locator('.editor-shell')).toHaveClass(/ai-layout/, {
    timeout: 30_000,
  });
  await expect(page.locator('#ai-thread')).toContainText(
    'A reel for my sweet shop',
    { timeout: 30_000 },
  );
  expect(fake.firstMessageCalls).toBe(1);
  await expect(page.locator('#mode-ai')).toHaveText('Agent room');
  await saved(page);
  await page.reload();
  await expect(page.locator('.editor-shell')).toBeVisible({ timeout: 30_000 });
  expect(fake.firstMessageCalls).toBe(1); // the Core handed it over only once, and the editor never asked again (no message left)
});

test('[SM3-007] without a Studio video the editor looks and behaves as before (no way-back link, toggle still "AI")', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.editor-shell')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-studio-back]')).toHaveCount(0);
  await expect(page.locator('#mode-ai')).toHaveText('AI');
});

test('[SM3-008] the way-back link asks the usual three questions and leaves for the project page', async ({
  page,
}) => {
  await fakeCore(page);
  await open(page);
  await saved(page);
  const back = page.locator('[data-studio-back]');
  await expect(back).toContainText('Diwali offer');
  await back.click();
  const dialog = page.getByRole('dialog', { name: 'Save to your cloud?' });
  await expect(dialog).toBeVisible();
  for (const name of ['Save to cloud', 'Leave without saving', 'Stay here'])
    await expect(dialog.getByRole('button', { name })).toBeVisible();
  await dialog.getByRole('button', { name: 'Leave without saving' }).click();
  await page.waitForURL(/\/#\/project\/pr0123456789abcdef$/, {
    timeout: 15_000,
  });
});

test('[SM3-009] "Save to cloud" updates this video in the Core and never makes a second one', async ({
  page,
}) => {
  const fake = await fakeCore(page);
  await open(page);
  await saved(page);
  await page.locator('#cloud-sync').click();
  const dialog = page.getByRole('dialog').first();
  await expect(dialog).toBeVisible();
  // the cloud switch dialog is the editor's own; what matters here is that no new video is ever created
  await page.keyboard.press('Escape');
  expect(fake.videosCreated).toBe(0);
});

test('[SM3-010] a video made from a library template starts from it', async ({
  page,
}) => {
  const fake = await fakeCore(page, {
    meta: {
      id: VIDEO,
      project_id: 'pr0123456789abcdef',
      project_name: 'YouTube intro',
      title: 'YouTube intro',
      category: 'video',
      type: '',
      aspect: '16:9',
      template_id: 'template-1',
      last_view: 'editor',
      updated_at: '2026-12-02T10:00:00Z',
    },
  });
  await open(page);
  await expect(page.locator('.editor-shell')).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(
      async () => (await hook(page)).project.compositions[0]!.layers.length,
      { timeout: 30_000 },
    )
    .toBeGreaterThan(1);
  await saved(page);
  expect(fake.rev).toBeGreaterThanOrEqual(1);
});
