// Studio M3: before the editor starts in Studio, ask the Core three things: who is signed in, which video this is,
// and what was saved. A person who is not signed in goes to the Studio login; a video that is not theirs (or is gone)
// gets a plain page, never the editor. Nothing here sends a key or a password.
import { t } from '../i18n';
import { core, createCoreCloud, StudioApiError } from './core-cloud';
import { hydrateMedia } from './media-sync';
import { EDITOR_KINDS } from './editor-kinds';
import type { StudioParams } from './params';
import { setStudioSession, type StudioVideoMeta } from './session';

const FIRST = (videoId: string) => `aive.ai.first.${videoId}`;

function stop(title: string, text: string, href: string, label: string): void {
  const app = document.querySelector('#app');
  if (!app) return;
  app.removeAttribute('aria-busy');
  const box = document.createElement('main');
  box.setAttribute(
    'style',
    'max-width:480px;margin:18vh auto;padding:24px;font:16px/1.5 system-ui,sans-serif;text-align:center',
  );
  const h = document.createElement('h1');
  h.textContent = title;
  h.setAttribute('style', 'font-size:24px;margin:0 0 8px');
  const p = document.createElement('p');
  p.textContent = text;
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  a.setAttribute(
    'style',
    'display:inline-block;margin-top:16px;padding:10px 16px;border-radius:10px;background:#2b5bff;color:#fff;text-decoration:none;font-weight:600',
  );
  box.append(h, p, a);
  app.replaceChildren(box);
}

/** True when the editor may start; false when a page was shown instead (or the browser is leaving). */
export async function startStudioMode(params: StudioParams): Promise<boolean> {
  if (!EDITOR_KINDS[params.editor].live) {
    // M9: a kind of editor that does not exist yet never loads the video editor
    stop(
      `${EDITOR_KINDS[params.editor].label} is coming soon`,
      'This kind of design is not ready yet. Your other designs are safe. You can make a video now.',
      '/',
      'Back to Studio',
    );
    return false;
  }
  let email: string;
  try {
    const me = (await (await core('GET', '/v1/me')).json()) as {
      email: string;
    };
    email = me.email;
  } catch (error) {
    if (error instanceof StudioApiError && error.status === 401) {
      location.replace('/#/login');
      return false;
    }
    stop(
      t('studio.cannotStart'),
      error instanceof Error ? error.message : t('studio.somethingWrong'),
      location.href,
      t('studio.tryAgain'),
    );
    return false;
  }
  let meta: StudioVideoMeta;
  let doc: string | null = null;
  try {
    const id = encodeURIComponent(params.videoId);
    meta = (await (
      await core('GET', `/v1/studio/videos/${id}`)
    ).json()) as StudioVideoMeta;
    const r = await core(
      'GET',
      params.snapshot
        ? `/v1/studio/videos/${id}/snapshots/${encodeURIComponent(params.snapshot)}/doc`
        : `/v1/studio/videos/${id}/doc`,
    );
    if (r.status !== 204) doc = await r.text();
    // The Home box's first message goes to the Agent room once (the Core hands it over only one time).
    if (params.view === 'agent' && !params.preview && meta.has_first_message) {
      const m = (await (
        await core('POST', `/v1/studio/videos/${id}/first-message`, {
          body: '{}',
          headers: { 'Content-Type': 'application/json' },
        })
      ).json()) as { message: string | null };
      if (m.message) {
        try {
          sessionStorage.setItem(FIRST(meta.id), m.message);
        } catch {
          /* a convenience only */
        }
      }
    }
  } catch (error) {
    if (error instanceof StudioApiError && error.status === 404) {
      stop(
        t('studio.videoGone'),
        t('studio.videoGoneText'),
        '/#/projects',
        t('studio.backToProjects'),
      );
      return false;
    }
    stop(
      t('studio.cannotStart'),
      error instanceof Error ? error.message : t('studio.somethingWrong'),
      location.href,
      t('studio.tryAgain'),
    );
    return false;
  }
  let quotaBytes: number | null = null;
  try {
    quotaBytes = (
      (await (await core('GET', '/v1/cloud/usage')).json()) as {
        quota_bytes: number;
      }
    ).quota_bytes;
  } catch {
    /* the Core still enforces the space */
  }
  // The files this video uses come to this browser before the editor opens (so another device never asks to reconnect them).
  if (doc && !params.preview)
    await hydrateMedia(doc, createCoreCloud(email)).catch(() => 0);
  setStudioSession({ params, email, meta, doc, rev: meta.rev, quotaBytes });
  return true;
}
