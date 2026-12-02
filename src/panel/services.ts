// Everything the panel talks to, behind interfaces: the Platform Config, the
// account backend (CloudBackend: local now, Supabase later), the gateway with
// its ledger and usage log, and this person's panel data.
import { localAccountBackend, indexedBlobStore } from '../cloud/local';
import {
  cloudConfig,
  type CloudBackend,
  type CloudUser,
} from '../cloud/backend';
import { createSupabaseBackend } from '../cloud/supabase';
import { getStudioSession } from '../studio-mode/session';
import { createCoreCloud } from '../studio-mode/core-cloud';
import { paymentProviders } from '../payments';
import { gatewayBase, liveConfig } from './live-config';
import { remoteGateway, type PanelGateway, type RemoteGateway } from './remote';
import {
  CreditLedger,
  createGateway,
  mockAdapter,
  mockRespond,
  storageLedgerStore,
  storageUsageLog,
  estimateDirector,
  type GatewayRequest,
  type MockFailure,
  type UsageLog,
  preCheck,
} from '../gateway';
import { EXPORTS_KEY, LIMITS_KEY } from '../usage-report';
import { planFor, type Plan, type PlatformConfig } from '../platform-config';
import { IdbBackend, ProjectLibrary } from '../persistence/projects';
import { ASPECT_SIZES, claimLocalData, HANDOFF_KEY } from '../auth-gate';
import { createComposition, createProject } from '../core';
import {
  Workspace,
  type Origin,
  type LibraryKind,
  type VideoStage,
} from '../project/workspace';
import { USER_ASSETS_KEY } from '../project/user-assets';
import { MemoryStore, type MemoryCaps } from '../project/video-memory';
import {
  change as changeRegistry,
  claim as claimRegistry,
  fromWorkspace,
} from '../workspace-rules/registry';
import type { Answers } from '../platform-config';

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface BrandKit {
  colors: string[];
  headingFont: string;
  bodyFont: string;
  logo: string;
}
export interface Prefs {
  plan: string;
  locale: 'en' | 'hi';
  theme: 'dark' | 'light';
  name: string;
  currency: 'INR' | 'USD';
  brandKit: BrandKit;
  drafts: Record<string, Answers>;
  model: string;
  trash: string[];
  /** P2-R3: soft interface sounds (off unless the person turns them on). */
  sound?: boolean;
}
export interface Asset {
  id: string;
  userId: string;
  projectId: string;
  kind: 'text' | 'audio' | 'image' | 'video' | 'captions' | 'pack';
  name: string;
  studioId: string;
  text?: string;
  dataUrl?: string;
  bytes: number;
  createdAt: string;
  /** P4: which of the project's three libraries it is in (none: by studioId). */
  library?: LibraryKind;
  /** P4: set when it is in the Trash. */
  trashedAt?: string | undefined;
  /** P4: an older generation of the same thing this one replaced. */
  replaces?: string;
  /** ROUND-A: the Studio tool's name when it was made (the editor shows it). */
  studioName?: string;
}

export interface Services {
  readonly config: PlatformConfig;
  readonly configFallback: boolean;
  readonly account: CloudBackend & {
    lastResetCode?(email: string): string | null;
  };
  /** The in-browser mock gateway, or the server (VITE_GATEWAY_URL). */
  readonly gateway: PanelGateway;
  /** The server client when VITE_GATEWAY_URL is set, else null. */
  readonly remote: RemoteGateway | null;
  /** Reads plan, credits and usage again (the server's, when used). */
  sync(userId: string): Promise<void>;
  /** Test-mode plan switch (mock payment); real payments come with Admin. */
  switchPlan(userId: string, planId: string): Promise<void>;
  topUp(
    userId: string,
    packId: string,
    currency: 'INR' | 'USD',
  ): Promise<{ ok: true; credits: number } | { ok: false; message: string }>;
  /** Whether a model can be called now (the server knows which keys it has). */
  connected(modelId: string): boolean;
  /** The Plan card's numbers: the server's estimate when it is used. */
  estimate(
    modelId: string,
    methods: readonly string[],
    briefChars: number,
  ): Promise<ReturnType<typeof estimateDirector> | null>;
  /** P2B-26: null when the plan allows it, else the owner's sentence. */
  checkLimit(
    userId: string,
    action: 'export' | 'store' | 'voice-clone' | 'project',
    addMb?: number,
  ): Promise<string | null>;
  readonly usageLog: UsageLog;
  readonly projects: ProjectLibrary;
  ledger(userId: string): CreditLedger;
  prefs(userId: string): Prefs;
  savePrefs(userId: string, p: Prefs): void;
  planOf(userId: string): Plan;
  /** This month's plan credits, given once per plan and month. */
  monthlyGrant(userId: string): void;
  assets(userId: string): Asset[];
  saveAsset(a: Asset): void;
  /** P4: change fields of one asset (Trash, move). */
  patchAsset(id: string, patch: Partial<Asset>): void;
  deleteAsset(id: string): void;
  /** ROUND-A: this person's Projects, Videos and where Director waits. */
  ws(userId: string): Workspace;
  /** ROUND-B B1: what Director remembers (Project memory, Video sheets, chats). */
  mem(userId: string): MemoryStore;
  /**
   * ROUND-A: one more Project or Video under the plan (the server decides
   * when a gateway is used). Null: allowed and registered; else the owner's
   * sentence (or why the server could not be asked) and nothing is made.
   */
  claim(
    userId: string,
    x: { kind: 'project' | 'video'; id: string; projectId?: string },
  ): Promise<string | null>;
  /** ROUND-A: Trash, Restore (checked again) or Delete for good, told to the server. */
  changeWs(
    userId: string,
    x: {
      kind: 'project' | 'video';
      id: string;
      projectId?: string;
      to: 'trash' | 'restore' | 'forget';
    },
  ): Promise<string | null>;
  /** ROUND-A: a Video's editor file exists at once (Projects library + workspace). */
  createVideo(
    userId: string,
    input: {
      projectId: string;
      name: string;
      aspect?: string;
      origin: Origin;
      stage?: VideoStage;
      id?: string;
    },
  ): Promise<string>;
  now(): Date;
}

/** ROUND-B B1: the owner's memory caps (Platform Config, director.context). */
export const memoryCaps = (c: PlatformConfig): MemoryCaps => {
  const x = c.director.context;
  return {
    maxProjectFacts: x.maxProjectFacts,
    maxSheetEntries: x.maxSheetEntries,
    maxFileNotes: x.maxFileNotes,
    maxNoteChars: x.maxNoteChars,
    maxChatsPerVideo: x.maxChatsPerVideo,
    keepTurns: x.keepTurns,
    maxSummaryChars: x.maxSummaryChars,
  };
};

const DEFAULT_PREFS = (c: PlatformConfig): Prefs => ({
  plan: planFor(c, undefined).id,
  locale: c.brand.defaultLocale,
  theme: 'dark',
  name: '',
  currency: 'INR',
  brandKit: { colors: [], headingFont: '', bodyFont: '', logo: '' },
  drafts: {},
  model: '',
  trash: [],
});

export { gatewayBase } from './live-config';

/**
 * Files, My Templates and AI compositions the editor holds per project (by
 * name; the editor writes this index when it saves). They show in the Asset
 * Library next to what the panel made. Read-only here (ids start with "ed:").
 */
export function editorAssets(storage: KV, userId: string): Asset[] {
  type Row = { name: string; kind: string; size?: number };
  let all: Record<
    string,
    { media?: Row[]; templates?: Row[]; ai?: Row[]; at?: string }
  > = {};
  try {
    all = JSON.parse(storage.getItem(`aive.ws.editor.${userId}`) ?? '{}');
  } catch {
    return [];
  }
  const out: Asset[] = [];
  const kinds = ['image', 'video', 'audio'] as const;
  for (const [projectId, entry] of Object.entries(all ?? {})) {
    const at = entry.at ?? new Date(0).toISOString();
    const add = (library: LibraryKind, rows: Row[] | undefined) =>
      (rows ?? []).forEach((row, i) =>
        out.push({
          id: `ed:${projectId}:${library}:${i}`,
          userId,
          projectId,
          kind:
            library === 'media' &&
            (kinds as readonly string[]).includes(row.kind)
              ? (row.kind as 'image' | 'video' | 'audio')
              : 'pack',
          name: row.name,
          studioId: 'editor',
          bytes: row.size ?? 0,
          createdAt: at,
          library,
        }),
      );
    add('media', entry.media);
    add('templates', entry.templates);
    add('ai', entry.ai);
  }
  return out;
}

export async function createServices(
  storage: KV,
  options: {
    mockFailure?: MockFailure | ((r: GatewayRequest) => MockFailure);
    latencyMs?: number;
  } = {},
): Promise<Services> {
  // P2B-14: the live config (server, else Supabase, else this browser).
  const gatewayUrl = gatewayBase();
  const cloud = cloudConfig();
  const live = await liveConfig(storage);
  const config = live.config;
  // P2B-12: Supabase accounts when its public settings exist, else local.
  // Studio M3: opened from the Studio shell, the account is the Studio login (the Core), not an editor sign-in.
  const studio = getStudioSession();
  const account = studio
    ? createCoreCloud(studio.email)
    : cloud
      ? createSupabaseBackend(cloud)
      : localAccountBackend({ storage, blobs: indexedBlobStore() });
  const usageLog = storageUsageLog(storage);
  const ledgers = new Map<string, CreditLedger>();
  const workspaces = new Map<string, Workspace>();
  const memories = new Map<string, MemoryStore>();
  const ledger = (u: string) => {
    if (!ledgers.has(u))
      ledgers.set(u, new CreditLedger(storageLedgerStore(storage, u)));
    return ledgers.get(u)!;
  };
  const prefsKey = (u: string) => `aive.panel.${u}`;
  const prefs = (u: string): Prefs => {
    try {
      const raw = JSON.parse(
        storage.getItem(prefsKey(u)) ?? 'null',
      ) as Partial<Prefs> | null;
      return { ...DEFAULT_PREFS(config), ...(raw ?? {}) };
    } catch {
      return DEFAULT_PREFS(config);
    }
  };
  const savePrefs = (u: string, p: Prefs) =>
    storage.setItem(prefsKey(u), JSON.stringify(p));
  const ASSETS = USER_ASSETS_KEY;
  const allAssets = (): Asset[] => {
    try {
      const v = JSON.parse(storage.getItem(ASSETS) ?? '[]') as unknown;
      return Array.isArray(v) ? (v as Asset[]) : [];
    } catch {
      return [];
    }
  };
  // P2B-13: projects belong to the person who made them.
  let ownerId = '';
  const projects = new ProjectLibrary(
    new IdbBackend(),
    undefined,
    undefined,
    () =>
      ownerId
        ? { id: ownerId, legacy: claimLocalData(storage, ownerId) }
        : null,
  );
  let projectCount = 0;
  void projects
    .list()
    .then((l) => (projectCount = l.length))
    .catch(() => undefined);
  // P2B-25: exports the editor made in this browser (no server).
  const exportsThisMonth = (u: string) => {
    try {
      const m = new Date().toISOString().slice(0, 7);
      return (
        JSON.parse(storage.getItem(EXPORTS_KEY(u)) ?? '[]') as { at: string }[]
      ).filter((e) => e.at.startsWith(m)).length;
    } catch {
      return 0;
    }
  };
  const storageMbOf = (u: string) =>
    Math.ceil(
      allAssets()
        .filter((a) => a.userId === u)
        .reduce((s, a) => s + a.bytes, 0) / 1_048_576,
    );
  const services: Services = {
    config,
    configFallback:
      live.version === 0 && storage.getItem('aive.platformConfig') !== null,
    account,
    remote: null,
    sync: async () => {},
    switchPlan: async () => {},
    topUp: async () => ({ ok: false, message: '' }),
    connected: () => true,
    estimate: async () => null,
    checkLimit: async () => null,
    usageLog,
    projects,
    ledger,
    prefs,
    savePrefs,
    planOf: (u) => planFor(config, prefs(u).plan),
    monthlyGrant: (u) => {
      const plan = planFor(config, prefs(u).plan);
      const month = new Date().toISOString().slice(0, 7);
      if (plan.monthlyCredits > 0)
        ledger(u).grant(
          plan.monthlyCredits,
          `grant:${plan.id}:${month}`,
          `${plan.id} ${month}`,
        );
    },
    // A build's files wait as `handoff:<id>` until the editor names the
    // project it opened (P2B-23).
    assets: (u) => [
      ...allAssets()
        .filter((a) => a.userId === u)
        .map((a) => {
          const m = /^handoff:(.+)$/.exec(a.projectId);
          const pid = m && storage.getItem(`${HANDOFF_KEY(m[1]!)}.project`);
          return pid ? { ...a, projectId: pid } : a;
        }),
      ...editorAssets(storage, u),
    ],
    saveAsset: (a) =>
      storage.setItem(ASSETS, JSON.stringify([...allAssets(), a])),
    patchAsset: (id, patch) =>
      storage.setItem(
        ASSETS,
        JSON.stringify(
          allAssets().map((a) => (a.id === id ? { ...a, ...patch } : a)),
        ),
      ),
    deleteAsset: (id) =>
      storage.setItem(
        ASSETS,
        JSON.stringify(allAssets().filter((a) => a.id !== id)),
      ),
    ws: (u) => {
      let w = workspaces.get(u);
      if (!w) workspaces.set(u, (w = new Workspace(storage, u)));
      return w;
    },
    mem: (u) => {
      let m = memories.get(u);
      if (!m)
        memories.set(
          u,
          (m = new MemoryStore(storage, u, () => memoryCaps(config))),
        );
      return m;
    },
    // ROUND-A: no gateway: the same rules as the server, on this browser's
    // own workspace.
    claim: async (u, x) => {
      const ws = services.ws(u);
      ws.reload();
      try {
        claimRegistry(
          fromWorkspace(ws.doc()),
          x,
          config,
          services.planOf(u),
          services.prefs(u).locale,
        );
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },
    changeWs: async (u, x) => {
      const ws = services.ws(u);
      ws.reload();
      try {
        changeRegistry(
          fromWorkspace(ws.doc()),
          x,
          config,
          services.planOf(u),
          services.prefs(u).locale,
        );
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    },
    createVideo: async (u, input) => {
      const aspect = input.aspect ?? '16:9';
      const [width, height] = ASPECT_SIZES[aspect] ?? ASPECT_SIZES['16:9']!;
      const name = [...input.name.trim()].slice(0, 80).join('') || 'Untitled';
      const project = createProject(name);
      if (input.id) project.id = input.id;
      project.compositions = [
        createComposition({ name, width, height, fps: 30 }),
      ];
      ownerId = u;
      await projects.save(project);
      projectCount += 1;
      services.ws(u).addVideo({
        id: project.id,
        projectId: input.projectId,
        name,
        origin: input.origin,
        aspect,
        ...(input.stage ? { stage: input.stage } : {}),
      });
      return project.id;
    },
    now: () => new Date(),
    gateway: undefined as unknown as PanelGateway,
  };
  const gateway = createGateway({
    config: () => config,
    adapters: {
      mock: mockAdapter({
        latencyMs: options.latencyMs ?? 150,
        respond: mockRespond,
        ...(options.mockFailure ? { failure: options.mockFailure } : {}),
      }),
      // Real providers are reached only through the gateway server
      // (VITE_GATEWAY_URL); their adapters never ship to the browser.
    },
    ledger,
    usageLog,
    limits: (u) => {
      const mine = services.assets(u);
      return {
        exportsThisMonth: exportsThisMonth(u),
        storageMb: Math.ceil(mine.reduce((s, a) => s + a.bytes, 0) / 1_048_576),
        voiceClones: mine.filter(
          (a) =>
            a.studioId === 'voice-clone' ||
            (a.studioId === 'voice' && a.name.includes('clone')),
        ).length,
        // ROUND-A: Projects (containers), not editor files.
        projects: services.ws(u).projects().length,
      };
    },
  });
  const local: PanelGateway = {
    remote: false,
    run: async (x) => gateway.run(x),
    startJob: async (x) => gateway.startJob(x),
    counts: (u) => gateway.counts(u),
  };
  const w = services as unknown as Record<string, unknown>;
  w.gateway = local;
  // P2B-26: the editor reads the plan's export limit from this bridge.
  const bridge = (u: string) => {
    const plan = services.planOf(u);
    const m = config.limitMessages.exports;
    const n = plan.limits.exportsPerMonth;
    storage.setItem(
      LIMITS_KEY(u),
      JSON.stringify({
        exportsPerMonth: n,
        storageMb: plan.limits.storageMb,
        message: (
          (m && ((services.prefs(u).locale === 'hi' && m.hi) || m.en)) ||
          'Your plan allows {n} exports a month.'
        ).replace(/\{n\}/g, String(n)),
      }),
    );
  };
  const projectsNow = async () =>
    (projectCount = (await projects.list().catch(() => [])).length);
  w.sync = async (u: string) => {
    ownerId = u;
    await projectsNow();
    bridge(u);
  };
  w.checkLimit = async (
    u: string,
    action: 'export' | 'store' | 'voice-clone' | 'project',
    addMb?: number,
  ) => {
    await projectsNow();
    try {
      preCheck({
        config,
        plan: services.planOf(u),
        action,
        ...(addMb !== undefined ? { addMb } : {}),
        maxCredits: 0,
        locale: services.prefs(u).locale,
        usage: { ...gateway.counts(u), callsLastMinute: 0, creditsToday: 0 },
      });
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  };
  w.switchPlan = async (u: string, planId: string) => {
    services.savePrefs(u, { ...services.prefs(u), plan: planId });
    services.monthlyGrant(u);
  };
  w.topUp = async (u: string, packId: string, currency: 'INR' | 'USD') => {
    const pack = config.topUps.find((t) => t.id === packId);
    const provider = paymentProviders(config, currency)[0];
    if (!pack || !provider)
      return { ok: false, message: 'No payment method is switched on.' };
    const r = await provider.pay({
      credits: pack.credits,
      amount: currency === 'INR' ? pack.price.inr : pack.price.usd,
      currency,
      key: `${pack.id}-${Date.now().toString(36)}`,
    });
    if (!r.ok) return r;
    ledger(u).grant(
      pack.credits,
      `topup:${r.paymentId}`,
      `${pack.id} ${provider.id}`,
    );
    return { ok: true, credits: pack.credits };
  };
  // The offline mock gateway can only reach the mock models.
  w.connected = (modelId: string) =>
    config.models.find((m) => m.id === modelId)?.providerId === 'mock';
  w.estimate = async (
    modelId: string,
    methods: readonly string[],
    briefChars: number,
  ) => {
    const model = config.models.find((m) => m.id === modelId);
    return model
      ? estimateDirector(config, model, { briefChars, methods })
      : null;
  };
  if (gatewayUrl) {
    // P2B-08: the server holds the keys and the credits.
    let local: { email: string; token: string; exp: number } | null = null;
    const token = async () => {
      const jwt = await account.accessToken();
      if (jwt) return jwt;
      const me = await account.user();
      if (!me?.email) throw new Error('Please log in first.');
      if (
        !local ||
        local.email !== me.email ||
        local.exp < Date.now() / 1000 + 60
      ) {
        const res = await fetch(
          `${gatewayUrl.replace(/\/$/, '')}/v1/local/token`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: me.email }),
          },
        );
        const body = (await res.json().catch(() => ({}))) as { token?: string };
        if (!body.token) throw new Error('Please log in first.');
        local = {
          email: me.email,
          token: body.token,
          exp: JSON.parse(
            atob(
              body.token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'),
            ),
          ).exp,
        };
      }
      return local.token;
    };
    const remote = remoteGateway(gatewayUrl, token);
    w.remote = remote;
    w.gateway = remote.gateway;
    w.sync = async (u: string) => {
      ownerId = u;
      // P2B-27: the server keeps the real project count and storage.
      await remote
        .api('/usage/report', {
          projects: await projectsNow(),
          storageMb: storageMbOf(u),
        })
        .catch(() => undefined);
      await remote.sync();
      bridge(u);
      // ROUND-C2: what Claude made through the connector (and back).
      await syncClaudeNow(u).catch((e) =>
        console.debug('[panel] Claude sync skipped', e),
      );
    };
    const syncClaudeNow = async (u: string) => {
      const { syncClaude } = await import('./claude-sync');
      const { openMediaStore } = await import('../media/store');
      const media = await openMediaStore().catch(() => null);
      await syncClaude({
        remote,
        ws: services.ws(u),
        saveProject: (doc) => projects.save(doc as never),
        hasProject: async (id) =>
          (await projects.list()).some((p) => p.id === id),
        media,
        kv: localStorage,
        // ROUND-C3 (5.1): Claude's graphics in the Video's AI library: the
        // editor's My library for that Video (as the Director's plan
        // graphics, pack plan-graphics) and a row in the Asset Library.
        graphics: async (videoId, items) => {
          const { CreatorLibrary } = await import('../library/creator-library');
          const lib = new CreatorLibrary(Promise.resolve(media), () => videoId);
          await lib.ready;
          const have = new Set(lib.list().map((e) => e.key));
          const entries = items
            .filter((g) => !have.has(`plan-graphics/${g.id}`))
            .map((g) => ({
              key: `plan-graphics/${g.id}`,
              packId: 'plan-graphics',
              packName: { en: 'New graphics', hi: 'नए ग्राफ़िक' },
              packVersion: 1,
              item: {
                id: g.id,
                type: 'motion',
                name: { en: g.name.slice(0, 80) },
                tags: ['ai-graphic'],
                data: { tier: g.tier, source: g.source, meta: g.meta },
              },
              name: g.name,
              addedAt: new Date().toISOString(),
              motionMeta: {
                ...g.meta,
                name: g.name,
                category: (g.meta.category as string | undefined) ?? 'AI',
                params: (g.meta.params as unknown[] | undefined) ?? [],
                ...(g.summary ? { summary: g.summary } : {}),
              },
            }));
          if (entries.length) await lib.add(entries as never);
        },
        memory: (videoId, sheet, notes) => {
          // The same store AI mode reads (aive.vmem.<user>); a line or a
          // note already there is kept once.
          void import('../project/video-memory').then(({ MemoryStore }) => {
            const mem = new MemoryStore(
              localStorage,
              u,
              () => services.config.director.context,
            );
            for (const line of sheet) mem.note(videoId, 'decisions', line);
            for (const n of notes)
              mem.fileNote(
                videoId,
                { name: n.name, kind: n.kind, bytes: n.bytes },
                n.note,
              );
          });
        },
        asset: {
          has: (id) => services.assets(u).some((a) => a.id === id),
          save: (row) => services.saveAsset({ ...row, userId: u }),
        },
        fetchMedia: async (fp) => {
          const res = await fetch(
            `${gatewayUrl.replace(/\/$/, '')}/v1/mcp/media/${fp}`,
            { headers: { authorization: `Bearer ${await token()}` } },
          ).catch(() => null);
          return res?.ok ? res.blob() : null;
        },
      });
    };
    w.checkLimit = async (
      _u: string,
      action: 'export' | 'store' | 'voice-clone' | 'project',
      addMb?: number,
    ) => {
      await remote
        .api('/usage/report', { projects: await projectsNow() })
        .catch(() => undefined);
      try {
        await remote.api('/limits/check', {
          action,
          ...(addMb !== undefined ? { addMb } : {}),
        });
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    };
    w.ledger = () => remote.ledger();
    // ROUND-A: the server decides; a failure to reach it never lets a new
    // Project or Video through.
    const ask = async (path: string, body: unknown) => {
      try {
        await remote.api(path, body);
        return null;
      } catch (e) {
        return (e as Error).message || 'The server could not be reached.';
      }
    };
    let synced = '';
    const syncWs = async (u: string) => {
      const ws = services.ws(u);
      ws.reload();
      const doc = ws.doc();
      const known = doc.projects.map((p) => ({
        id: p.id,
        trashed: !!p.trashedAt,
        videos: doc.videos
          .filter((v) => v.projectId === p.id)
          .map((v) => ({ id: v.id, trashed: !!v.trashedAt })),
      }));
      const sig = JSON.stringify(known);
      if (sig === synced) return;
      await remote.api('/workspace/sync', { projects: known });
      synced = sig;
    };
    w.claim = async (u: string, x: unknown) => {
      // What this browser already holds is known to the server first.
      await syncWs(u).catch(() => undefined);
      return ask('/workspace/claim', x);
    };
    w.changeWs = async (_u: string, x: unknown) => ask('/workspace/change', x);
    w.planOf = (u: string) => {
      const plan = planFor(config, remote.plan() ?? services.prefs(u).plan);
      // ROUND-C5 (3.6): the server's answer after the owner's overrides.
      const a = remote.access();
      return a
        ? {
            ...plan,
            features: a.features,
            limits: { ...plan.limits, ...a.limits } as typeof plan.limits,
          }
        : plan;
    };
    w.monthlyGrant = () => {};
    w.switchPlan = async (u: string, planId: string) => {
      await remote.api('/plan', {
        plan: planId,
        paymentKey: `plan-${planId}-${Date.now().toString(36)}`,
      });
      await services.sync(u);
    };
    w.topUp = async (u: string, packId: string, currency: 'INR' | 'USD') => {
      try {
        await remote.api('/topup', {
          packId,
          currency,
          paymentKey: `${packId}-${Date.now().toString(36)}`,
        });
        await services.sync(u);
        return {
          ok: true,
          credits: config.topUps.find((t) => t.id === packId)?.credits ?? 0,
        };
      } catch (e) {
        return { ok: false, message: (e as Error).message };
      }
    };
    w.connected = (modelId: string) =>
      remote.models().some((m) => m.id === modelId && m.connected);
    w.estimate = async (
      modelId: string,
      methods: readonly string[],
      briefChars: number,
    ) =>
      remote.api<ReturnType<typeof estimateDirector>>('/estimate', {
        modelId,
        methods,
        briefChars,
      });
  }
  return services;
}
export type { CloudUser };
