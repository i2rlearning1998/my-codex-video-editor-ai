// Studio M1: the plugin door. A dummy category joins the editor and Admin by
// registering ONE object; no core file is touched.
import { afterEach, describe, expect, it } from 'vitest';
import {
  PluginError,
  activeCategory,
  adminSections,
  categories,
  categoryById,
  onPluginsChange,
  registerBuiltinPlugins,
  registerCategory,
  registerFeature,
  type CategoryPlugin,
  type FeaturePlugin,
} from '../src/plugins';
import { hostApi, resetHostApi, setHostApi } from '../src/host-api';
import { resolveEditorLayout } from '../src/ui/editor-layout';

const dummy: CategoryPlugin = {
  id: 'poster',
  kind: 'category',
  name: { en: 'Poster', hi: 'पोस्टर' },
  version: 1,
  types: [{ id: 'sale', name: { en: 'Sale', hi: 'सेल' } }],
  layout: {
    version: 1,
    id: 'poster',
    rail: [
      { id: 'Templates', icon: 'templates', visible: true },
      { id: 'Text', icon: 'text', visible: true },
    ],
  },
  strip: 'page-strip',
  exports: [{ id: 'png', label: { en: 'PNG image', hi: 'PNG इमेज' } }],
  switches: [
    { id: 'print', label: { en: 'Print', hi: 'प्रिंट' }, defaultOn: false },
  ],
  limits: [
    {
      id: 'pages',
      label: { en: 'Pages', hi: 'पन्ने' },
      unit: 'pages',
      defaultValue: 10,
    },
  ],
  rules: [],
  libraryKinds: ['image', 'font'],
  agentTools: ['stock.search'],
};
const feature: FeaturePlugin = {
  id: 'dream-lab',
  kind: 'feature',
  name: { en: 'Dream Lab', hi: 'ड्रीम लैब' },
  version: 1,
  switches: [],
  limits: [],
  rules: [],
  libraryKinds: [],
  agentTools: ['image.generate'],
};

const undo: (() => void)[] = [];
afterEach(() => {
  while (undo.length) undo.pop()!();
  resetHostApi();
});

describe('plugin door', () => {
  it('[SM1-010] Video is the first plugin, and registering twice is safe', () => {
    registerBuiltinPlugins();
    registerBuiltinPlugins();
    expect(categoryById('video')?.strip).toBe('timeline');
    expect(categories().filter((c) => c.id === 'video')).toHaveLength(1);
  });

  it('[SM1-011] a dummy category appears in the editor list and in Admin with no other change', () => {
    registerBuiltinPlugins();
    let heard = 0;
    undo.push(onPluginsChange(() => heard++));
    undo.push(registerCategory(dummy));
    undo.push(registerFeature(feature));
    expect(heard).toBe(2);
    expect(categories().map((c) => c.id)).toContain('poster');
    const sections = adminSections([...categories(), feature]);
    const poster = sections.find((s) => s.pluginId === 'poster')!;
    expect(poster.title.en).toBe('Poster');
    const ids = poster.controls.map((c) => c.id);
    expect(ids).toEqual([
      'poster.visible',
      'poster.switch.print',
      'poster.limit.pages',
    ]);
    expect(
      poster.controls.find((c) => c.id === 'poster.limit.pages'),
    ).toMatchObject({ value: 10, unit: 'pages' });
    expect(sections.some((s) => s.pluginId === 'dream-lab')).toBe(true);
  });

  it('[SM1-012] the editor takes its rail from the category the host names', () => {
    undo.push(registerCategory(dummy));
    const base = hostApi();
    expect(activeCategory().id).toBe('video'); // standalone: Video
    setHostApi({
      ...base,
      host: {
        ...base.host,
        libraryContext: () => ({ category: 'poster', type: 'sale' }),
      },
    });
    expect(activeCategory().id).toBe('poster');
    const rail = resolveEditorLayout(activeCategory().layout).rail;
    expect(rail.map((r) => r.id)).toEqual(['Templates', 'Text']);
    // A name nobody registered falls back to Video, never to a blank editor.
    setHostApi({
      ...base,
      host: { ...base.host, libraryContext: () => ({ category: 'nope' }) },
    });
    expect(activeCategory().id).toBe('video');
  });

  it('[SM1-013] bad ids, duplicates and repeated switch ids are refused; removing works', () => {
    expect(() => registerCategory({ ...dummy, id: 'Bad Id' })).toThrow(
      PluginError,
    );
    undo.push(registerCategory(dummy));
    expect(() => registerCategory(dummy)).toThrow(/already registered/);
    expect(() =>
      registerCategory({
        ...dummy,
        id: 'twin',
        switches: [dummy.switches[0]!, dummy.switches[0]!],
      }),
    ).toThrow(/repeats an id/);
    undo.pop()!();
    expect(categoryById('poster')).toBeUndefined();
  });
});
