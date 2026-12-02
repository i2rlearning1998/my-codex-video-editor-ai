// P3-ENGINE:begin
import { z } from 'zod';
import '../src/kits/standard';
import { createEntitlementService, type EntitlementDeps } from './entitlements';
import { createPaymentGateways, type PaymentOptions } from './payments';
import { createPaymentRoutes, rawBody, writeReply } from './payments/routes';
import { PaymentAwarePeople } from './payments/people';
import { createAdminRoutes, ownsAdminPath } from './admin/routes';
import type { P3AdminSettings } from '../src/contracts/p3';
// P3-ENGINE:end
// P2-R2 (P2B-01, P2B-04, P2B-36): the gateway's HTTP API. JSON in and out,
// versioned under /v1. Every call but the public config needs a signed-in
// person; every rule of src/gateway runs here, on the server.
import { createHash, randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import {
  createGateway,
  estimateDirector,
  estimateStudio,
  GatewayError,
  preCheck,
  type GatewayRequest,
  type Job,
  type LimitedAction,
} from '../src/gateway';
import {
  defaultModelFor,
  modelAvailability,
  modelById,
  planFor,
  providerById,
  studioById,
  maintenanceFor,
  c5,
  effectivePlan,
  featureFor,
  becauseText,
  type AccessRules,
  type PlatformConfig,
} from '../src/platform-config';

/** ROUND-C5 (1.6): new writes refused under maintenance (normal people). */
const MAINTENANCE_WRITES = new Set([
  'POST /v1/workspace/claim',
  'POST /v1/workspace/change',
  'POST /v1/workspace/sync',
  'POST /v1/run',
  'POST /v1/reserve',
  'POST /v1/plan',
  'POST /v1/topup',
]);
import { mockPayment } from '../src/payments';
import { AuthError, signLocalToken, type Caller } from './auth';
import { createServerTools, realResolve } from './tools';
import { safeFetch } from '../src/tools/net-guard';
import { createMcpMount, McpHttpError } from './mcp/mount';
import { providerConnected, serverAdapters, type Env } from './adapters';
import { storeConfig } from './config';
import { People } from './state';
import type { Profile, Store } from './store';
import {
  change,
  claim,
  LimitError,
  merge,
  validId,
  type Registry,
} from './workspace-registry';

/** ROUND-A: a registry limit becomes the gateway's refusal (403). */
function asGateway<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof LimitError)
      throw new GatewayError(e.code, e.message, e.detail);
    throw e;
  }
}
/** ROUND-A: Projects not in the Trash. */
const liveProjects = (r: Registry) =>
  Object.values(r.projects).filter((p) => !p.trashed).length;
// P3-WIRING:begin
import { p3KeyRoutes, p3ReadBody, p3Setup } from './keys/mount';
// P3-WIRING:end

export const API_VERSION = 'v1';
const MAX_BODY = 256 * 1024;
// P3-INTEGRATION: a model request that carries pictures (vision) may be larger,
// but only for a signed-in person (checked before the body is read).
const MAX_RUN_BODY = 12 * 1024 * 1024;

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const bad = (message = 'The request is not valid.') =>
  new HttpError(400, 'bad-request', message);

export interface ServerOptions {
  // P3-ENGINE:begin
  /** Trusted admin/config services; absence keeps the P3 endpoint unavailable. */
  readonly p3Entitlements?: Omit<
    EntitlementDeps,
    'store' | 'config' | 'secret' | 'now'
  >;
  readonly p3Settings?: () => P3AdminSettings;
  readonly paymentOptions?: Omit<
    PaymentOptions,
    'fetch' | 'now' | 'replayWindowSeconds'
  >;
  // P3-ENGINE:end
  readonly store: Store;
  readonly env: Env;
  readonly authenticate: (header: string | undefined) => Promise<Caller>;
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  readonly log?: (line: string) => void;
  /** ROUND-C1: the tools' fetch and DNS (tests point them at local fakes). */
  readonly toolRuntime?: {
    readonly fetch?: import('../src/tools/net-guard').HttpFetch;
    readonly resolve?: import('../src/tools/net-guard').Resolver;
  };
  /** Adapter tuning for tests (fast retries, polling). */
  readonly adapterOptions?: {
    timeoutMs?: number;
    retries?: number;
    sleep?: (ms: number) => Promise<void>;
    pollMs?: number;
  };
}

const STATUS: Record<string, number> = {
  shortage: 402,
  'not-connected': 503,
  'provider-error': 502,
  'bad-output': 502,
  timeout: 504,
  'rate-limited': 503,
  'rate-limit': 429,
  'model-unknown': 400,
  'tool-unknown': 403,
};
const statusOf = (code: string) => STATUS[code] ?? 403;
const month = (t: number) => new Date(t).toISOString().slice(0, 7);

/** Numbers from a request: finite, within range, else a plain 400. */
const n = (v: unknown, min: number, max: number, int = true): number => {
  if (
    typeof v !== 'number' ||
    !Number.isFinite(v) ||
    v < min ||
    v > max ||
    (int && !Number.isInteger(v))
  )
    throw bad('A number in the request is out of range.');
  return v;
};
const str = (v: unknown, max = 200): string => {
  if (typeof v !== 'string' || !v.length || v.length > max)
    throw bad('A text field in the request is missing or too long.');
  return v;
};
const ID = /^[A-Za-z0-9._:-]{1,120}$/;
const key = (v: unknown) => {
  const k = str(v, 120);
  if (!ID.test(k)) throw bad('The request key is not valid.');
  return k;
};

/** The settings a browser may see: no provider address, no secret name. */
export function publicConfig(c: PlatformConfig): PlatformConfig {
  return {
    ...c,
    providers: c.providers.map(({ baseUrl: _baseUrl, ...p }) => ({
      ...p,
      keyRef: 'SERVER_SECRET',
    })),
  };
}

export function createServerApp(o: ServerOptions) {
  const now = o.now ?? (() => Date.now());
  const log = o.log ?? (() => {});
  // ROUND-C4: how long a published config may stay cached (default 30 s).
  const ttl = Number(o.env.CONFIG_TTL_MS ?? '');
  const cfg = storeConfig(
    o.store,
    now,
    Number.isFinite(ttl) && ttl >= 0 && o.env.CONFIG_TTL_MS ? ttl : 30_000,
  );
  // P3-ENGINE:begin
  const people = o.p3Settings
    ? new PaymentAwarePeople(o.store, now)
    : new People(o.store, now);
  const p3Payments = o.p3Settings
    ? createPaymentRoutes(
        {
          store: o.store,
          config: async () => (await cfg.get()).config,
          settings: o.p3Settings,
          gateways: createPaymentGateways(o.env, {
            ...o.paymentOptions,
            ...(o.fetch ? { fetch: o.fetch } : {}),
            now,
            replayWindowSeconds: () =>
              o.p3Settings!().webhookReplayWindowSeconds,
          }),
          returnOrigins: (o.env.SERVER_ORIGINS ?? '')
            .split(',')
            .filter(Boolean),
          now,
        },
        o.fetch,
      )
    : null;
  const p3Admin = p3Payments
    ? createAdminRoutes({
        store: o.store,
        config: async () => (await cfg.get()).config,
        payments: p3Payments.service,
        now,
      })
    : null;
  // P3-ENGINE:end
  const limits = new Map<
    string,
    {
      exportsThisMonth: number;
      storageMb: number;
      voiceClones: number;
      projects: number;
    }
  >();
  // P3-INTEGRATION: one entitlement service for the signed read and the check.
  const entitlementService = () =>
    createEntitlementService({
      settings: o.p3Settings ?? o.p3Entitlements!.settings,
      userState: async (userId) => ({
        flags: await o.store.flags(userId),
        suspended: (await o.store.profile(userId))?.suspended ?? false,
      }),
      emergency: () => o.store.emergency(),
      ...o.p3Entitlements,
      store: o.store,
      config: async () => (await cfg.get()).config,
      secret: () => o.env.ENTITLEMENT_SECRET,
      now,
    });
  // P3-WIRING:begin
  // P3-INTEGRATION: vault changes go to Part 1's chained audit log.
  const p3 = p3Setup(
    o,
    () => cfg.current().config,
    log,
    async (row) => {
      log(
        `audit ${row.action} ${row.target} by ${row.actor.slice(0, 8)} ${JSON.stringify(row.detail)}`,
      );
      await o.store.appendAudit(row);
    },
  );
  o = p3.options;
  // P3-WIRING:end
  const serverTools = createServerTools({
    env: () => o.env,
    fetch: o.toolRuntime?.fetch,
    resolve: o.toolRuntime?.resolve,
    usage: people.usageLog(),
    now,
  });
  // ROUND-C2: the Claude connector (/mcp, OAuth, the export card).
  const mcp = createMcpMount({
    env: o.env,
    now,
    store: o.store,
    config: async () => (await cfg.get()).config,
    authenticate: (h) => o.authenticate(h),
    log,
    services: {
      // The person as the rest of the server sees them (profile, grant).
      person: async (userId) => {
        const email = (await o.store.profile(userId))?.email ?? '';
        const { config, plan, profile } = await prepare({
          userId,
          email,
          admin: false,
        });
        return { config, plan, locale: profile.locale };
      },
      balance: (u) => people.ledgerNow(u).balance(),
      // ROUND-C3 (2.3): a Studio run through the same /v1/run path the
      // panel's Studio uses (limits, credits, usage log); and which models
      // are connected (so Claude is offered only Studios that can run).
      studioRun: async (u, body) => {
        const profile = await o.store.profile(u);
        return routes['POST /v1/run']!(body, {
          userId: u,
          email: profile?.email ?? '',
          admin: false,
        } as Caller) as Promise<{ result: unknown; credits: number }>;
      },
      connected: (c, modelId) => connected(c, modelId),
      testMode: () => o.env.MCP_TEST_MODE === '1',
      charge: (u, credits, note, key) => {
        const l = people.ledgerNow(u);
        const r = l.reserve(credits, key, note);
        l.settle(r.id, credits, `${key}:settle`);
        return true;
      },
      usage: people.usageLog(),
      flushUsage: (u) => people.flushUsage(u),
      // The shared tools (src/tools) exactly as /v1/tools/run runs them.
      serverTool: async (userId, videoId, tool, input) => {
        const { config, plan } = await prepare({
          userId,
          email: '',
          admin: false,
        });
        return serverTools.run({
          tool,
          input,
          videoId: videoId.slice(0, 80),
          userId,
          config,
          plan,
          balance: people.ledgerNow(userId).balance(),
          charge: (credits, note) => {
            const l = people.ledgerNow(userId);
            const r = l.reserve(
              credits,
              `${userId}:tool:${randomUUID()}`,
              note,
            );
            l.settle(r.id, credits, `${userId}:tool:${r.id}`);
          },
        });
      },
      claim: async (userId, kind, id, projectId) => {
        const { config, plan } = await prepare({
          userId,
          email: '',
          admin: false,
        });
        const reg = await o.store.workspaceRegistry(userId);
        const next = asGateway(() =>
          claim(
            reg,
            {
              kind,
              id,
              ...(projectId ? { projectId } : {}),
              origin: 'claude',
            },
            config,
            plan,
            localeOf(userId),
          ),
        );
        await o.store.saveWorkspaceRegistry(userId, next);
        await o.store.setCounter(userId, 'projects', liveProjects(next));
      },
      checkExport: async (userId) => {
        const { config, plan } = await prepare({
          userId,
          email: '',
          admin: false,
        });
        preCheck({
          locale: localeOf(userId),
          config,
          plan,
          action: 'export',
          maxCredits: 0,
          usage: {
            ...gateway.counts(userId),
            callsLastMinute: 0,
            creditsToday: 0,
          },
        });
      },
      countExport: async (userId) => {
        await o.store.addExport(userId, month(now()), 'claude');
        limits.set(userId, {
          ...(limits.get(userId) ?? {
            storageMb: 0,
            voiceClones: 0,
            projects: 0,
          }),
          exportsThisMonth: await o.store.exportsCount(userId, month(now())),
        });
      },
      // import_media: the network guard, the server's DNS, a size cap.
      download: async (url, maxBytes) => {
        const r = await safeFetch(url, {
          fetch:
            o.toolRuntime?.fetch ??
            ((u, init) => fetch(u, init as RequestInit)),
          resolve: o.toolRuntime?.resolve ?? realResolve,
          timeoutMs: 60_000,
          maxBytes,
        });
        if (r.status < 200 || r.status >= 300)
          throw new Error(`the site answered ${r.status}`);
        if (r.bytes.length >= maxBytes)
          throw new Error(
            'the file is larger than the 200 MB the server takes',
          );
        return { bytes: r.bytes, contentType: r.contentType };
      },
    },
  });
  const gateway = createGateway({
    config: () => cfg.current().config,
    adapters: serverAdapters({
      env: o.env,
      ...(o.fetch ? { fetch: o.fetch } : {}),
      ...(o.adapterOptions ?? {}),
    }),
    ledger: (u) => people.ledgerNow(u),
    usageLog: people.usageLog(),
    limits: (u) =>
      limits.get(u) ?? {
        exportsThisMonth: 0,
        storageMb: 0,
        voiceClones: 0,
        projects: 0,
      },
    now,
  });
  const jobs = new Map<
    string,
    { userId: string; job: Job; at: number; tools: string[] }
  >();
  const ipHits = new Map<string, { at: number; n: number }>();
  const ipPerMinute = Number(o.env.SERVER_IP_PER_MINUTE ?? 600) || 600;
  // P4 security: sign-in failures per address are limited more tightly, and
  // behind a proxy the real address is read from X-Forwarded-For (only when
  // the owner says the proxy is trusted).
  const badAuth = new Map<string, { at: number; n: number }>();
  const badAuthPerMinute = Number(o.env.SERVER_BAD_AUTH_PER_MINUTE ?? 30) || 30;
  const trustProxy = o.env.TRUST_PROXY === '1';
  const clientIp = (req: IncomingMessage) => {
    const forwarded = trustProxy
      ? String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          ?.trim()
      : '';
    return (forwarded || (req.socket.remoteAddress ?? '?')).replace(
      /^::ffff:/,
      '',
    );
  };
  /** Counts a hit in a one-minute window; old windows are dropped so the maps stay small. */
  const hitWindow = (
    map: Map<string, { at: number; n: number }>,
    id: string,
    max: number,
  ) => {
    const t = now();
    if (map.size > 5000)
      for (const [k, v] of map) if (t - v.at > 60_000) map.delete(k);
    const hit = map.get(id);
    if (!hit || t - hit.at > 60_000) {
      map.set(id, { at: t, n: 1 });
      return false;
    }
    return ++hit.n > max;
  };
  const origins = new Set(
    (
      o.env.SERVER_ORIGINS ??
      'http://127.0.0.1:4173,http://localhost:4173,http://127.0.0.1:5173,http://localhost:5173'
    )
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  );

  const connected = (c: PlatformConfig, modelId: string) => {
    const m = modelById(c, modelId);
    const p = m && providerById(c, m.providerId);
    return !!p && providerConnected(p, o.env);
  };
  const requireConnected = (c: PlatformConfig, modelId: string) => {
    if (!connected(c, modelId)) {
      const m = modelById(c, modelId);
      const p = m && providerById(c, m.providerId);
      throw new GatewayError(
        'not-connected',
        `${p?.name ?? 'That model'} is not connected yet.`,
      );
    }
  };

  async function profileOf(
    c: Caller,
    config: PlatformConfig,
  ): Promise<Profile> {
    let p = await o.store.profile(c.userId);
    if (!p) {
      p = {
        id: c.userId,
        email: c.email,
        plan: planFor(config, undefined).id,
        locale: config.brand.defaultLocale,
        brandKit: {},
        createdAt: new Date(now()).toISOString(),
      };
      await o.store.saveProfile(p);
    } else if (!p.email && c.email) {
      // ROUND-C5 (3.3): a profile made first by Claude's connector has no
      // email yet; the person's own sign-in gives it (overrides, cohorts).
      p = { ...p, email: c.email };
      await o.store.saveProfile(p);
    }
    // This month's plan credits, once per plan and month (P2B-11).
    const plan = planFor(config, p.plan);
    if (plan.monthlyCredits > 0)
      await people.withLedger(c.userId, (l) =>
        l.grant(
          plan.monthlyCredits,
          `grant:${plan.id}:${month(now())}`,
          `${plan.id} ${month(now())}`,
        ),
      );
    return p;
  }
  const locales = new Map<string, 'en' | 'hi'>();
  async function prepare(c: Caller) {
    const { config } = await cfg.get();
    const profile = await profileOf(c, config);
    await people.ready(c.userId);
    limits.set(c.userId, {
      exportsThisMonth: await o.store.exportsCount(c.userId, month(now())),
      storageMb: await o.store.counter(c.userId, 'storageMb'),
      voiceClones: await o.store.counter(c.userId, 'voiceClones'),
      projects: await o.store.counter(c.userId, 'projects'),
    });
    locales.set(c.userId, profile.locale);
    // ROUND-C5 (3.3): the plan after the owner's switches, rollouts and
    // overrides (exactly the plan when he set none). Every check below reads
    // this plan's features and limits: the panel, the editor and Claude.
    const rules = await o.store.accessRules();
    const plan = effectivePlan(
      config,
      rules,
      { userId: c.userId, email: c.email, plan: planFor(config, profile.plan) },
      now(),
    );
    return { config, profile, plan };
  }
  const localeOf = (u: string) => locales.get(u) ?? 'en';
  const sweep = async () => {
    for (const [id, j] of jobs)
      if (now() - j.at > 30 * 60_000) {
        jobs.delete(id);
        await people
          .withLedger(j.userId, () => j.job.fail())
          .catch(() => undefined);
      }
  };

  async function readBody(
    req: IncomingMessage,
    limit = MAX_BODY,
  ): Promise<Record<string, unknown>> {
    // P3-WIRING:begin
    if (req.method === 'PUT' || req.method === 'DELETE')
      return p3ReadBody(req, MAX_BODY, () =>
        bad('The request is not valid JSON.'),
      );
    // P3-WIRING:end
    if (req.method !== 'POST') return {};
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > limit)
        throw new HttpError(413, 'too-large', 'The request is too large.');
      chunks.push(chunk as Buffer);
    }
    if (!size) return {};
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
      return v as Record<string, unknown>;
    } catch {
      throw bad('The request is not valid JSON.');
    }
  }

  type Handler = (b: Record<string, unknown>, c: Caller) => Promise<unknown>;
  const routes: Record<string, Handler> = {
    'GET /v1/me': async (_b, c) => {
      const { profile, plan } = await prepare(c);
      const l = people.ledgerNow(c.userId);
      return {
        userId: c.userId,
        email: c.email,
        plan: plan.id,
        locale: profile.locale,
        balance: l.balance(),
        held: l.held(),
        // ROUND-C5 (3.6): what this person has now (the panel's locks).
        features: plan.features,
        limits: plan.limits,
      };
    },
    'GET /v1/balance': async (_b, c) => {
      await prepare(c);
      const l = people.ledgerNow(c.userId);
      return { balance: l.balance(), held: l.held() };
    },
    'GET /v1/ledger': async (_b, c) => {
      await prepare(c);
      return { rows: [...people.ledgerNow(c.userId).history()].slice(-500) };
    },
    'GET /v1/usage': async (_b, c) => {
      const { plan } = await prepare(c);
      return {
        ...gateway.counts(c.userId),
        limits: plan.limits,
        plan: plan.id,
      };
    },
    'GET /v1/models': async (_b, c) => {
      const { config, plan } = await prepare(c);
      return {
        models: config.models
          .filter((m) => modelAvailability(config, plan, m.id).ok)
          .map((m) => ({
            id: m.id,
            name: m.name,
            kind: m.kind,
            tier: m.tier,
            roles: m.roles,
            recommended: m.recommendedForDirector,
            // P4: the roles the owner chose this model as the main one for.
            mainFor: Object.entries(config.assignments)
              .filter(([, id]) => id === m.id)
              .map(([role]) => role),
            connected: connected(config, m.id),
            tested: m.tested,
            // P3-INTEGRATION: a client prefers a real model to the offline one.
            mock: providerById(config, m.providerId)?.kind === 'mock',
          })),
      };
    },
    'POST /v1/estimate': async (b, c) => {
      const { config } = await prepare(c);
      const model = modelById(config, str(b.modelId, 60));
      if (!model)
        throw new GatewayError('model-unknown', 'That model does not exist.');
      if (b.kind === 'studio') {
        const s = studioById(config, str(b.studioId, 60));
        if (!s) throw bad('That tool does not exist.');
        return estimateStudio(
          config,
          s,
          model,
          (b.answers ?? {}) as Record<string, unknown>,
        );
      }
      const methods = Array.isArray(b.methods)
        ? b.methods.map((m) => str(m, 60))
        : [];
      if (!methods.length || methods.length > 40)
        throw bad('A plan needs 1 to 40 scenes.');
      return estimateDirector(config, model, {
        briefChars: n(b.briefChars, 0, 200_000),
        methods,
      });
    },
    'POST /v1/reserve': async (b, c) => {
      const { config, plan } = await prepare(c);
      await sweep();
      const modelId = str(b.modelId, 60);
      requireConnected(config, modelId);
      const tools = Array.isArray(b.tools)
        ? b.tools.map((t) => {
            const x = t as { id?: unknown; maxCredits?: unknown };
            return {
              id: str(x.id, 60),
              maxCredits: n(x.maxCredits, 0, 1_000_000),
            };
          })
        : [];
      const k = key(b.key);
      const job = await people.withLedger(c.userId, () =>
        gateway.startJob({
          userId: c.userId,
          plan,
          role: str(b.role, 60),
          modelId,
          maxCredits: n(b.maxCredits, 1, 1_000_000),
          ...(b.videoCredits !== undefined
            ? { videoCredits: n(b.videoCredits, 0, 1_000_000) }
            : {}),
          key: `${c.userId}:${k}`,
          tools,
        }),
      );
      const known = jobs.get(job.reservationId);
      if (!known)
        jobs.set(job.reservationId, {
          userId: c.userId,
          job,
          at: now(),
          tools: tools.map((t) => t.id),
        });
      await people.flushUsage(c.userId);
      return { jobId: job.reservationId, reserved: job.reserved };
    },
    'POST /v1/call': async (b, c) => {
      const { config, plan } = await prepare(c);
      const j = jobs.get(str(b.jobId, 120));
      if (!j || j.userId !== c.userId)
        throw new HttpError(404, 'no-job', 'That build is not open any more.');
      const modelId = str(b.modelId, 60);
      requireConnected(config, modelId);
      if (!modelAvailability(config, plan, modelId).ok)
        throw new GatewayError(
          'model-plan',
          'Your plan does not include that model.',
        );
      try {
        const r = await j.job.call(
          str(b.role, 60),
          modelId,
          request(b.request),
        );
        return { result: r };
      } finally {
        await people.flushUsage(c.userId);
      }
    },
    'POST /v1/settle': async (b, c) => {
      await prepare(c);
      const id = str(b.jobId, 120);
      const j = jobs.get(id);
      if (!j || j.userId !== c.userId)
        throw new HttpError(404, 'no-job', 'That build is not open any more.');
      jobs.delete(id);
      if (b.fail === true) {
        await people.withLedger(c.userId, () => j.job.fail());
        return { credits: 0, refunded: j.job.reserved };
      }
      const used = await people.withLedger(c.userId, () =>
        j.job.finish(n(b.workCredits, 0, 1_000_000)),
      );
      return { credits: used, refunded: j.job.reserved - used };
    },
    'POST /v1/run': async (b, c) => {
      const { config, plan } = await prepare(c);
      const modelId = str(b.modelId, 60);
      requireConnected(config, modelId);
      const action =
        b.action === undefined
          ? undefined
          : (str(b.action, 20) as LimitedAction);
      const k = key(b.key);
      const maxCredits = n(b.maxCredits, 1, 1_000_000);
      // Reserve under the lock; the provider call runs outside it.
      const job = await people.withLedger(c.userId, () => {
        preCheck({
          locale: localeOf(c.userId),
          config,
          plan,
          modelId,
          ...(b.toolId ? { toolId: str(b.toolId, 60) } : {}),
          ...(Array.isArray(b.requires)
            ? { requires: b.requires.map((x) => str(x, 60)) }
            : {}),
          ...(action ? { action } : {}),
          ...(b.addMb !== undefined
            ? { addMb: n(b.addMb, 0, 1_000_000, false) }
            : {}),
          maxCredits,
          usage: gateway.counts(c.userId),
        });
        return gateway.startJob({
          userId: c.userId,
          plan,
          role: str(b.role, 60),
          modelId,
          maxCredits,
          key: `${c.userId}:${k}`,
        });
      });
      try {
        const result = await job.call(
          str(b.role, 60),
          modelId,
          request(b.request),
        );
        const credits = await people.withLedger(c.userId, () =>
          job.finish(n(b.workCredits ?? 0, 0, 1_000_000)),
        );
        if (action === 'voice-clone')
          await o.store.setCounter(
            c.userId,
            'voiceClones',
            (await o.store.counter(c.userId, 'voiceClones')) + 1,
          );
        return { result, credits };
      } catch (e) {
        await people.withLedger(c.userId, () => job.fail());
        throw e;
      } finally {
        await people.flushUsage(c.userId);
      }
    },
    // ROUND-C1: the shared tools (search media and the web, check plans and
    // graphics) with keys from the vault and credits from the ledger.
    'POST /v1/tools/run': async (b, c) => {
      const { config, plan } = await prepare(c);
      const tool = str(b.tool, 40);
      const out = await serverTools.run({
        tool,
        input: b.input ?? {},
        videoId: typeof b.videoId === 'string' ? b.videoId.slice(0, 80) : '',
        userId: c.userId,
        config,
        plan,
        balance: people.ledgerNow(c.userId).balance(),
        charge: (credits, note) => {
          const l = people.ledgerNow(c.userId);
          const r = l.reserve(
            credits,
            `${c.userId}:tool:${randomUUID()}`,
            note,
          );
          l.settle(r.id, credits, `${c.userId}:tool:${r.id}`);
        },
      });
      await people.flushUsage(c.userId);
      return out;
    },
    'POST /v1/limits/check': async (b, c) => {
      const { config, plan } = await prepare(c);
      const action = str(b.action, 20) as LimitedAction;
      if (!['export', 'store', 'voice-clone', 'project'].includes(action))
        throw bad('Unknown limit.');
      preCheck({
        locale: localeOf(c.userId),
        config,
        plan,
        action,
        ...(b.addMb !== undefined
          ? { addMb: n(b.addMb, 0, 1_000_000, false) }
          : {}),
        maxCredits: 0,
        usage: {
          ...gateway.counts(c.userId),
          callsLastMinute: 0,
          creditsToday: 0,
        },
      });
      return { ok: true };
    },
    'POST /v1/exports': async (b, c) => {
      const { config, plan } = await prepare(c);
      const kind = str(b.kind, 20);
      preCheck({
        locale: localeOf(c.userId),
        config,
        plan,
        action: 'export',
        maxCredits: 0,
        usage: {
          ...gateway.counts(c.userId),
          callsLastMinute: 0,
          creditsToday: 0,
        },
      });
      return { count: await o.store.addExport(c.userId, month(now()), kind) };
    },
    'POST /v1/usage/report': async (b, c) => {
      await prepare(c);
      // P4 security: where the server can measure what a person stores (the
      // database), the browser's numbers are ignored: it cannot hide usage.
      if (o.store.measureUsage) {
        const m = await o.store.measureUsage(c.userId);
        // ROUND-A: projects are the registry's (a Project holds many
        // editor files, which the database counts).
        const reg = await o.store.workspaceRegistry(c.userId);
        await o.store.setCounter(
          c.userId,
          'projects',
          Object.keys(reg.projects).length ? liveProjects(reg) : m.projects,
        );
        await o.store.setCounter(c.userId, 'storageMb', m.storageMb);
        return { ok: true };
      }
      // ROUND-A: once the server holds the person's Projects, the browser's
      // number is ignored.
      const reg = await o.store.workspaceRegistry(c.userId);
      if (Object.keys(reg.projects).length)
        await o.store.setCounter(c.userId, 'projects', liveProjects(reg));
      else if (b.projects !== undefined)
        await o.store.setCounter(
          c.userId,
          'projects',
          n(b.projects, 0, 100_000),
        );
      if (b.storageMb !== undefined)
        await o.store.setCounter(
          c.userId,
          'storageMb',
          n(b.storageMb, 0, 10_000_000, false),
        );
      return { ok: true };
    },
    // ROUND-A: Projects and Videos. The server keeps their ids and Trash
    // state and decides the plan's limits (projects, videos per project); a
    // browser only asks. A refusal is the owner's sentence and nothing is
    // registered. The `projects` counter (the entitlement check) follows the
    // registry.
    'POST /v1/workspace/claim': async (b, c) => {
      const { config, plan } = await prepare(c);
      const kind = str(b.kind, 10);
      if (kind !== 'project' && kind !== 'video') throw bad('Unknown kind.');
      if (!validId(b.id) || (kind === 'video' && !validId(b.projectId)))
        throw bad('A project or video id is missing.');
      const reg = await o.store.workspaceRegistry(c.userId);
      const next = asGateway(() =>
        claim(
          reg,
          {
            kind,
            id: b.id as string,
            ...(kind === 'video' ? { projectId: b.projectId as string } : {}),
          },
          config,
          plan,
          localeOf(c.userId),
        ),
      );
      await o.store.saveWorkspaceRegistry(c.userId, next);
      await o.store.setCounter(c.userId, 'projects', liveProjects(next));
      return { ok: true };
    },
    'POST /v1/workspace/change': async (b, c) => {
      const { config, plan } = await prepare(c);
      const kind = str(b.kind, 10);
      const to = str(b.to, 10);
      if (kind !== 'project' && kind !== 'video') throw bad('Unknown kind.');
      if (to !== 'trash' && to !== 'restore' && to !== 'forget')
        throw bad('Unknown change.');
      if (!validId(b.id) || (kind === 'video' && !validId(b.projectId)))
        throw bad('A project or video id is missing.');
      const reg = await o.store.workspaceRegistry(c.userId);
      const next = asGateway(() =>
        change(
          reg,
          {
            kind,
            id: b.id as string,
            to,
            ...(kind === 'video' ? { projectId: b.projectId as string } : {}),
          },
          config,
          plan,
          localeOf(c.userId),
        ),
      );
      await o.store.saveWorkspaceRegistry(c.userId, next);
      await o.store.setCounter(c.userId, 'projects', liveProjects(next));
      return { ok: true };
    },
    // What this browser already holds (made before Round A or offline). It
    // only adds; a new Project or Video always goes through /claim.
    'POST /v1/workspace/sync': async (b, c) => {
      await prepare(c);
      if (!Array.isArray(b.projects))
        throw bad('A list of projects is missing.');
      const known = (b.projects as unknown[]).flatMap((x) => {
        const p = x as { id?: unknown; trashed?: unknown; videos?: unknown };
        if (!validId(p.id) || !Array.isArray(p.videos)) return [];
        return [
          {
            id: p.id,
            trashed: p.trashed === true,
            videos: (p.videos as { id?: unknown; trashed?: unknown }[])
              .filter((v) => validId(v?.id))
              .map((v) => ({
                id: v.id as string,
                trashed: v.trashed === true,
              })),
          },
        ];
      });
      const next = merge(await o.store.workspaceRegistry(c.userId), known);
      await o.store.saveWorkspaceRegistry(c.userId, next);
      await o.store.setCounter(c.userId, 'projects', liveProjects(next));
      return { ok: true, projects: liveProjects(next) };
    },
    'POST /v1/plan': async (b, c) => {
      // P4 security: the offline test payment never runs on a live server.
      if (o.env.AUTH_MODE === 'supabase')
        throw new HttpError(
          403,
          'hosted-checkout',
          'Use hosted checkout to change a paid plan or buy credits.',
        );
      const { config, profile } = await prepare(c);
      const target = config.plans.find(
        (p) => p.id === str(b.plan, 60) && p.public,
      );
      if (!target) throw bad('That plan does not exist.');
      const pay = config.payments.find((p) => p.enabled && p.kind === 'mock');
      if (!pay)
        throw new GatewayError(
          'not-connected',
          'No payment method is switched on.',
        );
      const r = await mockPayment(pay).pay({
        credits: target.monthlyCredits || 1,
        amount: target.price.inr,
        currency: 'INR',
        key: key(b.paymentKey),
      });
      if (!r.ok) throw new HttpError(402, 'payment', r.message);
      await o.store.saveProfile({ ...profile, plan: target.id });
      await prepare(c);
      return { plan: target.id, balance: people.ledgerNow(c.userId).balance() };
    },
    'POST /v1/topup': async (b, c) => {
      if (o.env.AUTH_MODE === 'supabase')
        throw new HttpError(
          403,
          'hosted-checkout',
          'Use hosted checkout to change a paid plan or buy credits.',
        );
      const { config } = await prepare(c);
      const pack = config.topUps.find((t) => t.id === str(b.packId, 60));
      if (!pack) throw bad('That credit pack does not exist.');
      const cur = b.currency === 'USD' ? 'USD' : 'INR';
      const pay = config.payments.find(
        (p) => p.enabled && p.kind === 'mock' && p.currencies.includes(cur),
      );
      if (!pay)
        throw new GatewayError(
          'not-connected',
          'No payment method is switched on.',
        );
      const r = await mockPayment(pay).pay({
        credits: pack.credits,
        amount: cur === 'INR' ? pack.price.inr : pack.price.usd,
        currency: cur,
        key: key(b.paymentKey),
      });
      if (!r.ok) throw new HttpError(402, 'payment', r.message);
      const balance = await people.withLedger(c.userId, (l) => {
        l.grant(
          pack.credits,
          `topup:${c.userId}:${r.paymentId}`,
          `${pack.id} ${pay.id}`,
        );
        return l.balance();
      });
      return { balance };
    },
    // ROUND-C5 (3.3 to 3.5): the owner's overrides, cohorts and "Who has
    // this?" (admin surface only; the Owner App's routes call these).
    'GET /v1/admin/access': async (_b, c) => {
      if (!c.admin) throw new HttpError(403, 'admin', 'Only the owner.');
      return { rules: await o.store.accessRules() };
    },
    'POST /v1/admin/access': async (b, c) => {
      if (!c.admin) throw new HttpError(403, 'admin', 'Only the owner.');
      const rules = b.rules as AccessRules;
      if (
        !rules ||
        !Array.isArray(rules.overrides) ||
        !Array.isArray(rules.cohorts)
      )
        throw bad('The access rules are not readable.');
      await o.store.saveAccessRules(rules);
      await o.store.appendAudit({
        at: new Date(now()).toISOString(),
        actor: c.userId,
        action: 'access.save',
        target: typeof b.what === 'string' ? b.what.slice(0, 120) : 'access',
        detail: {
          reason: typeof b.note === 'string' ? b.note.slice(0, 300) : '',
        },
      });
      return { ok: true };
    },
    'POST /v1/admin/access/who': async (b, c) => {
      if (!c.admin) throw new HttpError(403, 'admin', 'Only the owner.');
      const { config } = await cfg.get();
      const rules = await o.store.accessRules();
      const key = typeof b.feature === 'string' ? b.feature.slice(0, 60) : '';
      const lang = b.lang === 'hi' ? 'hi' : 'en';
      const em = await o.store.emergency();
      const people = (await o.store.profiles()).map((p) => {
        const r = featureFor(
          config,
          rules,
          { userId: p.id, email: p.email ?? '', plan: planFor(config, p.plan) },
          key,
          now(),
          em.aiOff,
        );
        return {
          userId: p.id,
          email: p.email ?? '',
          plan: p.plan,
          on: r.on,
          why: becauseText(r.because, config, lang),
        };
      });
      return { people, count: people.filter((p) => p.on).length };
    },
    'POST /v1/config': async (b, c) => {
      if (!c.admin)
        throw new HttpError(
          403,
          'admin',
          'Only the owner can change the settings.',
        );
      const v = await cfg
        .save(
          b.config,
          typeof b.note === 'string' ? b.note : '',
          b.publish === true,
        )
        .catch((e: Error) => {
          throw bad(e.message);
        });
      // P3-INTEGRATION: an owner's settings change is in the audit chain.
      await o.store.appendAudit({
        at: new Date(now()).toISOString(),
        actor: c.userId,
        action: 'config.save',
        target: `config:${v.version}`,
        detail: {
          reason: (typeof b.note === 'string' ? b.note : '').slice(0, 300),
          published: b.publish === true,
        },
      });
      return { version: v.version };
    },
    'POST /v1/config/publish': async (b, c) => {
      if (!c.admin)
        throw new HttpError(
          403,
          'admin',
          'Only the owner can change the settings.',
        );
      const live = await cfg.publish(n(b.version, 0, 1_000_000));
      await o.store.appendAudit({
        at: new Date(now()).toISOString(),
        actor: c.userId,
        action: 'config.publish',
        target: `config:${live.version}`,
        detail: {},
      });
      return { version: live.version };
    },
  };

  // P3-WIRING:begin
  Object.assign(routes, p3KeyRoutes(p3.vault, HttpError));
  // P3-WIRING:end

  function request(v: unknown): GatewayRequest {
    if (!v || typeof v !== 'object') throw bad('The model request is missing.');
    const r = v as Record<string, unknown>;
    const messages = Array.isArray(r.messages) ? r.messages : [];
    if (messages.length > 50) throw bad('Too many messages.');
    return {
      ...(typeof r.system === 'string'
        ? { system: r.system.slice(0, 60_000) }
        : {}),
      messages: messages.map((m) => {
        const x = m as { role?: unknown; content?: unknown };
        return {
          role: x.role === 'assistant' ? 'assistant' : 'user',
          content: str(x.content, 120_000),
        };
      }),
      ...(r.json === true ? { json: true } : {}),
      ...(r.maxOutputTokens !== undefined
        ? { maxOutputTokens: n(r.maxOutputTokens, 1, 64_000) }
        : {}),
      ...(r.units !== undefined ? { units: n(r.units, 0, 10_000, false) } : {}),
      ...(typeof r.prompt === 'string'
        ? { prompt: r.prompt.slice(0, 20_000) }
        : {}),
      // P3-INTEGRATION:begin
      ...p3Extras(r),
      // P3-INTEGRATION:end
    };
  }
  // P3-INTEGRATION:begin
  /** Pictures (vision) and a Studio form's provider parameters (Part 2). */
  function p3Extras(r: Record<string, unknown>) {
    let out: Record<string, unknown> = {};
    if (r.images !== undefined) {
      if (!Array.isArray(r.images) || r.images.length > 8)
        throw bad('At most 8 pictures can be sent.');
      const images = r.images.map((i) => {
        const x = (i ?? {}) as { mime?: unknown; base64?: unknown };
        if (
          typeof x.mime !== 'string' ||
          !/^image\/(png|jpeg|webp|gif)$/.test(x.mime) ||
          typeof x.base64 !== 'string' ||
          x.base64.length > 7 * 1024 * 1024 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(x.base64)
        )
          throw bad('A picture is not valid (PNG, JPEG, WebP or GIF).');
        return { mime: x.mime, base64: x.base64 };
      });
      if (images.length) out = { ...out, images };
    }
    if (r.params !== undefined) {
      const ps = r.params as Record<string, unknown>;
      const keys = Object.keys(ps ?? {});
      if (
        !ps ||
        typeof ps !== 'object' ||
        Array.isArray(ps) ||
        keys.length > 40
      )
        throw bad('The settings are not valid.');
      const params: Record<string, string | number | boolean> = {};
      for (const k of keys) {
        const v = ps[k];
        if (
          !/^[A-Za-z][A-Za-z0-9_.-]{0,59}$/.test(k) ||
          !(
            typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v)) ||
            (typeof v === 'string' && v.length <= 2000)
          )
        )
          throw bad('The settings are not valid.');
        params[k] = v;
      }
      if (keys.length) out = { ...out, params };
    }
    return out;
  }
  // P3-INTEGRATION:end

  const headers = (res: ServerResponse, origin: string | undefined) => {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader(
      'content-security-policy',
      "default-src 'none'; frame-ancestors 'none'",
    );
    res.setHeader('cross-origin-resource-policy', 'same-site');
    if (o.env.SERVER_HTTPS === '1')
      res.setHeader('strict-transport-security', 'max-age=31536000');
    if (origin && origins.has(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader(
        'access-control-allow-headers',
        'authorization, content-type',
      );
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      // P3-WIRING:begin
      res.setHeader(
        'access-control-allow-methods',
        'GET, POST, PUT, DELETE, OPTIONS',
      );
      // P3-WIRING:end
      res.setHeader('access-control-max-age', '600');
    }
  };
  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };

  async function handler(req: IncomingMessage, res: ServerResponse) {
    const started = now();
    const origin = req.headers.origin;
    headers(res, origin);
    const path = (req.url ?? '/').split('?')[0]!;
    let status = 200;
    let who = '-';
    try {
      if (req.method === 'OPTIONS') {
        status = origin && origins.has(origin) ? 204 : 403;
        res.statusCode = status;
        return void res.end();
      }
      // ROUND-C2: the export card's files are read from a sandboxed frame
      // (origin "null" or the host's sandbox origin) with a signed ticket and
      // no cookies; they are open to any origin (server/mcp/card.ts).
      if (origin && !origins.has(origin) && !path.startsWith('/mcp/card/'))
        throw new HttpError(403, 'origin', 'This site may not use the server.');
      const ip = clientIp(req);
      if (hitWindow(ipHits, ip, ipPerMinute))
        throw new HttpError(
          429,
          'rate-limit',
          'Too many requests. Wait a moment and try again.',
        );
      if (
        (badAuth.get(ip)?.n ?? 0) > badAuthPerMinute &&
        now() - badAuth.get(ip)!.at <= 60_000
      )
        throw new HttpError(
          429,
          'rate-limit',
          'Too many failed sign-ins. Wait a minute and try again.',
        );
      // P3-ENGINE:begin
      if (req.method === 'POST' && path.startsWith('/v1/payments/webhook/')) {
        if (!p3Payments)
          return send(res, 503, {
            error: {
              code: 'not-connected',
              message: 'Payments are not configured.',
            },
          });
        const headers = Object.fromEntries(
          Object.entries(req.headers).filter(
            (e): e is [string, string] => typeof e[1] === 'string',
          ),
        );
        const result = await p3Payments.webhook(
          path.slice('/v1/payments/webhook/'.length),
          await rawBody(req),
          headers,
        );
        return writeReply(res, result);
      }
      // P3-ENGINE:end
      // ROUND-C2: the connector reads its own body (larger, JSON-RPC).
      if (mcp.owns(path)) {
        await mcp.handle(req, res, path);
        return;
      }
      // P3-INTEGRATION:begin
      if (req.method === 'POST' && path === '/v1/run')
        await o.authenticate(req.headers.authorization);
      // P3-INTEGRATION:end
      const body = await readBody(
        req,
        req.method === 'POST' && path === '/v1/run' ? MAX_RUN_BODY : MAX_BODY,
      );
      if (req.method === 'GET' && path === '/v1/health')
        return send(res, 200, { ok: true, api: API_VERSION });
      // ROUND-C5 (1.6): the editor asks this before a cloud save (public).
      if (req.method === 'GET' && path === '/v1/maintenance') {
        const m = maintenanceFor((await cfg.get()).config.site, 'editor');
        return send(res, 200, {
          on: !!m,
          message: m ? c5('maintenance-refused') : '',
          messageHi: m ? c5('maintenance-refused', 'hi') : '',
        });
      }
      if (req.method === 'GET' && path === '/v1/config') {
        const live = await cfg.get();
        // P4 security: everyone may read the live settings, but a provider's
        // address and key name are for the owner only.
        let owner = false;
        if (req.headers.authorization)
          owner = await o
            .authenticate(req.headers.authorization)
            .then((c) => c.admin === true)
            .catch(() => false);
        return send(res, 200, {
          version: live.version,
          config: owner ? live.config : publicConfig(live.config),
        });
      }
      if (req.method === 'POST' && path === '/v1/local/token') {
        if (
          // main.ts treats anything but 'supabase' as local; so does this.
          o.env.AUTH_MODE === 'supabase' ||
          o.env.LOCAL_TOKENS !== '1' ||
          !o.env.LOCAL_AUTH_SECRET
        )
          throw new HttpError(404, 'not-found', 'Not found.');
        const email = str(body.email, 200).toLowerCase();
        const sub = createHash('sha256')
          .update(email)
          .digest('hex')
          .slice(0, 32);
        const id = `${sub.slice(0, 8)}-${sub.slice(8, 12)}-${sub.slice(12, 16)}-${sub.slice(16, 20)}-${sub.slice(20, 32)}`;
        return send(res, 200, {
          token: signLocalToken(
            o.env.LOCAL_AUTH_SECRET,
            { sub: id, email },
            Math.floor(now() / 1000),
          ),
        });
      }
      // P3-ENGINE:begin
      if (
        p3Payments &&
        req.method === 'POST' &&
        (path === '/v1/topup' || path === '/v1/plan')
      )
        return send(res, 403, {
          error: {
            code: 'hosted-checkout',
            message:
              'Use hosted checkout to change a paid plan or buy credits.',
          },
        });
      // ROUND-C2 (5.2): the owner's connector routes (admin surface).
      if (path.startsWith('/v1/admin/mcp/')) {
        const caller = await o.authenticate(req.headers.authorization);
        return await mcp.admin(req, res, path, caller, body);
      }
      if (ownsAdminPath(path)) {
        const caller = await o.authenticate(req.headers.authorization);
        if (!p3Admin)
          return send(res, 503, {
            error: {
              code: 'not-connected',
              message: 'Admin services are not configured.',
            },
          });
        const result = await p3Admin(
          path,
          req.method ?? '',
          body,
          caller,
          new URL(req.url ?? '/', 'http://server.local').searchParams,
        );
        if (result) return writeReply(res, result);
      }
      if (path === '/v1/payments/checkout' || path === '/v1/payments/me') {
        const caller = await o.authenticate(req.headers.authorization);
        if (!p3Payments)
          return send(res, 503, {
            error: {
              code: 'not-connected',
              message: 'Payments are not configured.',
            },
          });
        const result = await p3Payments.authenticated(
          path,
          req.method ?? '',
          body,
          caller,
        );
        if (result) return writeReply(res, result);
      }
      if (req.method === 'GET' && path === '/v1/entitlements') {
        const caller = await o.authenticate(req.headers.authorization);
        who = caller.userId.slice(0, 8);
        if ((!o.p3Entitlements && !o.p3Settings) || !o.env.ENTITLEMENT_SECRET)
          throw new HttpError(
            503,
            'not-connected',
            'Entitlements are not configured.',
          );
        await prepare(caller); // a new person gets a profile first
        const service = entitlementService();
        return send(res, 200, await service.resolve(caller.userId));
      }
      // P3-INTEGRATION: the browser asks the server to decide a limit (the
      // ONLY place a limit is decided, EntitlementService.check).
      if (req.method === 'POST' && path === '/v1/entitlements/check') {
        const caller = await o.authenticate(req.headers.authorization);
        who = caller.userId.slice(0, 8);
        if ((!o.p3Entitlements && !o.p3Settings) || !o.env.ENTITLEMENT_SECRET)
          throw new HttpError(
            503,
            'not-connected',
            'Entitlements are not configured.',
          );
        const b = z
          .object({
            action: z.enum([
              'export',
              'store',
              'voice-clone',
              'project',
              'ai-call',
              'chat-message',
              'attach',
              'vision',
            ]),
            amount: z.number().finite().nonnegative().optional(),
          })
          .strict()
          .safeParse(body);
        if (!b.success)
          throw new HttpError(400, 'bad-request', 'That check is not valid.');
        await prepare(caller); // a new person gets a profile first
        return send(
          res,
          200,
          await entitlementService().check(
            caller.userId,
            b.data.action,
            b.data.amount,
          ),
        );
      }
      // P3-ENGINE:end
      const route = routes[`${req.method} ${path}`];
      if (!route) throw new HttpError(404, 'not-found', 'Not found.');
      const caller = await o.authenticate(req.headers.authorization);
      who = caller.userId.slice(0, 8);
      // ROUND-C5 (1.6): under maintenance a normal person's NEW writes are
      // refused with one sentence; reads, running jobs (call, settle, an
      // export being counted) and the admin and owner accounts go through.
      if (MAINTENANCE_WRITES.has(`${req.method} ${path}`) && !caller.admin) {
        const live = (await cfg.get()).config;
        if (
          maintenanceFor(live.site, 'panel') &&
          !live.workspace.ownerEmails.includes(caller.email.toLowerCase())
        )
          throw new HttpError(503, 'maintenance', c5('maintenance-refused'));
      }
      const out = await route(body, caller);
      return send(res, 200, out);
    } catch (e) {
      // P3-ENGINE:begin
      if (p3Admin && ownsAdminPath(path)) {
        await o.store
          .appendAudit({
            actor: 'unauthenticated',
            action: 'admin.refused',
            target: '',
            at: new Date(now()).toISOString(),
            detail: { code: e instanceof AuthError ? 'auth' : 'request' },
          })
          .catch(() => undefined);
      }
      // P3-ENGINE:end
      if (e instanceof AuthError)
        hitWindow(badAuth, clientIp(req), badAuthPerMinute);
      if (e instanceof McpHttpError) {
        status = e.status;
        // ROUND-C2 (2.2): a refused connector call names where to sign in.
        if (status === 401 && !res.headersSent)
          res.setHeader(
            'www-authenticate',
            `Bearer resource_metadata="${mcp.resourceMetadataUrl(req)}"`,
          );
      } else if (e instanceof HttpError) status = e.status;
      else if (e instanceof AuthError) status = 401;
      else if (e instanceof GatewayError) status = statusOf(e.code);
      else status = 500;
      const code =
        e instanceof HttpError || e instanceof McpHttpError
          ? e.code
          : e instanceof GatewayError
            ? e.code
            : e instanceof AuthError
              ? 'auth'
              : 'server';
      const message =
        status === 500
          ? 'The server had a problem. Try again.'
          : (e as Error).message;
      const detail = e instanceof GatewayError ? e.detail : {};
      if (status === 500)
        log(
          `error ${randomUUID().slice(0, 8)} ${(e as Error)?.name ?? 'Error'}`,
        );
      return send(res, status, { error: { code, message, detail } });
    } finally {
      log(
        `${req.method} ${path} ${res.statusCode || status} ${who} ${Math.round(now() - started)}ms`,
      );
    }
  }

  return { handler, config: cfg, defaultModelFor };
}

/** Starts the HTTP server on a port (0 picks a free one). */
export function listen(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  port: number,
  host = '127.0.0.1',
): Promise<Server> {
  const server = createServer((req, res) => void handler(req, res));
  // P4 security: a slow or stalled client cannot hold a connection open.
  server.headersTimeout = 15_000;
  server.requestTimeout = 60_000;
  server.keepAliveTimeout = 10_000;
  return new Promise((resolve) =>
    server.listen(port, host, () => resolve(server)),
  );
}
