// SPIKE ONLY (branch spike-mouse): how fast is the Command Bus itself?
import { describe, it } from 'vitest';
import {
  EditorEngine,
  createProject,
  createLayer,
  number,
  type Command,
} from '../src/core';

function plan(compositionId: string, n: number): Command[] {
  const cmds: Command[] = [];
  for (let i = 0; i < n / 2; i++) {
    cmds.push({
      type: 'CREATE_LAYER',
      compositionId,
      parentId: null,
      layer: createLayer(`l${i}`, 'text', `L${i}`),
    });
    cmds.push({
      type: 'SET_PROPERTY',
      compositionId,
      layerId: `l${i}`,
      target: { kind: 'transform', key: 'opacity' },
      property: number(0.5),
    });
  }
  return cmds;
}
describe('bus speed', () => {
  it('measures', () => {
    const out: Record<string, number> = {};
    for (const n of [30, 100, 300]) {
      const runs = n >= 300 ? 3 : 10;
      let tx = 0,
        one = 0;
      for (let r = 0; r < runs; r++) {
        let e = new EditorEngine(createProject('p'));
        let id = e.state.compositions[0]!.id;
        let t0 = performance.now();
        e.commands.transaction('AI build', plan(id, n));
        tx += performance.now() - t0;
        e = new EditorEngine(createProject('p'));
        id = e.state.compositions[0]!.id;
        const cmds = plan(id, n);
        t0 = performance.now();
        for (const c of cmds) e.commands.execute(c);
        one += performance.now() - t0;
      }
      out[`${n}_actions_in_one_transaction_ms`] =
        Math.round((tx / runs) * 10) / 10;
      out[`${n}_actions_one_by_one_ms`] = Math.round((one / runs) * 10) / 10;
    }
    console.log('BUS', JSON.stringify(out));
  }, 120000); // a speed measurement, not a limit: a slow computer needs more than the default 5 s
});
