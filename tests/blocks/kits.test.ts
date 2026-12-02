// Studio M1: the Earth graphics are Style kit 1, a kit a host registers; the
// editor itself ships only the starter blocks.
import { afterEach, describe, expect, it } from 'vitest';
import { blocks, getBlock } from '../../src/blocks/starters';
import {
  kitBlocks,
  kitIds,
  onKitsChange,
  registerBlockKit,
} from '../../src/blocks/kits';
import {
  EARTH_KIT,
  EARTH_KIT_ID,
  registerEarthKit,
} from '../../src/kits/earth';
import { defineBlock } from '../../src/blocks/render';

const dummy = defineBlock(
  {
    id: 'dummy-kit-block',
    version: '1.0.0',
    name: 'Dummy',
    category: 'Test',
    defaultDuration: 1,
    params: [],
  },
  () => undefined,
);
const undo: (() => void)[] = [];
afterEach(() => {
  while (undo.length) undo.pop()!();
});

describe('block kits', () => {
  it('[SM1-040] Style kit 1 holds the 14 Earth graphics and registers them with the editor', () => {
    expect(EARTH_KIT.blocks).toHaveLength(14);
    expect(kitIds()).toContain(EARTH_KIT_ID);
    for (const block of EARTH_KIT.blocks)
      expect(getBlock(block.id)).toBe(block);
    expect(getBlock('earth-globe')).toBeDefined();
  });

  it('[SM1-041] a kit can be removed and put back; the starter blocks stay either way', () => {
    const starters = ['counter', 'particle-burst'].filter((id) => getBlock(id));
    expect(starters.length).toBeGreaterThan(0);
    const remove = registerBlockKit(EARTH_KIT_ID, []); // replaces the kit
    expect(getBlock('earth-globe')).toBeUndefined();
    for (const id of starters) expect(getBlock(id)).toBeDefined();
    remove();
    expect(kitIds()).not.toContain(EARTH_KIT_ID);
    undo.push(registerEarthKit());
    expect(getBlock('earth-globe')).toBeDefined();
  });

  it('[SM1-042] a new kit joins with one call and shows in the block list and to listeners', () => {
    let heard = 0;
    undo.push(onKitsChange(() => heard++));
    undo.push(registerBlockKit('dummy-kit', [dummy]));
    expect(heard).toBe(1);
    expect(blocks.some((b) => b.id === 'dummy-kit-block')).toBe(true);
    expect(kitBlocks().map((b) => b.id)).toContain('dummy-kit-block');
    undo.pop()!();
    expect(blocks.some((b) => b.id === 'dummy-kit-block')).toBe(false);
  });
});
