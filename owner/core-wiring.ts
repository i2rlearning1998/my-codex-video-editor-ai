// Studio M2.9: does the editor's own catalog client work against the Core?
//   node owner/run.mjs owner/core-wiring.ts <coreUrl> <publicKey> [--json]
// It builds the editor's real LibraryClient (the same code the browser runs: signature check, category indexes with
// SHA-256, ETag refresh) with the Core's /catalog/ as its address, then reads a file by its hash. It also asks the Core
// for the tool list and the one library query, in the shapes the editor's doors expect. Exit code 0 = all good.
import { LibraryClient } from '../src/library-client/client';
import { MemoryCache } from '../src/library-client/cache';
import { MemoryMediaStore } from '../src/media/store';
import { CATALOG_CATEGORIES } from '../src/library/format';
import { sha256 } from '../src/library-client/verify';

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

export async function main(args: string[]): Promise<number> {
  const [core, publicKey] = args.filter((a) => !a.startsWith('--'));
  if (!core || !publicKey) {
    console.error('Usage: owner/core-wiring.ts <coreUrl> <publicKey> [--json]');
    return 2;
  }
  const base = core.replace(/\/$/, '');
  const checks: Check[] = [];
  const check = (name: string, ok: boolean, detail = '') =>
    checks.push({ name, ok, detail });

  const client = new LibraryClient({
    url: `${base}/catalog/`,
    publicKey,
    cache: Promise.resolve(new MemoryCache()),
    media: Promise.resolve(new MemoryMediaStore()),
  });
  await client.ready;
  check(
    'the editor reads the Core catalog and verifies its signature',
    client.status.source === 'catalog' && client.status.problem === null,
    `source=${client.status.source} version=${client.status.catalogVersion} problem=${client.status.problem ?? 'none'}`,
  );
  const counts = Object.fromEntries(
    CATALOG_CATEGORIES.map((c) => [c, client.entries(c).length]),
  );
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  check(
    'the editor catalog is filled from the Core',
    total > 50,
    JSON.stringify(counts),
  );
  check(
    'a second refresh is answered "unchanged" (ETag works through the Core)',
    (await client.refresh()) === 'unchanged',
  );
  // Files are named by their SHA-256: fetch one through the Core and compare.
  const entry = client.entries('elements').find((e) => e.thumbUrl);
  if (entry?.thumbUrl) {
    const response = await fetch(client.url(entry.thumbUrl));
    const bytes = new Uint8Array(await response.arrayBuffer());
    const stem = entry.thumbUrl.split('/').pop()?.split('.')[0] ?? '';
    check(
      'a catalog file is fetched through the Core and matches its hash',
      response.status === 200 && (await sha256(bytes)) === stem,
      `${entry.id} ${bytes.length} bytes`,
    );
  } else
    check(
      'a catalog file is fetched through the Core and matches its hash',
      false,
      'no entries',
    );

  const wrongKey = new LibraryClient({
    url: `${base}/catalog/`,
    publicKey: Buffer.alloc(32, 7).toString('base64'),
    cache: Promise.resolve(new MemoryCache()),
    media: Promise.resolve(new MemoryMediaStore()),
  });
  await wrongKey.ready;
  check(
    'a catalog signed by someone else is refused (the editor falls back)',
    wrongKey.status.source === 'fallback',
    `source=${wrongKey.status.source}`,
  );

  // Door 2 and 3 shapes, over HTTP.
  const get = async (path: string) => {
    const response = await fetch(base + path);
    return { status: response.status, body: (await response.json()) as never };
  };
  const query = await get('/v1/library/query?context=video/reel&limit=5');
  const q = query.body as { items?: { id: string; name: { en: string } }[] };
  check(
    'LibrarySource.query: the Core returns a context-ranked page',
    query.status === 200 && Array.isArray(q.items) && q.items.length > 0,
    `${q.items?.length ?? 0} items`,
  );
  const features = await get('/v1/features');
  const f = features.body as { features?: { key: string; name: string }[] };
  const tools = (f.features ?? []).map((x) => ({ id: x.key, title: x.name }));
  check(
    'ToolClient.list: the Core lists tools as {id, title}',
    features.status === 200 &&
      tools.length > 0 &&
      tools.every((t) => t.id && t.title),
    `${tools.length} tools`,
  );

  const failed = checks.filter((c) => !c.ok);
  if (args.includes('--json')) console.log(JSON.stringify({ checks }, null, 2));
  else
    for (const c of checks)
      console.log(
        `${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.detail ? ` (${c.detail})` : ''}`,
      );
  return failed.length ? 1 : 0;
}
