import path from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, hook, showCategory } from './fixtures';

// FINAL3 Part A: leftovers from FIX1. (A2 the Pexels endpoint and A4 stock
// never restoring media moved to studio-m1-stock: stock is owner-provided.)
const nestedClip = async (page: Page) => {
  const { project, session } = await hook(page);
  return project.compositions
    .find((c) => c.id === session.compositionId)!
    .tracks.flatMap((track) => track.clips)
    .find((clip) => (clip.metadata as { nested?: unknown }).nested)!;
};
const timelineClip = (page: Page, layerId: string) =>
  page.locator(
    `#timeline-foundation .timeline-clip[data-action="clip"][data-id="${layerId}"]`,
  );

test('[FN3-004] a selected nested clip has Effects and Speed tabs: an effect applies to the whole nest, 2x halves its length; enter and leave still work', async ({
  page,
}) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => '__AIVE__' in window)).toBe(true);
  const { project, session } = await hook(page);
  const scene = project.compositions.find(
    (c) => c.id === session.compositionId,
  )!;
  const top = new Set(scene.layers.map((layer) => layer.id));
  const picks = [...scene.tracks]
    .filter((track) => track.type !== 'audio' && !track.locked)
    .sort((a, b) => a.order - b.order)
    .map((track) => track.clips.find((clip) => top.has(clip.layerId)))
    .filter((clip) => !!clip)
    .slice(0, 2)
    .map((clip) => clip!.layerId);
  await timelineClip(page, picks[0]!).click();
  await timelineClip(page, picks[1]!).click({ modifiers: ['Shift'] });
  await timelineClip(page, picks[1]!).click({ button: 'right' });
  await page.locator('.timeline-menu [data-command="nest-clips"]').click();
  const nest = await nestedClip(page);
  await timelineClip(page, nest.layerId).click({ position: { x: 30, y: 8 } });
  await expect
    .poll(async () => (await hook(page)).session.selectedIds)
    .toEqual([nest.layerId]);
  const rail = page.locator('#rail-right');
  await expect(rail.locator('[data-section="Effects"]')).toBeVisible();
  await expect(rail.locator('[data-section="Speed"]')).toBeVisible();
  // Effects: one tile applies to the nested clip (everything inside).
  await rail.locator('[data-section="Effects"]').click();
  const tile = page.locator('#right-section .fx-tile:not([data-tile="none"])');
  await tile.first().click();
  await expect
    .poll(async () => {
      const clip = await nestedClip(page);
      return (
        (clip.metadata as { fx?: { stack?: unknown[] } }).fx?.stack?.length ?? 0
      );
    })
    .toBe(1);
  // Speed: 2x halves the nested clip; reverse and freeze are not offered.
  await rail.locator('[data-section="Speed"]').click();
  await expect(page.locator('[data-action="right-reverse"]')).toHaveCount(0);
  const before = (await nestedClip(page)).duration;
  await page.locator('#right-section .right-speed [data-speed="2"]').click();
  await expect.poll(async () => (await nestedClip(page)).speed).toBe(2);
  expect((await nestedClip(page)).duration).toBeCloseTo(before / 2, 5);
  // Enter and leave still work.
  await timelineClip(page, nest.layerId).dblclick();
  await expect(page.locator('#nest-bar')).toBeVisible();
  await page.locator('#nest-bar [data-action="nest-exit"]').click();
  await expect(page.locator('#nest-bar')).toBeHidden();
  await page.screenshot({ path: 'reports/final3/a3-nest-speed.png' });
});

test('[FN3-003] an audio clip and a video with sound nest together and still sound while playing', async ({
  page,
  openFixtureProject,
}) => {
  await page.goto('/');
  await openFixtureProject('av-sync.json');
  await showCategory(page, 'Media');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#import-media').click();
  await (
    await chooser
  ).setFiles(
    ['video_av_sync_flash_beep_720p.webm', 'audio_tone_440hz_3s.wav'].map(
      (name) => path.resolve('tests/fixtures/media', name),
    ),
  );
  await expect(page.locator('#media-import')).toBeHidden();
  const byClip = (id: string) =>
    page.locator(`.timeline-clip[data-clip-id="${id}"]`);
  await byClip('clip-av').click({ position: { x: 30, y: 10 } });
  await byClip('clip-tone').click({
    position: { x: 30, y: 10 },
    modifiers: ['Shift'],
  });
  await byClip('clip-tone').click({
    button: 'right',
    position: { x: 30, y: 10 },
  });
  await page.locator('.timeline-menu [data-command="nest-clips"]').click();
  await expect
    .poll(async () => (await hook(page)).history.labels.at(-1))
    .toBe('Nest clips');
  const nest = await nestedClip(page);
  const inside = (
    nest.metadata as { nested: { clips: { clip: { id: string } }[] } }
  ).nested.clips.map((record) => record.clip.id);
  expect(inside.sort()).toEqual(['clip-av', 'clip-tone']);
  await page.locator('[data-action="play"]').click();
  await expect
    .poll(
      async () =>
        (
          (await page.evaluate(() =>
            (
              window as unknown as {
                __AIVE__: {
                  getMedia(): { audio: { sources: { clipId: string }[] } };
                };
              }
            ).__AIVE__.getMedia(),
          )) as { audio: { sources: { clipId: string }[] } }
        ).audio.sources
          .map((source) => source.clipId)
          .sort(),
      { timeout: 10_000 },
    )
    .toEqual(['clip-av', 'clip-tone']);
  await page.locator('[data-action="play"]').click();
});
