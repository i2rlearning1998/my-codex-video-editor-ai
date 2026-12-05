// SPIKE ONLY: records the demo videos shown to the owner.
import path from 'node:path';
import fs from 'node:fs';
import { test, hook, showCategory, openRight } from './fixtures';
test.use({ video: { mode: 'on', size: { width: 1280, height: 627 } } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript({ path: path.resolve('e2e/spike/performer.js') });
  await page.addInitScript(() => { (window as any).__AIVE_E2E_FREECODE__ = 'fake'; });
});
const save = async (page: any, name: string) => {
  const v = page.video();
  await page.close();
  fs.mkdirSync('/tmp/live/spike', { recursive: true });
  await v.saveAs(`/tmp/live/spike/${name}.webm`);
};
test('show-A library to timeline then slider', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('nle-example.json');
  await showCategory(page, 'Media');
  await page.evaluate(async () => {
    const p = (window as any).__perf; p.setSpeed(1); p.setSkip(false);
    const rb = document.querySelectorAll('.timeline-nle-row')[1]!.getBoundingClientRect();
    p.tag('Agent 1 · asset lagata hai');
    await p.dragTo(document.querySelector('.media-card[data-name="Landscape photo"]') as HTMLElement, { x: rb.x + 700, y: rb.y + rb.height / 2 });
    await p.sleep(500);
    p.tag('Agent 1 · corners adjust');
  });
  await page.evaluate(async () => {
    const p = (window as any).__perf;
    await p.click(document.querySelector('#rail-right [data-section="Properties"]') as HTMLElement);
    await p.sleep(400);
    await p.slide(document.querySelector('#right-corners-slider') as HTMLInputElement, 45);
    await p.sleep(800);
  });
  await save(page, 'showA');
});
test('show-B code layer writing then controllers', async ({ page, openFixtureProject }) => {
  await page.goto('/');
  await openFixtureProject('code-layer.json');
  const spec = JSON.stringify({ version: 1, layers: [{ type: 'text', text: 'Hello', size: 96 }, { type: 'bar', y: 640, w: 800 }], animate: { in: 'rise', dur: 0.6 } }, null, 2).repeat(2);
  await page.evaluate(async (s) => { const p = (window as any).__perf; p.setSpeed(1); p.setSkip(false); await p.writing('Graphic likh raha hai (code)...', s, 260); }, spec);
  await page.evaluate(async () => { const p = (window as any).__perf; await p.click(document.querySelector('.timeline-clip[data-code="true"]') as HTMLElement); });
  await openRight(page, 'Code');
  await page.evaluate(async () => {
    const p = (window as any).__perf;
    const r = document.querySelector('.code-params input[type=range]') as HTMLInputElement;
    await p.slide(r, Number(r.min) + (Number(r.max) - Number(r.min)) * 0.8);
    await p.sleep(900);
  });
  await save(page, 'showB');
});
