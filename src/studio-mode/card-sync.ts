// Phase 1 / M8: the editor's AI cards (My library, the AI category) kept in the person's cloud, in the One Library.
// Every build / Import code is a NEW card (never replaces an earlier one). The document behind a card stays hidden:
// only this file reads it back, to fill the editor's own list. A card belongs to the editor (video) it was made in;
// "Import AI templates" can bring a card of another video into this one.
import type { CardSync, CloudCard } from '../library/card-sync-types';
import { core, StudioApiError } from './core-cloud';

interface CardInfo {
  readonly id: string;
  readonly label: string;
  readonly video_id: string | null;
  readonly created_at: string;
}
const J = { 'Content-Type': 'application/json' };

export function studioCardSync(videoId: string): CardSync {
  const q = (extra: string) =>
    `/v1/studio/library/cards?card_type=pack${extra}`;
  const infos = async (path: string) =>
    (
      (await (await core('GET', path)).json()) as {
        cards: readonly CardInfo[];
      }
    ).cards;
  const doc = async (id: string): Promise<unknown> =>
    (await core('GET', `/v1/studio/library/cards/${id}/doc`)).json();
  return {
    async mine(): Promise<CloudCard[]> {
      const rows = await infos(q(`&video_id=${encodeURIComponent(videoId)}`));
      return rows.map((r) => ({ id: r.id, videoId: r.video_id ?? videoId }));
    },
    async others(limit: number): Promise<CloudCard[]> {
      const rows = (await infos(q('')))
        .filter((r) => r.video_id !== videoId)
        .slice(-limit);
      return rows.map((r) => ({ id: r.id, videoId: r.video_id ?? '' }));
    },
    doc,
    async push(entry, label, thumbnail): Promise<string> {
      const body = JSON.stringify({
        doc: entry,
        label: label.slice(0, 120) || 'AI card',
        card_type: 'pack',
        source: 'editor',
        video_id: videoId,
        ...(thumbnail && thumbnail.length < 380_000
          ? { thumb: thumbnail }
          : {}),
      });
      const r = await core('POST', '/v1/studio/library/cards', {
        body,
        headers: J,
      });
      return ((await r.json()) as { id: string }).id;
    },
    async trash(id) {
      await core('POST', '/v1/studio/library/trash', {
        body: JSON.stringify({ ids: [id] }),
        headers: J,
      });
    },
    async restore(id) {
      try {
        await core('POST', '/v1/studio/library/restore', {
          body: JSON.stringify({ ids: [id] }),
          headers: J,
        });
      } catch (error) {
        if (!(error instanceof StudioApiError && error.status === 404))
          throw error;
      }
    },
    async rename(id, name) {
      await core('PATCH', `/v1/studio/library/items/${id}`, {
        body: JSON.stringify({ label: name.slice(0, 120) }),
        headers: J,
      });
    },
  };
}
