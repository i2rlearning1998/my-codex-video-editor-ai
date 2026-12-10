import { describe, expect, it } from 'vitest';
import { EditorEngine, createProject } from '../src/core';

const comp = (e: EditorEngine) => e.state.compositions[0]!;
const id = comp(new EditorEngine(createProject())).id;

describe('[M14] Edit, Comment and View modes', () => {
  it('edit allows everything; view refuses everything, undo too', () => {
    const e = new EditorEngine(createProject());
    e.commands.execute({ type: 'SET_PROJECT_NAME', name: 'One' });
    e.commands.setAccess('view');
    expect(() =>
      e.commands.execute({ type: 'SET_PROJECT_NAME', name: 'Two' }),
    ).toThrow(/View mode/);
    expect(e.undo()).toBe(false);
    expect(e.state.metadata.name).toBe('One');
    e.commands.setAccess('edit');
    expect(e.undo()).toBe(true);
  });

  it('comment allows only timeline notes', () => {
    const e = new EditorEngine(createProject());
    const compositionId = comp(e).id;
    e.commands.setAccess('comment');
    e.commands.execute({
      type: 'ADD_MARKER',
      compositionId,
      marker: { id: 'm1', time: 1, label: 'Fix this cut' },
    });
    expect(comp(e).markers).toHaveLength(1);
    expect(() =>
      e.commands.execute({ type: 'SET_PROJECT_NAME', name: 'Nope' }),
    ).toThrow(/Comment mode/);
    expect(() =>
      e.commands.transaction('mix', [
        {
          type: 'ADD_MARKER',
          compositionId,
          marker: { id: 'm2', time: 2, label: 'x' },
        },
        { type: 'SET_PROJECT_NAME', name: 'Nope' },
      ]),
    ).toThrow(/Comment mode/);
    expect(comp(e).markers).toHaveLength(1);
    void id;
  });

  it('works through a wrapper made with Object.create (nested scene view)', () => {
    const e = new EditorEngine(createProject());
    const wrapper = Object.create(e.commands) as typeof e.commands;
    wrapper.setAccess('view');
    expect(e.commands.access).toBe('view');
    expect(() =>
      e.commands.execute({ type: 'SET_PROJECT_NAME', name: 'No' }),
    ).toThrow(/View mode/);
  });
});
