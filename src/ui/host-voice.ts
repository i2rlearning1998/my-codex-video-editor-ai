// Owner rule (2026-12-02): users never enter API keys. Cloud voices come from
// the host (Studio server, keys stay there) through the ToolClient door.
// Standalone builds have no host user, so they offer no cloud voice.
import { hostApi } from '../host-api';
import { ProviderError } from '../providers/errors';
import type { TtsProvider, Voice } from '../speech/types';

export const HOST_VOICE_ID = 'studio-voice';

/** A tool failure becomes the editor's own typed error (never any secret). */
function asProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  const e = error as { name?: string; status?: number; code?: string } | null;
  if (e?.name === 'AbortError') return new ProviderError('ABORTED');
  if (e?.status === 429 || e?.code === 'RATE_LIMITED')
    return new ProviderError('RATE_LIMITED');
  if (typeof e?.status === 'number' && e.status >= 400)
    return new ProviderError('HTTP', undefined, { status: e.status });
  return new ProviderError('NETWORK');
}
const run = async (tool: string, input: unknown, signal?: AbortSignal) => {
  try {
    return await hostApi().tools.run(tool, input, signal);
  } catch (error) {
    throw asProviderError(error);
  }
};

const bytesOf = (base64: string): Uint8Array =>
  Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

export function hostVoiceProvider(): TtsProvider {
  return {
    id: HOST_VOICE_ID,
    name: 'Voice',
    kind: 'speech-tts',
    requiresKey: false,
    keyFields: [],
    async listVoices(lang) {
      const out = (await run('voice.list', { lang })) as {
        voices?: Voice[];
      };
      return Array.isArray(out?.voices) ? out.voices : [];
    },
    async synthesize(r) {
      const out = (await run(
        'voice.speak',
        {
          text: r.text,
          voiceId: r.voiceId,
          lang: r.lang,
          rate: r.rate,
          pitch: r.pitch,
        },
        r.signal,
      )) as { base64?: string; mime?: string; durationSec?: number };
      if (!out?.base64 || !out.mime || !(out.durationSec! > 0))
        throw new ProviderError('BAD_RESPONSE');
      return {
        blob: new Blob([bytesOf(out.base64)], { type: out.mime }),
        mime: out.mime,
        durationSec: out.durationSec!,
      };
    },
  };
}

/** The cloud voices this page may offer (none without a signed-in host). */
export const hostVoices = (): TtsProvider[] =>
  hostApi().host.userId() ? [hostVoiceProvider()] : [];
