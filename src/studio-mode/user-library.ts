// Studio: "Your library" inside the editor's Media panel. The person's One Library (uploads, Dream Lab results, files the agent
// made) is listed here, so what they keep in Studio is one tap away in the editor. Tapping a file adds it to THIS video's media
// (the bytes are copied into the project's media, as an import). Everything the Core sends is data: names are plain text.
import { core } from './core-cloud';
import { t } from '../i18n';

interface LibItem {
  id: string;
  label: string;
  type: 'image' | 'video' | 'audio' | string;
  mime: string;
  seconds?: number | null;
  thumb?: string;
}

const KINDS = ['all', 'image', 'video', 'audio'] as const;
type Kind = (typeof KINDS)[number];

export function mountUserLibrary(o: {
  /** Where it goes: a block shown with the Media rail panel. */
  host: HTMLElement;
  videoId: string;
  /** Adds the file to the project's media (the editor's own quiet import). */
  importFile(file: File): Promise<boolean>;
  toast(text: string, kind: 'info' | 'success' | 'error'): void;
}) {
  const box = o.host;
  box.classList.add('studio-user-lib');
  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'studio-user-lib-head';
  head.setAttribute('aria-expanded', 'false');
  head.textContent = t('studio.lib.title');
  const body = document.createElement('div');
  body.className = 'studio-user-lib-body';
  body.hidden = true;
  const chips = document.createElement('div');
  chips.className = 'studio-user-lib-chips';
  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'studio-user-lib-search';
  search.placeholder = t('studio.lib.search');
  search.setAttribute('aria-label', t('studio.lib.search'));
  const list = document.createElement('div');
  list.className = 'studio-user-lib-list';
  list.setAttribute('role', 'list');
  body.append(chips, search, list);
  box.append(head, body);

  let kind: Kind = 'all';
  let loaded = false;
  let timer = 0;
  const label = (k: Kind) =>
    t(
      k === 'all'
        ? 'studio.lib.all'
        : k === 'image'
          ? 'studio.lib.images'
          : k === 'video'
            ? 'studio.lib.videos'
            : 'studio.lib.audio',
    );
  const drawChips = () => {
    chips.replaceChildren(
      ...KINDS.map((k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'studio-user-lib-chip' + (k === kind ? ' on' : '');
        b.textContent = label(k);
        b.addEventListener('click', () => {
          kind = k;
          drawChips();
          void load();
        });
        return b;
      }),
    );
  };
  const say = (text: string) => {
    const p = document.createElement('p');
    p.className = 'studio-user-lib-note';
    p.textContent = text;
    list.replaceChildren(p);
  };
  const row = (item: LibItem) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'studio-user-lib-row';
    b.setAttribute('role', 'listitem');
    b.title = t('studio.lib.add');
    const pic = document.createElement('span');
    pic.className = 'studio-user-lib-thumb';
    if (item.thumb && item.thumb.startsWith('data:image/')) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = item.thumb;
      pic.append(img);
    } else pic.textContent = item.type === 'audio' ? '♪' : item.type === 'video' ? '▶' : '▣';
    const name = document.createElement('span');
    name.className = 'studio-user-lib-name';
    name.textContent = item.label;
    const len = document.createElement('small');
    len.textContent = item.seconds ? `${Math.round(item.seconds * 10) / 10} s` : '';
    b.append(pic, name, len);
    b.addEventListener('click', () => void add(item, b));
    return b;
  };
  const add = async (item: LibItem, button: HTMLButtonElement) => {
    button.disabled = true;
    try {
      const r = await core(
        'GET',
        `/v1/studio/library/items/${encodeURIComponent(item.id)}/file`,
      );
      const blob = await r.blob();
      const ext = (item.mime.split('/')[1] ?? 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5);
      const clean = item.label.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'library file';
      const name = /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.${ext || 'bin'}`;
      const ok = await o.importFile(
        new File([blob], name, { type: item.mime || blob.type }),
      );
      o.toast(ok ? t('studio.lib.added') : t('studio.lib.failed'), ok ? 'success' : 'error');
    } catch {
      o.toast(t('studio.lib.failed'), 'error');
    } finally {
      button.disabled = false;
    }
  };
  async function load() {
    say(t('studio.lib.loading'));
    try {
      const q = new URLSearchParams({ limit: '60' });
      if (kind !== 'all') q.set('type', kind);
      if (search.value.trim()) q.set('q', search.value.trim());
      // the person's account files and the files that belong to this video
      const r = await core('GET', `/v1/studio/library?${q}`);
      const data = (await r.json()) as { items: LibItem[] };
      const items = data.items.filter((i) => ['image', 'video', 'audio'].includes(i.type));
      if (!items.length) say(t('studio.lib.empty'));
      else list.replaceChildren(...items.map(row));
      loaded = true;
    } catch (error) {
      say(error instanceof Error ? error.message : t('studio.lib.failed'));
    }
  }
  head.addEventListener('click', () => {
    const open = body.hidden;
    body.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
    if (open && !loaded) void load();
  });
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => void load(), 300);
  });
  drawChips();
  void o.videoId;
  return { reload: () => void load() };
}
