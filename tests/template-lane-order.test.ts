import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/core/commands';
import { drawOrder } from '../src/core/lanes';
import { createProject } from '../src/core/model';
import { libraryCommands } from '../src/ui/library-insert';
import { parseLibrary } from '../src/library/schema';

// Studio B45: a template keeps its own stacking (background behind, text in front) whatever lanes the scene already has.
const manifest = parseLibrary(
  JSON.parse(readFileSync('library/seed/starter-pack-1.json', 'utf8')),
);
const template = manifest.items.find(
  (item) => item.type === 'template' && item.data.elements.length >= 2,
)!;

const sceneWith = (types: ('video' | 'text')[]) => {
  const project = createProject('t');
  const scene = project.compositions[0]!;
  types.forEach((type, order) =>
    scene.tracks.push({
      id: `t${order}`,
      name: `${type} ${order}`,
      type,
      order,
      enabled: true,
      locked: false,
      muted: false,
      clips: [],
    } as never),
  );
  return { project, scene };
};

const check = (types: ('video' | 'text')[], mode: 'replace' | 'add') => {
  const { project, scene } = sceneWith(types);
  const built = libraryCommands(project, { composition: scene } as never, template, 0, { mode });
  const wanted = built.commands
    .filter((c) => c.type === 'CREATE_LAYER')
    .map((c) => (c as unknown as { layer: { id: string } }).layer.id);
  for (const command of built.commands) applyCommand(project, command);
  const drawn = drawOrder(project.compositions[0]!).map((layer) => layer.id);
  return { wanted, drawn };
};

describe('template layer order', () => {
  for (const lanes of [
    [],
    ['video', 'text', 'text'],
    ['text', 'video'],
    ['video'],
    ['text'],
  ] as ('video' | 'text')[][])
    for (const mode of ['replace', 'add'] as const)
      it(`draws the template back to front as designed: ${mode} with lanes ${JSON.stringify(lanes)}`, () => {
        const { wanted, drawn } = check(lanes, mode);
        expect(wanted.length).toBeGreaterThan(1);
        // the template's layers, in the order they are drawn (the scene may hold nothing else after Replace)
        expect(drawn.filter((id) => wanted.includes(id))).toEqual(wanted);
      });
});
