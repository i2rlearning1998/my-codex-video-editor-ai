// Phase 1 / M8: My Templates in the person's cloud (the One Library), on by default in Studio.
// A template saved in any of the person's editors is kept in the cloud, so Studio's other editors can import it;
// deleting it in the editor removes it from the cloud too. A cloud that cannot be reached changes nothing:
// the browser copy keeps working and is sent again next time.
import type { CloudBackend, CloudLibraryRow } from '../host-api/cloud';
import { myTemplates, type MyTemplate } from '../ui/my-templates';

const ID = (videoId: string, id: string) => `${videoId}:templates:${id}`;

export function mountTemplatesSync(o: {
  cloud: Pick<
    CloudBackend,
    'listLibrary' | 'saveLibraryItem' | 'deleteLibraryItem'
  >;
  videoId: string;
}) {
  const sent = new Set<string>();
  let busy = Promise.resolve();
  const parse = (row: CloudLibraryRow): MyTemplate | null => {
    try {
      const value = JSON.parse(row.document) as MyTemplate;
      return value && typeof value.id === 'string' && value.scene
        ? value
        : null;
    } catch {
      return null;
    }
  };
  const pull = async () => {
    const rows = (await o.cloud.listLibrary()).filter(
      (row) => row.kind === 'templates',
    );
    const have = new Set(myTemplates.list().map((item) => item.id));
    const fresh: MyTemplate[] = [];
    for (const row of rows) {
      const item = parse(row);
      if (!item) continue;
      sent.add(item.id);
      if (!have.has(item.id)) fresh.push(item);
    }
    // Items from the cloud join the list (newest first is how the panel sorts); a template deleted here stays gone.
    for (const item of fresh.reverse()) myTemplates.save(item);
  };
  const push = async () => {
    const now = myTemplates.list();
    const ids = new Set(now.map((item) => item.id));
    for (const item of now) {
      if (sent.has(item.id)) continue;
      try {
        await o.cloud.saveLibraryItem({
          id: ID(o.videoId, item.id),
          projectId: o.videoId,
          kind: 'templates',
          name: item.name,
          document: JSON.stringify(item),
          thumbnail: item.poster ?? null,
        });
        sent.add(item.id);
      } catch {
        /* too big or offline: kept in the browser */
      }
    }
    for (const id of [...sent]) {
      if (ids.has(id)) continue;
      // deleted in the editor: gone from the cloud as well (whichever editor saved it)
      try {
        const rows = (await o.cloud.listLibrary()).filter(
          (row) =>
            row.kind === 'templates' && row.id.endsWith(`:templates:${id}`),
        );
        for (const row of rows) await o.cloud.deleteLibraryItem(row.id);
        sent.delete(id);
      } catch {
        /* tried again at the next change */
      }
    }
  };
  const run = (job: () => Promise<void>) => {
    busy = busy.then(job).catch(() => undefined);
  };
  run(async () => {
    await pull();
    await push();
  });
  return myTemplates.onChange(() => run(push));
}
