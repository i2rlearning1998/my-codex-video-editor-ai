// Studio M1 step 2: the three "doors" between the editor and everything
// around it. The editor only talks to these interfaces. Studio (and the
// standalone build) plug an implementation in. Types only: no editor,
// wrapper or network code is imported here.
//
import type { CatalogCategory, CatalogEntry, FileRef } from '../library/format';
import type { CatalogConfig } from '../library/taxonomy';
import type { LibraryManifest } from '../library/schema';

// Owner rules (2026-12-02): users never enter API keys; every library and
// template is published by Admin; libraries follow the opened template's
// category and type.

/** What the opened template/project is, so libraries can match it. */
export interface LibraryContext {
  /** Editor category plugin id, e.g. 'video', 'presentation', 'design'. */
  readonly category: string;
  /** Type inside the category, e.g. 'pitch-deck'. Optional. */
  readonly type?: string;
}

export interface LibraryQuery {
  /** What kind of library item: 'graphic', 'sound', 'font', 'template', ... */
  readonly kind: string;
  readonly text?: string;
  readonly context?: LibraryContext;
  /** true = ignore the context ("Sab dekho"). */
  readonly all?: boolean;
  readonly page?: number;
  readonly signal?: AbortSignal;
}

export interface LibraryEntry {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly thumbUrl: string;
  readonly tags: readonly string[];
  /** Credit line to show/export when the source needs one. */
  readonly attribution?: string;
}

export interface LibraryPage {
  readonly items: readonly LibraryEntry[];
  readonly nextPage: number | null;
}

export type CatalogSource = 'catalog' | 'cache' | 'fallback';
export type RefreshResult = 'unchanged' | 'updated' | 'rejected' | 'offline';
export interface ClientStatus {
  readonly source: CatalogSource;
  readonly catalogVersion: number | null;
  /** The last refresh's problem, in plain words (null when it went well). */
  readonly problem: string | null;
}

/**
 * What the editor panels read: the published library (items, taxonomy,
 * owner controls, files). Studio fills it from the Core library that Admin
 * publishes to; the standalone build from a signed catalog + baseline pack.
 */
export interface CatalogView {
  readonly ready: Promise<void>;
  readonly status: ClientStatus;
  onChange(listener: () => void): () => void;
  refresh(): Promise<RefreshResult>;
  /** The owner's settings document (taxonomy, controls), or null. */
  config(): CatalogConfig | null;
  entries(category: CatalogCategory): CatalogEntry[];
  entry(id: string): CatalogEntry | undefined;
  manifest(): LibraryManifest;
  payloads(
    category: CatalogCategory,
  ): { entry: CatalogEntry; payload: unknown }[];
  url(path: string): string;
  file(ref: FileRef, key?: string): Promise<Blob | null>;
  has(ref: FileRef, key?: string): Promise<boolean>;
  poster(sha: string): ImageBitmap | HTMLImageElement | null;
  prefetch(entry: CatalogEntry): Promise<void>;
  isBaselineFile(url: string): boolean;
}

/** Door 2: every left-panel library and the one search come through here. */
export interface LibrarySource {
  /** The published library the panels draw from. */
  readonly catalog: CatalogView;
  /**
   * Loads the owner's stock providers (once). Resolves true when the list
   * of providers changed. Absent in builds without stock.
   */
  loadStock?(): Promise<boolean>;
  query(q: LibraryQuery): Promise<LibraryPage>;
  /** The files of one entry, ready to import into Project Media. */
  fetch(entryId: string, signal?: AbortSignal): Promise<Blob>;
}

export interface ToolEstimate {
  /** Share of the user's limit this run would use (0..1). */
  readonly limitShare: number;
  readonly allowed: boolean;
  readonly reason?: string;
}

/** Door 3: AI, voice, stock and any tool. Keys live on the server only. */
export interface ToolClient {
  /** Tool ids Admin has switched on for this user. */
  list(): Promise<readonly { id: string; title: string }[]>;
  estimate(toolId: string, input: unknown): Promise<ToolEstimate>;
  run(toolId: string, input: unknown, signal?: AbortSignal): Promise<unknown>;
}

export interface MyTemplate {
  readonly id: string;
  readonly title: string;
  readonly category: string;
}

/** Door 1: who is using the editor, limits, save/open, cloud, My Templates. */
export interface EditorHost {
  /** Signed-in person, or null when running standalone. */
  userId(): string | null;
  /**
   * What the opened template is (category and type), so the library lists
   * matching items first. null: no context (nothing is filtered).
   */
  libraryContext(): LibraryContext | null;
  /** true when AI-made media must be kept in the cloud. */
  cloudEnabled(): boolean;
  saveToCloud(name: string, data: Blob): Promise<void>;
  myTemplates: {
    list(): Promise<readonly MyTemplate[]>;
    save(name: string, category: string, data: Blob): Promise<MyTemplate>;
    remove(id: string): Promise<void>;
  };
}

import type { EditorExtensions } from './extensions';
export type * from './extensions';

export interface HostApi {
  readonly host: EditorHost;
  /** Optional features a host plugs in (AI mode, plan media, ...). */
  readonly extensions: EditorExtensions;
  readonly library: LibrarySource;
  readonly tools: ToolClient;
}
