// Studio M2.4: the library service the Core talks to ([SM2-040] to [SM2-043]).
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLibraryService, sameSecret } from '../../owner/library-service';

const root = mkdtempSync(path.join(tmpdir(), 'aive-libsvc-'));
const SECRET = 'a-long-enough-secret-for-the-test-1234';
const port = 44_000 + Math.floor(Math.random() * 1500);
const url = `http://127.0.0.1:${port}/rpc`;
let server: Server;

const call = async (method: string, params?: object, secret = SECRET) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}` },
    body: JSON.stringify({ method, params }),
  });
  return { status: response.status, body: (await response.json()) as never };
};

beforeAll(async () => {
  process.env.LIBRARY_DATA_DIR = path.join(root, 'data');
  process.env.LIBRARY_CATALOG_DIR = path.join(root, 'out');
  process.env.LIBRARY_KEYS_DIR = path.join(root, 'keys');
  server = createLibraryService(SECRET).server;
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve()),
  );
});
afterAll(() => {
  server.close();
});

describe('library service', () => {
  it('[SM2-040] refuses to start without a long secret, and compares secrets exactly', () => {
    expect(() => createLibraryService('short')).toThrow(/at least/);
    expect(sameSecret('abc', 'abc')).toBe(true);
    expect(sameSecret('abc', 'abd')).toBe(false);
    expect(sameSecret('abc', 'abcd')).toBe(false);
  });

  it('[SM2-041] answers only a correct bearer secret, POST /rpc and listed methods', async () => {
    expect(
      (await call('health', {}, 'wrong-secret-wrong-secret-wrong')).status,
    ).toBe(401);
    const noAuth = await fetch(url, { method: 'POST', body: '{}' });
    expect(noAuth.status).toBe(401);
    const get = await fetch(url, {
      headers: { authorization: `Bearer ${SECRET}` },
    });
    expect(get.status).toBe(401);
    expect((await call('health')).body).toEqual({ result: { ok: true } });
    expect((await call('constructor')).status).toBe(404);
    expect((await call('rotateKey')).status).toBe(404);
  });

  it('[SM2-042] lists the seeded catalog, signs a manifest and hides an item', async () => {
    expect(existsSync(path.join(root, 'out', 'manifest.json'))).toBe(true);
    const list = (await call('list')).body as { result: { id: string }[] };
    expect(list.result.length).toBeGreaterThan(0);
    const id = list.result[0]!.id;
    const changed = await call('update', { id, change: { hidden: true } });
    expect(changed.status).toBe(200);
    const bad = await call('update', { id: 'nope-nope', change: {} });
    expect(bad.status).toBe(400);
    const key = (await call('publicKey')).body as {
      result: { publicKey: string; keyId: string };
    };
    expect(key.result.publicKey.length).toBeGreaterThan(20);
    expect(JSON.stringify(key)).not.toContain('PRIVATE');
  });

  it('[SM2-043] rejects an upload that is not files and a bad rollback', async () => {
    expect((await call('upload', { files: [] })).status).toBe(400);
    expect((await call('upload', { files: [{ name: 1 }] })).status).toBe(400);
    expect((await call('rollback', { to: 0 })).status).toBe(400);
  });
});
