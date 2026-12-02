// Owner rule (2026-12-02): users never enter API keys. Cloud voices come from
// the host (Studio server, keys stay there) through the ToolClient door.
// Standalone builds have no host user, so they offer no cloud voice.
import { hostApi } from '../host-api';
import { ProviderError } from '../providers/errors';
import type { TtsProvider, Voice } from '../speech/types';

export const HOST_VOICE_ID = 'studio-voice';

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
      const out = (await hostApi().tools.run('voice.list', { lang })) as {
        voices?: Voice[];
      };
      return Array.isArray(out?.voices) ? out.voices : [];
    },
    async synthesize(r) {
      const out = (await hostApi().tools.run(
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
