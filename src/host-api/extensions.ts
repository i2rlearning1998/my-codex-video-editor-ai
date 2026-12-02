// The plugin door of the editor: optional features that a host (Studio, the
// standalone wrapper) plugs in. The editor never imports them; it asks
// `hostApi().extensions` and works without when one is absent.
import type { Asset } from '../core';
import type { LicenseMeta } from '../providers';
import type { MediaCandidate, ResolveServices } from '../video-plan/resolve';
import type { AiHost, AiMode } from './ai-host';

export interface RegistryMediaOptions {
  /**
   * The owner's Platform Config. The editor reads only the asset rule; the
   * rest is for the host's own plan media code.
   */
  readonly config: {
    readonly director: {
      readonly assets: {
        readonly licences: readonly string[];
        readonly order: readonly ('mine' | 'library' | 'stock' | 'ai')[];
      };
    };
  };
  readonly planId: string;
  readonly videoId: string;
  /** The gateway's tool call (server), when a gateway is set. */
  readonly tools?:
    | ((tool: string, input: unknown, videoId: string) => Promise<unknown>)
    | undefined;
  readonly available?: (() => number) | undefined;
  readonly spend?: ((source: string, credits: number) => void) | undefined;
}

export interface SpokenWordLike {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}
export interface SpeakOutcome {
  readonly provider: string;
  readonly providerName: string;
  readonly base64: string;
  readonly mime: string;
  readonly licence: string;
  readonly attribution: string;
  readonly words: readonly SpokenWordLike[];
}
export interface TranscribeOutcome {
  readonly words: readonly SpokenWordLike[];
}

/** Media, voice and captions a v4 plan gets through the owner's providers. */
export interface RegistryMedia {
  readonly stock: ResolveServices['stock'];
  importPick(
    c: MediaCandidate,
    importFile: (file: File, license?: LicenseMeta) => Promise<Asset | null>,
    signal?: AbortSignal,
  ): Promise<Asset>;
  sound(query: string, kind: 'music' | 'sfx'): Promise<MediaCandidate | null>;
  hasSpeech(
    kind: 'text-to-speech' | 'speech-to-text',
    wanted?: string,
  ): boolean;
  voice(
    text: string,
    lang: string,
    voiceId?: string,
    provider?: string,
  ): Promise<SpeakOutcome>;
  transcribe(
    audio: string,
    mime: string,
    lang: string,
    provider?: string,
  ): Promise<TranscribeOutcome>;
  licenceOf(result: SpeakOutcome): LicenseMeta;
}

export interface PlanMediaApi {
  registryMedia(options: RegistryMediaOptions): RegistryMedia;
  importRegistryPick(
    c: MediaCandidate,
    importFile: (file: File, license?: LicenseMeta) => Promise<Asset | null>,
    signal?: AbortSignal,
  ): Promise<Asset>;
}

export interface EditorExtensions {
  /** AI mode (the Director): loaded when the person first switches to it. */
  aiMode?(): Promise<{ mountAiMode(host: AiHost): AiMode }>;
  /** Media, voice and captions for a v4 plan, through the owner's providers. */
  planMedia?(): Promise<PlanMediaApi>;
  /** A sentence shown while the server is under maintenance, or null. */
  maintenanceNotice?(language: 'en' | 'hi'): Promise<string | null>;
}

/** Export limits: asked before a video export, told after one. */
export interface UsageReporter {
  /** null when allowed, else the owner's sentence. */
  allowExport(): Promise<string | null>;
  exported(kind: string): Promise<void>;
}
