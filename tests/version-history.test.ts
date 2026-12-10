import { describe, expect, it } from 'vitest';
import { createExampleProject } from '../src/ui/example';
import { MemoryBackend } from '../src/persistence/projects';
import {
  AUTO_INTERVAL_MS,
  KEEP_AUTO,
  VersionHistory,
} from '../src/persistence/version-history';

const ticking = (start = Date.UTC(2026, 9, 29, 10, 0, 0)) => {
  let t = start;
  const now = () => new Date(t);
  return { now, advance: (ms: number) => (t += ms) };
};
const base = createExampleProject();
const renamed = (name: string) => {
  const p = JSON.parse(JSON.stringify(base)) as typeof base;
  p.metadata = { ...p.metadata, name };
  return p;
};

describe('[M14] Version history', () => {
  it('saves a named version and lists newest first', async () => {
    const clock = ticking();
    const h = new VersionHistory(new MemoryBackend(), clock.now);
    const p = base;
    await h.snapshot(p, 'First cut');
    clock.advance(1000);
    await h.snapshot(renamed('B'), 'Second', 'manual');
    const list = await h.list(p.id);
    expect(list.map((v) => v.name)).toEqual(['Second', 'First cut']);
    expect('json' in list[0]!).toBe(false);
  });

  it('auto snapshots only when the video changed and time passed', async () => {
    const clock = ticking();
    const h = new VersionHistory(new MemoryBackend(), clock.now);
    const p = base;
    expect(await h.auto(p)).toBe(true);
    clock.advance(AUTO_INTERVAL_MS + 1);
    expect(await h.auto(p)).toBe(false); // nothing changed
    const changed = renamed('Changed');
    expect(await h.auto(changed)).toBe(true);
    clock.advance(1000);
    expect(await h.auto(renamed('Changed again'))).toBe(false); // too soon
    expect((await h.list(p.id)).length).toBe(2);
  });

  it('restore returns the old video and keeps the current one in the list', async () => {
    const clock = ticking();
    const h = new VersionHistory(new MemoryBackend(), clock.now);
    const old = base;
    const saved = await h.snapshot(old, 'Old');
    clock.advance(1000);
    const now = renamed('Newer');
    const back = await h.restore(saved.id, now);
    expect(back?.metadata.name).toBe(old.metadata.name);
    const list = await h.list(old.id);
    expect(list.some((v) => v.kind === 'restore')).toBe(true);
    expect(await h.restore('missing')).toBeNull();
  });

  it('renames (an auto one becomes kept), deletes, and prunes old autos', async () => {
    const clock = ticking();
    const h = new VersionHistory(new MemoryBackend(), clock.now);
    const p = base;
    const first = await h.snapshot(p, '', 'auto');
    expect(await h.rename(first.id, '  Keep me ')).toBe(true);
    expect((await h.list(p.id))[0]).toMatchObject({
      name: 'Keep me',
      kind: 'manual',
    });
    for (let i = 0; i < KEEP_AUTO + 5; i++) {
      clock.advance(1000);
      await h.snapshot(renamed(`v${i}`), '', 'auto');
    }
    const list = await h.list(p.id);
    expect(list.filter((v) => v.kind === 'auto').length).toBe(KEEP_AUTO);
    expect(list.some((v) => v.name === 'Keep me')).toBe(true);
    await h.remove(first.id);
    expect((await h.list(p.id)).some((v) => v.id === first.id)).toBe(false);
    await h.clear(p.id);
    expect(await h.list(p.id)).toEqual([]);
  });
});
