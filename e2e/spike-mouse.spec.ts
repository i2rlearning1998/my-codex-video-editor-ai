// SPIKE ONLY (branch spike-mouse). Not part of the ledger; do not merge.
import path from 'node:path';
import { test, expect, hook, showCategory, openRight } from './fixtures';

test.use({ video: { mode: 'on', size: { width: 1280, height: 627 } } });
const OUT = '/tmp/live/spike';
const perf = (page: import('@playwright/test').Page) => ({
  call: <T,>(fn: string, ...args: unknown[]) =>
    page.evaluate(([f, a]) => (window as any).__perf[f as string](...(a as unknown[])), [fn, args] as const) as Promise<T>,
});
const results: Record<string, unknown> = {};

test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: path.resolve('e2e/spike/performer.js') });
  await page.addInitScript(() => {
    (window as any).__AIVE_E2E_FREECODE__ = 'fake';
  });
});

const counts = async (page: import('@playwright/test').Page) => {
  const p = (await hook(page)).project.compositions[0]!;
  return {
    clips: p.tracks.reduce((n, t) => n + t.clips.length, 0),
    layers: p.layers.length,
  };
};

test('T1 library card -> timeline lane (real drag path), 3 speeds + undo', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('nle-example.json');
  await showCategory(page, 'Media');
  const before = (await hook(page)).project;
  const row = page.locator('.timeline-nle-row').nth(1);
  const out: Record<string, unknown> = {};
  for (const [mode, speed, skip] of [['normal', 1, false], ['fast', 0.3, false], ['skip', 1, true]] as const) {
    await page.evaluate(([s, k]) => { const p = (window as any).__perf; p.setSpeed(s); p.setSkip(k); p.clearLog(); }, [speed, skip] as const);
    const card = page.locator('.media-card[data-name="Landscape photo"]');
    const rb = (await row.boundingBox())!;
    const to = { x: rb.x + 700, y: rb.y + rb.height / 2 };
    const c0 = await counts(page);
    const dt = await page.evaluate(async ([tx, ty]) => {
      const p = (window as any).__perf;
      const el = document.querySelector('.media-card[data-name="Landscape photo"]') as HTMLElement;
      return await p.time('drag', () => p.dragTo(el, { x: tx, y: ty }));
    }, [to.x, to.y] as const);
    if (mode === 'normal') await page.screenshot({ path: `${OUT}/t1_after_normal.png` });
    const c1 = await counts(page);
    const labels = (await hook(page)).history.labels;
    out[mode] = { ms: dt, clipsAdded: c1.clips - c0.clips, lastLabel: labels.at(-1), histLen: labels.length };
    await page.locator('#undo').click();
    const afterUndo = (await hook(page)).project;
    out[mode + '_undoRestores'] = JSON.stringify(afterUndo) === JSON.stringify(before);
  }
  results.T1 = out;
  console.log('T1', JSON.stringify(out));
});

test('T2 slider: ghost mouse to thumb, value streams, one commit, undo', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('nle-example.json');
  await page.locator('[data-clip-id="clip-a"]').first().click();
  await openRight(page);
  const before = (await hook(page)).project;
  const h0 = (await hook(page)).history.labels.length;
  const out: Record<string, unknown> = {};
  for (const [mode, speed, skip] of [['normal', 1, false], ['fast', 0.3, false], ['skip', 1, true]] as const) {
    await page.evaluate(([s, k]) => { const p = (window as any).__perf; p.setSpeed(s); p.setSkip(k); }, [speed, skip] as const);
    const start = (await hook(page)).history.labels.length;
    const dt = await page.evaluate(async () => {
      const p = (window as any).__perf;
      const r = document.querySelector('#right-corners-slider') as HTMLInputElement;
      return await p.time('slide', () => p.slide(r, 40));
    });
    const labels = (await hook(page)).history.labels;
    out[mode] = { ms: dt, historyEntriesAdded: labels.length - start, lastLabel: labels.at(-1) };
    if (mode === 'normal') await page.screenshot({ path: `${OUT}/t2_after_normal.png` });
    await page.locator('#undo').click();
  }
  out.undoRestores = JSON.stringify((await hook(page)).project) === JSON.stringify(before);
  results.T2 = out;
  console.log('T2', JSON.stringify(out));
});

test('T3 code layer: "writing" overlay (no mouse), then ghost mouse adjusts its controllers', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('code-layer.json');
  const clip = page.locator('.timeline-clip[data-code="true"]');
  await expect(clip).toHaveCount(1);
  const spec = JSON.stringify({ version: 1, layers: [{ type: 'text', text: 'Hello', font: 'Inter', size: 96 }, { type: 'bar', y: 640, w: 800, h: 12 }], animate: { in: 'rise', ease: 'out-cubic', dur: 0.6 } }, null, 2).repeat(3);
  const out: Record<string, unknown> = {};
  await page.evaluate(() => { const p = (window as any).__perf; p.setSpeed(1); p.setSkip(false); });
  out.writing_ms = await page.evaluate(async (s) => { const p = (window as any).__perf; return await p.time('writing', () => p.writing('Writing the graphic...', s)); }, spec);
  await page.screenshot({ path: `${OUT}/t3_writing_done.png` });
  await page.evaluate(async () => { const p = (window as any).__perf; const el = document.querySelector('.timeline-clip[data-code="true"]') as HTMLElement; await p.click(el); });
  await openRight(page, 'Code');
  const params = page.locator('.code-params input[type=range]').first();
  out.controllers_visible = await params.count();
  if (out.controllers_visible) {
    const start = (await hook(page)).history.labels.length;
    out.slide_ms = await page.evaluate(async () => {
      const p = (window as any).__perf;
      const r = document.querySelector('.code-params input[type=range]') as HTMLInputElement;
      const target = Number(r.min) + (Number(r.max) - Number(r.min)) * 0.8;
      return await p.time('slide', () => p.slide(r, target));
    });
    const t0 = Date.now();
    let added = 0;
    while (Date.now() - t0 < 8000) {
      added = (await hook(page)).history.labels.length - start;
      if (added) break;
      await page.waitForTimeout(100);
    }
    out.commit_delay_after_release_ms = Date.now() - t0;
    out.historyEntriesAdded = added;
    out.lastLabel = (await hook(page)).history.labels.at(-1);
    await page.locator('#undo').click();
    out.undoOneStepRestores = (await hook(page)).history.labels.length === start;
    await page.screenshot({ path: `${OUT}/t3_params.png` });
  }
  results.T3 = out;
  console.log('T3', JSON.stringify(out));
});

test('T4 two agents at once on the real drag path (do they collide?)', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('nle-example.json');
  await showCategory(page, 'Media');
  await page.evaluate(() => { const p = (window as any).__perf; p.setSpeed(0.5); p.setSkip(false); });
  const c0 = await counts(page);
  const rows = await page.locator('.timeline-nle-row').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { y: r.y + r.height / 2, x: r.x }; }));
  const res = await page.evaluate(async (rws) => {
    const p = (window as any).__perf;
    const a = document.querySelector('.media-card[data-name="Landscape photo"]') as HTMLElement;
    const b = document.querySelector('.media-card[data-name="Footage 1080p"]') as HTMLElement;
    const t0 = performance.now();
    await Promise.all([
      p.dragTo(a, { x: rws[1].x + 900, y: rws[1].y }),
      p.dragTo(b, { x: rws[0].x + 1100, y: rws[0].y }),
    ]);
    return Math.round(performance.now() - t0);
  }, rows);
  const c1 = await counts(page);
  const out = { wall_ms: res, expectedClips: 2, clipsAdded: c1.clips - c0.clips };
  results.T4 = out;
  console.log('T4', JSON.stringify(out));
});


test('T5 a 30-action mini reel (10 library drags + 20 slider moves) at 3 speeds, with frame rate', async ({ page, openFixtureProject }) => {
  test.setTimeout(240_000);
  const out: Record<string, unknown> = {};
  for (const [mode, speed, skip] of [['normal', 1, false], ['fast', 0.3, false], ['skip', 1, true]] as const) {
    await page.goto('/');
    await openFixtureProject('nle-example.json');
    await showCategory(page, 'Media');
    const c0 = await counts(page);
    const h0 = (await hook(page)).history.labels.length;
    const rows = await page.locator('.timeline-nle-row').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { y: r.y + r.height / 2, x: r.x }; }));
    const res = await page.evaluate(async ([sp, sk, rws]) => {
      const p = (window as any).__perf; p.setSpeed(sp); p.setSkip(sk);
      const frames: number[] = []; let last = performance.now(); let run = true;
      const loop = (n: number) => { frames.push(n - last); last = n; if (run) requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) {
        const el = document.querySelector('.media-card[data-name="Landscape photo"]') as HTMLElement;
        // re-read the lane position right before every action (layout moves)
        const rowEls = [...document.querySelectorAll('.timeline-nle-row')];
        const rb = rowEls[i % 2]!.getBoundingClientRect();
        await p.dragTo(el, { x: rb.x + 1000 + i * 70, y: rb.y + rb.height / 2 }, { approach: 500, carry: 700 });
        // two slider moves after each drop (on the selected layer's corners slider if shown)
        const r = document.querySelector('#right-corners-slider') as HTMLInputElement | null;
        if (r) { await p.slide(r, 10 + i * 3, { approach: 300, carry: 400 }); await p.slide(r, 5 + i * 2, { approach: 200, carry: 300 }); }
      }
      const total = performance.now() - t0; run = false;
      const sorted = [...frames].sort((a, b) => a - b);
      return { total: Math.round(total), frames: frames.length, avgFrameMs: Math.round((frames.reduce((a, b) => a + b, 0) / frames.length) * 10) / 10, p95FrameMs: Math.round(sorted[Math.floor(sorted.length * 0.95)]! * 10) / 10, over50: frames.filter((f) => f > 50).length };
    }, [speed, skip, rows] as const);
    const c1 = await counts(page);
    const labels = (await hook(page)).history.labels;
    out[mode] = { ...res, clipsAdded: c1.clips - c0.clips, historyEntries: labels.length - h0, sliderEntries: labels.filter((l) => /corner/i.test(l)).length, tally: labels.slice(h0).reduce((m: Record<string, number>, l) => ((m[l] = (m[l] ?? 0) + 1), m), {}) };
  }
  results.T5 = out;
  console.log('T5', JSON.stringify(out));
});

test.afterAll(async () => {
  const fs = await import('node:fs');
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
});
