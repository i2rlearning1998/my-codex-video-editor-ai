import { it, expect } from 'vitest';
import {
  createSpeechRegistry,
  listSpeechVoices,
  toCaptionCues,
} from '../../src/speech';
import type { TtsProvider } from '../../src/speech';

it('registry lists local engines as unavailable and shows host voices as ready', async () => {
  const host: TtsProvider = {
    id: 'studio-voice',
    name: 'Voice',
    kind: 'speech-tts',
    requiresKey: false,
    keyFields: [],
    listVoices: async () => [],
    synthesize: async () => {
      throw new Error('not used');
    },
  };
  const r = createSpeechRegistry({ hostVoices: [host] });
  expect(r.catalog.listByKind('speech-tts')).toHaveLength(2);
  expect(r.catalog.listByKind('speech-stt')).toHaveLength(1);
  expect(r.getSpeechStatus().find((s) => s.id === 'studio-voice')?.state).toBe(
    'ready',
  );
  expect(r.getSpeechStatus().find((s) => s.id === 'local-tts')?.state).toBe(
    'unavailable',
  );
  const p = r.get('local-tts')!;
  if (p.kind !== 'speech-tts') throw Error('wrong kind');
  expect(await listSpeechVoices(p, 'hi')).toEqual({
    status: 'unavailable',
    code: 'LANGUAGE_UNAVAILABLE',
    voices: [],
  });
});
it('long segment-only captions split proportionally and mark approximation', () => {
  const cues = toCaptionCues(
    {
      text: 'one two six ten',
      language: 'en',
      segments: [{ start: 0, end: 8, text: 'one two six ten' }],
    },
    { maxCharsPerLine: 3, maxDuration: 4 },
  );
  expect(cues.map((c) => [c.start, c.end])).toEqual([
    [0, 4],
    [4, 8],
  ]);
  expect(cues.every((c) => c.approximate && c.words.length === 0)).toBe(true);
  expect(cues.flatMap((c) => c.lines).join(' ')).toBe('one two six ten');
});
it('long aligned segments split on words without estimated timestamps', () => {
  const words = [
    { start: 0, end: 2, text: 'one' },
    { start: 2, end: 4, text: 'two' },
    { start: 4, end: 6, text: 'six' },
  ];
  const cues = toCaptionCues(
    {
      text: 'one two six',
      language: 'en',
      segments: [{ start: 0, end: 6, text: 'one two six' }],
      words,
    },
    { maxDuration: 4 },
  );
  expect(cues.flatMap((c) => c.words)).toEqual(words);
  expect(cues.every((c) => !c.approximate)).toBe(true);
});
