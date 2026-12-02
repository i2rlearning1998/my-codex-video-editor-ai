// Studio M2.4: the library publisher as a small service for the Core.
//
// The Core (Python, StudioForge) owns the one Admin. It does not rewrite the
// publish gate, the thumbnails or the Ed25519 signing: it asks this service,
// which wraps the same `OwnerLibrary` the owner app uses. The service is for
// the Core only:
//   - it listens on 127.0.0.1 and nothing else,
//   - every call must carry `Authorization: Bearer <LIBRARY_SERVICE_SECRET>`
//     (compared in constant time) and the service refuses to start without a
//     secret of at least 24 characters,
//   - only the methods in METHODS can be called, with a size cap per call.
// The catalog folder it writes (LIBRARY_CATALOG_DIR) is served read-only by
// the Core at /catalog/ for the editor to fetch and verify.
//
//   node owner/run.mjs owner/library-service.ts
// Env: LIBRARY_SERVICE_PORT (4320), LIBRARY_SERVICE_SECRET, and the folders
// of owner/cli.ts (LIBRARY_DATA_DIR, LIBRARY_CATALOG_DIR, LIBRARY_KEYS_DIR).
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { dirs } from './cli';
import { ensureKeys } from './catalog/keys';
import { openGateBrowser } from './catalog/browser';
import { seedCatalog } from './catalog/seed';
import { defaultSeedSources } from './catalog/sources';
import { OwnerLibrary } from './server/library';

export const MAX_BODY = 60 * 1024 * 1024;
export const MIN_SECRET = 24;

interface Call {
  method: string;
  params?: Record<string, unknown>;
}

/** Same bytes only; a different length is a plain no. */
export function sameSecret(given: string, wanted: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(wanted);
  return a.length === b.length && timingSafeEqual(a, b);
}

const readBody = (request: IncomingMessage): Promise<string> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('The request is too large.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });

/** The calls the Core may make. Anything else is refused. */
export function methods(library: OwnerLibrary, dirsOut: string) {
  type Params = Record<string, unknown>;
  const str = (value: unknown, name: string): string => {
    if (typeof value !== 'string' || !value)
      throw new Error(`${name} must be text.`);
    return value;
  };
  return {
    health: () => ({ ok: true }),
    list: (p: Params) =>
      library.list({
        ...(typeof p.category === 'string' ? { category: p.category } : {}),
        ...(typeof p.sub === 'string' ? { sub: p.sub } : {}),
        ...(typeof p.section === 'string' ? { section: p.section } : {}),
        ...(typeof p.q === 'string' ? { q: p.q } : {}),
      }),
    categories: () => library.categories(),
    taxonomy: () => library.taxonomy(),
    versions: () => library.versions(),
    update: (p: Params) =>
      library.update(str(p.id, 'id'), (p.change ?? {}) as never),
    remove: (p: Params) => library.remove(str(p.id, 'id')),
    rollback: (p: Params) => {
      const to = Number(p.to);
      if (!Number.isInteger(to) || to < 1)
        throw new Error('The version must be a whole number.');
      return library.rollback(to);
    },
    upload: async (p: Params) => {
      const files = Array.isArray(p.files) ? p.files : [];
      if (!files.length || files.length > 200)
        throw new Error('Send between 1 and 200 files.');
      const gateFiles = files.map((file) => {
        const f = file as { name?: unknown; base64?: unknown };
        if (typeof f.name !== 'string' || typeof f.base64 !== 'string')
          throw new Error('Each file needs a name and base64 bytes.');
        return {
          name: path.basename(f.name),
          bytes: new Uint8Array(Buffer.from(f.base64, 'base64')),
        };
      });
      const license = p.license as
        { name: string; credit?: string } | undefined;
      const place = p.place as never;
      return library.upload(gateFiles, license, place);
    },
    file: (p: Params) => {
      const file = library.filePath(str(p.name, 'name'));
      return file ? { base64: readFileSync(file).toString('base64') } : null;
    },
    controls: () => library.controls(),
    saveControls: (p: Params) => library.saveControls(p.off),
    saveConfig: (p: Params) => library.saveConfig(p.config),
    taxonomyOp: (p: Params) => library.taxonomyOp(p.op as never),
    publicKey: () => {
      const keys = ensureKeys(dirs().keysDir);
      return { publicKey: keys.publicKey, keyId: keys.keyId };
    },
    outDir: () => ({ outDir: dirsOut }),
  };
}

export function createLibraryService(secret: string): {
  server: Server;
  library: OwnerLibrary;
} {
  if (secret.length < MIN_SECRET)
    throw new Error(
      `LIBRARY_SERVICE_SECRET must be at least ${MIN_SECRET} characters.`,
    );
  const { dataDir, outDir, keysDir } = dirs();
  ensureKeys(keysDir);
  if (!existsSync(path.join(outDir, 'manifest.json')))
    seedCatalog(defaultSeedSources(), {
      dataDir,
      outDir,
      keys: ensureKeys(keysDir),
    });
  const library = new OwnerLibrary({
    dataDir,
    outDir,
    keysDir,
    openBrowser: openGateBrowser,
  });
  const table = methods(library, outDir) as Record<
    string,
    (p: Record<string, unknown>) => unknown
  >;
  const server = createServer((request, response) => {
    const send = (status: number, body: unknown) => {
      const text = JSON.stringify(body);
      response.writeHead(status, {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
      });
      response.end(text);
    };
    void (async () => {
      const auth = request.headers.authorization ?? '';
      if (
        request.method !== 'POST' ||
        request.url !== '/rpc' ||
        !auth.startsWith('Bearer ') ||
        !sameSecret(auth.slice(7), secret)
      )
        return send(401, { error: 'Not allowed.' });
      let call: Call;
      try {
        call = JSON.parse(await readBody(request)) as Call;
      } catch (error) {
        return send(400, {
          error: error instanceof Error ? error.message : 'Bad request.',
        });
      }
      const fn = Object.hasOwn(table, call.method)
        ? table[call.method]
        : undefined;
      if (!fn) return send(404, { error: 'Unknown method.' });
      try {
        const result = await fn(call.params ?? {});
        send(200, { result });
      } catch (error) {
        send(400, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  });
  return { server, library };
}

export async function main(_args: string[] = []): Promise<number> {
  const port = Number(process.env.LIBRARY_SERVICE_PORT ?? 4320);
  const secret = process.env.LIBRARY_SERVICE_SECRET ?? '';
  const { server } = createLibraryService(secret);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  console.log(`Library service: http://127.0.0.1:${port}/rpc`);
  await new Promise<void>((resolve) => {
    const stop = () => {
      server.close();
      resolve();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
  return 0;
}
