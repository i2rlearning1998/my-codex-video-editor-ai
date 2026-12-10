// Studio M3: saves the open video to the Core. Quiet and safe:
//  - a save goes 2.5 s after the last change (and on Ctrl+S, leaving, or a tab hand-over);
//  - the Core refuses it when someone saved a newer version since (another tab or device): nothing is overwritten
//    without a question, and nothing the person typed is dropped;
//  - when the Core is unreachable or the space is full the work stays in the editor (and in this browser's own autosave),
//    the top bar says so, and a retry follows.
import {
  CloudConflictError,
  CloudQuotaError,
  type CloudBackend,
  type CloudProjectInput,
} from '../host-api/cloud';
import { t } from '../i18n';
import { StudioApiError } from './core-cloud';

export type SaveStatus = 'saved' | 'unsaved' | 'error';
export interface SaverOptions {
  readonly cloud: CloudBackend;
  readonly videoId: string;
  /** The saved version the editor opened from. */
  readonly revision: number;
  /** What to save, read at save time. */
  readonly collect: () => CloudProjectInput;
  readonly status: (state: SaveStatus, text?: string) => void;
  readonly message: (text: string) => void;
  /** Asked once when the Core has a newer version: keep this tab's work, or take the newer one. */
  readonly onConflict: () => Promise<'mine' | 'theirs'>;
  readonly delayMs?: number;
  /** After a successful save (the files of the video are sent here); a failure is retried with the next save. */
  readonly afterSave?: () => Promise<void>;
}

export class StudioSaver {
  #timer: ReturnType<typeof setTimeout> | undefined;
  #saving: Promise<void> | undefined;
  #dirty = false;
  #rev: number;
  #lastText = '';
  #paused = false;
  constructor(private readonly o: SaverOptions) {
    this.#rev = o.revision;
  }
  /** The text the Core holds now (so an unchanged project is never sent again). */
  markSaved(text: string, revision: number): void {
    this.#lastText = text;
    this.#rev = revision;
  }
  get pending(): boolean {
    return this.#dirty || this.#saving !== undefined;
  }
  /** Stop saving (used when the newer version from another tab is being loaded). */
  pause(): void {
    this.#paused = true;
    clearTimeout(this.#timer);
  }
  schedule(): void {
    if (this.#paused) return;
    this.#dirty = true;
    this.o.status('unsaved');
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.flush(), this.o.delayMs ?? 2500);
  }
  async flush(): Promise<void> {
    clearTimeout(this.#timer);
    if (this.#paused) return;
    // One save at a time; a change made during a save is sent right after it.
    while (this.#saving) await this.#saving;
    if (!this.#dirty) return;
    this.#saving = this.#save().finally(() => {
      this.#saving = undefined;
    });
    await this.#saving;
    if (this.#dirty && !this.#paused && !this.#retryScheduled)
      this.#timer = setTimeout(() => void this.flush(), 500);
  }
  #retryScheduled = false;
  /** The video's files go after the text is safe; a miss is tried again a few times, quietly. */
  async #sendFiles(attempt: number): Promise<void> {
    if (!this.o.afterSave) return;
    try {
      await this.o.afterSave();
    } catch {
      if (attempt < 5)
        setTimeout(
          () => void this.#sendFiles(attempt + 1),
          8_000 * (attempt + 1),
        );
    }
  }
  async #save(): Promise<void> {
    this.#dirty = false;
    const input = this.o.collect();
    if (input.document === this.#lastText) {
      this.o.status('saved');
      return;
    }
    try {
      const saved = await this.o.cloud.saveProject(
        this.o.videoId,
        this.#rev,
        input,
      );
      this.markSaved(input.document, saved.revision);
      void this.#sendFiles(0);
      this.o.status(this.#dirty ? 'unsaved' : 'saved');
    } catch (error) {
      this.#dirty = true;
      if (error instanceof CloudConflictError) {
        this.o.status('error', t('studio.conflictShort'));
        const choice = await this.o.onConflict();
        if (choice === 'theirs') {
          this.pause();
          return;
        }
        // Keep this tab's work: take the Core's current version number, then save over it.
        try {
          await this.o.cloud.loadProject(this.o.videoId);
          // (the cloud object now tracks the Core's current number; the next save reads it from there)
        } catch {
          /* the retry below reports it */
        }
        this.#retryScheduled = false;
        this.#timer = setTimeout(() => void this.flush(), 300);
        return;
      }
      // The video is closed while an AI team makes it (the lock screen explains): keep the work, try again soon, no alarm.
      if (error instanceof StudioApiError && error.code === 'video_building') {
        this.o.status('unsaved');
        this.#retryScheduled = true;
        this.#timer = setTimeout(() => {
          this.#retryScheduled = false;
          void this.flush();
        }, 4_000);
        return;
      }
      const why =
        error instanceof CloudQuotaError
          ? t('studio.spaceFull')
          : error instanceof StudioApiError
            ? error.message
            : t('studio.somethingWrong');
      this.o.status('error', t('studio.notSaved'));
      this.o.message(why);
      // Try again later; the work is still here.
      this.#retryScheduled = true;
      this.#timer = setTimeout(() => {
        this.#retryScheduled = false;
        void this.flush();
      }, 20_000);
    }
  }
}
