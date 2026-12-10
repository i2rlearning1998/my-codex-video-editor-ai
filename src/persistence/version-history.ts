// M14: Version history. A named or automatic snapshot of the whole video that
// the person can come back to. Stored apart from the Projects library, so a
// long history never slows the project list down.
import { deserializeProject, serializeProject, type Project } from '../core';
import type { ProjectBackend, ProjectRecord } from './projects';

export type VersionKind = 'auto' | 'manual' | 'restore';

export interface VersionRecord extends ProjectRecord {
  readonly projectId: string;
  readonly kind: VersionKind;
}
export type VersionSummary = Omit<VersionRecord, 'json'>;

export const AUTO_INTERVAL_MS = 5 * 60 * 1000;
export const KEEP_AUTO = 40;
export const KEEP_MANUAL = 100;

type Readonlyish = Project | Parameters<typeof serializeProject>[0];

export class VersionHistory {
  constructor(
    private readonly backend: ProjectBackend,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async records(projectId: string): Promise<VersionRecord[]> {
    const all = (await this.backend.all()) as VersionRecord[];
    return all
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => b.updated.localeCompare(a.updated));
  }

  /** Newest first, without the project text. */
  async list(projectId: string): Promise<VersionSummary[]> {
    return (await this.records(projectId)).map(
      ({ json: _json, ...summary }) => summary,
    );
  }

  async snapshot(
    project: Readonlyish,
    label = '',
    kind: VersionKind = 'manual',
    thumb = '',
  ): Promise<VersionSummary> {
    const at = this.now();
    const record: VersionRecord = {
      id: `v-${project.id}-${at.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
      projectId: project.id,
      kind,
      name: label.slice(0, 120),
      updated: at.toISOString(),
      json: serializeProject(project),
      thumb,
    };
    await this.backend.put(record);
    await this.prune(project.id);
    const { json: _json, ...summary } = record;
    return summary;
  }

  /**
   * A quiet automatic snapshot: only when the video changed since the newest
   * version and enough time passed. Returns whether one was made.
   */
  async auto(project: Readonlyish, thumb = ''): Promise<boolean> {
    const [latest] = await this.records(project.id);
    const json = serializeProject(project);
    if (latest) {
      if (latest.json === json) return false;
      const age = this.now().getTime() - new Date(latest.updated).getTime();
      if (latest.kind === 'auto' && age < AUTO_INTERVAL_MS) return false;
    }
    await this.snapshot(project, '', 'auto', thumb);
    return true;
  }

  /**
   * Gives back the saved video. The current one is snapshotted first, so a
   * restore can itself be undone from the list.
   */
  async restore(
    versionId: string,
    current?: Readonlyish,
  ): Promise<Project | null> {
    const record = (await this.backend.get(versionId)) as
      VersionRecord | undefined;
    if (!record) return null;
    if (current && current.id === record.projectId) {
      if (serializeProject(current) !== record.json) {
        await this.snapshot(current, '', 'restore');
      }
    }
    return deserializeProject(record.json);
  }

  async rename(versionId: string, name: string): Promise<boolean> {
    const record = (await this.backend.get(versionId)) as
      VersionRecord | undefined;
    if (!record) return false;
    await this.backend.put({
      ...record,
      name: name.trim().slice(0, 120),
      kind: record.kind === 'auto' ? 'manual' : record.kind,
    } as VersionRecord);
    return true;
  }

  async remove(versionId: string): Promise<void> {
    await this.backend.delete(versionId);
  }

  async clear(projectId: string): Promise<void> {
    for (const r of await this.records(projectId)) {
      await this.backend.delete(r.id);
    }
  }

  private async prune(projectId: string): Promise<void> {
    const all = await this.records(projectId);
    const auto = all.filter((r) => r.kind !== 'manual');
    const manual = all.filter((r) => r.kind === 'manual');
    for (const r of auto.slice(KEEP_AUTO)) await this.backend.delete(r.id);
    for (const r of manual.slice(KEEP_MANUAL)) await this.backend.delete(r.id);
  }
}
