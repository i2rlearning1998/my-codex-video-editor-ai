// Studio M3: the editor's cloud, backed by the Studio Core (same site, the HttpOnly login cookie, no keys anywhere).
// It implements the editor's own CloudBackend contract, so the Cloud switch, the exit dialog and the import dialogs
// need no changes: a "cloud project" is a Studio video, media are cloud files named by their fingerprint, and
// AI compositions / My Templates are cloud "template" items. Sign-in belongs to the Studio shell, not to the editor.
import {
  CloudConflictError,
  CloudQuotaError,
  type CloudBackend,
  type CloudLibraryInput,
  type CloudLibraryRow,
  type CloudMediaInfo,
  type CloudMediaRow,
  type CloudProjectInput,
  type CloudProjectSummary,
  type CloudUsage,
  type CloudUser,
} from '../host-api/cloud';
import { SCHEMA_VERSION } from '../core/model';
import { t } from '../i18n';
import { studioUserKey, type StudioVideoMeta } from './session';

export class StudioApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'StudioApiError';
  }
}

const CSRF = { 'X-SF-Client': 'studio-editor' };

/** One request to the Core. Errors carry the Core's own plain sentence. */
export async function core(
  method: string,
  path: string,
  init: { body?: BodyInit; headers?: Record<string, string> } = {},
): Promise<Response> {
  let response: Response;
  const once = async () => {
    try {
      return await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: { ...CSRF, ...init.headers },
        ...(init.body !== undefined ? { body: init.body } : {}),
      });
    } catch {
      throw new StudioApiError(0, 'network', t('studio.offline'));
    }
  };
  response = await once();
  // A busy moment (429) on a plain read is retried quietly once, so the person never sees an error for it.
  if (response.status === 429 && method === 'GET') {
    await new Promise((done) => setTimeout(done, 2500));
    response = await once();
  }
  if (response.ok) return response;
  let code = 'error';
  let message = t('studio.somethingWrong');
  try {
    const d = (await response.json()) as {
      error_code?: string;
      message?: string;
    };
    code = d.error_code ?? code;
    message = d.message ?? message;
  } catch {
    /* not JSON */
  }
  if (response.status === 401) message = t('studio.sessionEnded');
  throw new StudioApiError(response.status, code, message);
}
const json = async <T>(r: Promise<Response>): Promise<T> =>
  (await r).json() as Promise<T>;

const summaryOf = (v: {
  id: string;
  title: string;
  rev: number;
  updated_at: string;
}): CloudProjectSummary => ({
  id: v.id,
  name: v.title,
  schemaVersion: SCHEMA_VERSION,
  revision: v.rev,
  updatedAt: v.updated_at,
  thumbnail: null,
});

interface CloudItem {
  kind: string;
  name: string;
  size: number;
  updated_at: string;
}
const META = '.json';
const libName = (kind: string, id: string) => `lib.${kind}.${id}`;

export function createCoreCloud(email: string): CloudBackend {
  const user: CloudUser = { id: studioUserKey(email), email };
  // The saved version of each video this tab knows; a save only goes through when the Core still has it.
  const revs = new Map<string, number>();
  const items = async (kind: string): Promise<CloudItem[]> =>
    (
      await json<{ items: CloudItem[] }>(
        core('GET', `/v1/cloud/items?kind=${encodeURIComponent(kind)}`),
      )
    ).items;
  const noRoom = async (need: number): Promise<never> => {
    const u = await core('GET', '/v1/cloud/usage').then(
      (r) => r.json() as Promise<{ used_bytes: number; quota_bytes: number }>,
    );
    throw new CloudQuotaError(u.used_bytes, u.quota_bytes, need);
  };
  const putItem = async (
    kind: string,
    name: string,
    body: Blob | string,
    type: string,
  ): Promise<void> => {
    try {
      await core('PUT', `/v1/cloud/items/${kind}/${encodeURIComponent(name)}`, {
        body,
        headers: { 'Content-Type': type },
      });
    } catch (error) {
      if (error instanceof StudioApiError && error.code === 'quota_exceeded')
        await noRoom(typeof body === 'string' ? body.length : body.size);
      throw error;
    }
  };
  const never = (): Promise<never> =>
    Promise.reject(new Error(t('studio.loginInShell')));

  const self: CloudBackend = {
    user: async () => user,
    accessToken: async () => null,
    onUserChange: () => () => undefined,
    signUp: never,
    signIn: never,
    signInWithProvider: never,
    requestPasswordReset: never,
    confirmPasswordReset: never,
    signOut: async () => {
      await core('POST', '/v1/auth/logout', { body: '{}' }).catch(
        () => undefined,
      );
      location.assign('/#/login');
    },
    async listProjects() {
      const d = await json<{
        videos: (Parameters<typeof summaryOf>[0] & StudioVideoMeta)[];
      }>(core('GET', '/v1/studio/videos?limit=200'));
      return d.videos.filter((v) => v.rev > 0).map(summaryOf);
    },
    async loadProject(id) {
      const meta = await json<StudioVideoMeta & { updated_at: string }>(
        core('GET', `/v1/studio/videos/${encodeURIComponent(id)}`),
      );
      const r = await core(
        'GET',
        `/v1/studio/videos/${encodeURIComponent(id)}/doc`,
      );
      if (r.status === 204) throw new Error(t('studio.nothingSaved'));
      revs.set(id, meta.rev);
      return { summary: summaryOf(meta), document: await r.text() };
    },
    async createProject(input: CloudProjectInput) {
      const made = await json<StudioVideoMeta & { updated_at: string }>(
        core('POST', '/v1/studio/videos', {
          body: JSON.stringify({
            title: input.name.slice(0, 120) || undefined,
            category: 'video',
            type: 'blank',
            view: 'editor',
          }),
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      return self.saveProject(made.id, 0, input);
    },
    async saveProject(id, revision, input) {
      // The version this tab last saw wins over the caller's number: the tab that saved last knows best.
      const base = revs.get(id) ?? revision;
      let saved: { rev: number };
      try {
        saved = await json<{ rev: number }>(
          core('PUT', `/v1/studio/videos/${encodeURIComponent(id)}/doc`, {
            body: input.document,
            headers: {
              'Content-Type': 'application/json',
              'If-Match': `"${base}"`,
            },
          }),
        );
      } catch (error) {
        if (error instanceof StudioApiError) {
          if (error.code === 'stale_save') throw new CloudConflictError();
          if (error.code === 'quota_exceeded')
            return noRoom(input.document.length);
        }
        throw error;
      }
      revs.set(id, saved.rev);
      return {
        id,
        name: input.name,
        schemaVersion: input.schemaVersion,
        revision: saved.rev,
        updatedAt: new Date().toISOString(),
        thumbnail: null,
      };
    },
    async renameProject(id, name) {
      await core('PATCH', `/v1/studio/videos/${encodeURIComponent(id)}`, {
        body: JSON.stringify({ title: name.slice(0, 120) }),
        headers: { 'Content-Type': 'application/json' },
      });
    },
    async deleteProject(id) {
      await core('DELETE', `/v1/studio/videos/${encodeURIComponent(id)}`);
    },
    async hasMedia(fingerprints) {
      const have = new Set((await items('file')).map((i) => i.name));
      return new Set(fingerprints.filter((f) => have.has(f)));
    },
    async uploadMedia(fingerprint: string, data: Blob, info: CloudMediaInfo) {
      await putItem(
        'file',
        fingerprint,
        data,
        info.mimeType || data.type || 'application/octet-stream',
      );
      await putItem(
        'file',
        fingerprint + META,
        JSON.stringify({ ...info, fingerprint }),
        'application/octet-stream',
      );
    },
    async downloadMedia(fingerprint) {
      return (
        await core(
          'GET',
          `/v1/cloud/items/file/${encodeURIComponent(fingerprint)}`,
        )
      ).blob();
    },
    async listMedia(): Promise<CloudMediaRow[]> {
      const all = await items('file');
      const metas = new Map(
        all
          .filter((i) => i.name.endsWith(META))
          .map((i) => [i.name.slice(0, -META.length), i]),
      );
      const rows = await Promise.all(
        all
          .filter((i) => !i.name.endsWith(META))
          .map(async (i): Promise<CloudMediaRow> => {
            let name = i.name;
            if (metas.has(i.name))
              try {
                const m = (await (
                  await core(
                    'GET',
                    `/v1/cloud/items/file/${encodeURIComponent(i.name + META)}`,
                  )
                ).json()) as { name?: string };
                if (typeof m.name === 'string' && m.name) name = m.name;
              } catch {
                /* the fingerprint is a fine name */
              }
            return {
              fingerprint: i.name,
              name,
              size: i.size,
              createdAt: i.updated_at,
            };
          }),
      );
      return rows;
    },
    async deleteMedia(fingerprint) {
      await core(
        'DELETE',
        `/v1/cloud/items/file/${encodeURIComponent(fingerprint)}`,
      ).catch(() => undefined);
      await core(
        'DELETE',
        `/v1/cloud/items/file/${encodeURIComponent(fingerprint + META)}`,
      ).catch(() => undefined);
    },
    async saveTrainingRecord() {
      /* Studio keeps no training records. */
    },
    async listLibrary(): Promise<CloudLibraryRow[]> {
      const rows = await Promise.all(
        (await items('template'))
          .filter((i) => i.name.startsWith('lib.'))
          .slice(0, 200)
          .map(async (i) => {
            try {
              const r = (await (
                await core(
                  'GET',
                  `/v1/cloud/items/template/${encodeURIComponent(i.name)}`,
                )
              ).json()) as CloudLibraryRow;
              return {
                ...r,
                bytes: i.size,
                updatedAt: i.updated_at,
              } as CloudLibraryRow;
            } catch {
              return null;
            }
          }),
      );
      return rows.filter((r): r is CloudLibraryRow => r !== null);
    },
    async saveLibraryItem(row: CloudLibraryInput) {
      await putItem(
        'template',
        libName(row.kind, row.id),
        JSON.stringify(row),
        'application/json',
      );
    },
    async deleteLibraryItem(id) {
      for (const kind of ['ai', 'templates'])
        await core(
          'DELETE',
          `/v1/cloud/items/template/${encodeURIComponent(libName(kind, id))}`,
        ).catch(() => undefined);
    },
    async usage(): Promise<CloudUsage> {
      const [u, all] = await Promise.all([
        json<{ used_bytes: number }>(core('GET', '/v1/cloud/usage')),
        items(''),
      ]);
      return {
        bytes: u.used_bytes,
        projects: all.filter((i) => i.kind === 'project').length,
        media: all.filter((i) => i.kind === 'file' && !i.name.endsWith(META))
          .length,
        library: all.filter((i) => i.kind === 'template').length,
      };
    },
  };
  return self;
}
