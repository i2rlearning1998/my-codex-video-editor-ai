import { afterEach, describe, expect, it } from 'vitest';
import { hostApi, resetHostApi, setHostApi } from '../src/host-api';
import { hostVoices } from '../src/ui/host-voice';

afterEach(resetHostApi);

describe('host voice (no user keys)', () => {
  it('standalone offers no cloud voice', () => {
    expect(hostVoices()).toEqual([]);
  });

  it('signed-in host: voices and speech go through the tool door', async () => {
    const calls: { tool: string; input: unknown }[] = [];
    const base = hostApi();
    setHostApi({
      ...base,
      host: { ...base.host, userId: () => 'u1' },
      tools: {
        ...base.tools,
        run: async (tool, input) => {
          calls.push({ tool, input });
          return tool === 'voice.list'
            ? { voices: [{ id: 'a', name: 'Asha', lang: 'hi-IN' }] }
            : { base64: btoa('abc'), mime: 'audio/mpeg', durationSec: 1.5 };
        },
      },
    });
    const [voice] = hostVoices();
    expect(voice?.id).toBe('studio-voice');
    expect(voice?.requiresKey).toBe(false);
    expect(await voice!.listVoices('hi-IN')).toEqual([
      { id: 'a', name: 'Asha', lang: 'hi-IN' },
    ]);
    const made = await voice!.synthesize({
      text: 'namaste',
      voiceId: 'a',
      lang: 'hi-IN',
    });
    expect(made.mime).toBe('audio/mpeg');
    expect(made.durationSec).toBe(1.5);
    expect(made.blob.size).toBe(3);
    expect(calls.map((c) => c.tool)).toEqual(['voice.list', 'voice.speak']);
  });

  it('a bad server answer is an error, not silence', async () => {
    const base = hostApi();
    setHostApi({
      ...base,
      host: { ...base.host, userId: () => 'u1' },
      tools: { ...base.tools, run: async () => ({}) },
    });
    await expect(
      hostVoices()[0]!.synthesize({ text: 'x', voiceId: 'a', lang: 'en' }),
    ).rejects.toThrow();
  });
});
