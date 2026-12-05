// Studio BF-7 / BF-8: the agent builds a whole video and uses THIS open editor for two steps:
//   import  - the agent's checked Video Plan is built in the editor in front of the person (a pointer glides to the timeline,
//             the steps are listed, the scenes appear) and the Core is told how many layers were placed;
//   frames  - the editor draws pictures of the video it now holds (the same drawing code the stage and the export use) and sends
//             them to the Core, which checks them by code (blank frame, text outside the picture).
// Everything the Core sends here is DATA: the plan is validated by the editor's own checker before anything is built, names are
// plain text, nothing is used as markup, and pictures are only ever drawn, never evaluated.
import { core } from './core-cloud';
import type { EditorAsk } from './lock';

export interface AgentBuildHooks {
  /** Imports the made pictures and the voice as media, builds the plan, adds the scenes. Never throws: errors come back as text. */
  importPlan(
    plan: unknown,
    media: { query: string; blob: Blob; type: string }[],
    show: (text: string) => void,
    signal: AbortSignal,
  ): Promise<{ ok: boolean; scenes: number; layers: number; error: string }>;
  /** Draws the open project at these times (seconds); null: the start, the middle of every scene and the end. */
  frames(
    times: number[] | null,
  ): Promise<{ t: number; data: string; role?: string; boxes?: number[][] }[]>;
}

interface PlanMedia {
  query: string;
  name: string;
  type: string;
}

/** The little pointer that shows the person what the agent is doing in their editor. Text and shapes only. */
function pointer(host: HTMLElement) {
  const box = document.createElement('div');
  box.className = 'studio-agent-pointer';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  const arrow = document.createElement('span');
  arrow.className = 'studio-agent-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'studio-agent-label';
  box.append(arrow, label);
  host.append(box);
  const move = (x: number, y: number) => {
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  const toTimeline = () => {
    const target =
      host.querySelector<HTMLElement>('[data-region="timeline"]') ??
      host.querySelector<HTMLElement>('.timeline') ??
      host;
    const r = target.getBoundingClientRect();
    move(r.left + r.width * 0.35, r.top + Math.min(r.height * 0.5, 120));
  };
  move(window.innerWidth * 0.6, window.innerHeight * 0.3);
  requestAnimationFrame(toTimeline);
  return {
    say(text: string) {
      label.textContent = text;
    },
    pulse() {
      box.classList.add('click');
      setTimeout(() => box.classList.remove('click'), 400);
    },
    remove(after = 1800) {
      setTimeout(() => box.remove(), after);
    },
  };
}

export function mountAgentBuild(o: {
  host: HTMLElement;
  hooks: AgentBuildHooks;
  /** Plain words in the person's language. */
  words: {
    importing: string;
    media: string;
    done: string;
    looking: string;
  };
}) {
  let busy = '';
  const seen = new Set<string>();
  const send = (path: string, body: unknown) =>
    core('POST', path, {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });

  const doImport = async (ask: EditorAsk) => {
    const base = `/v1/studio/agent/runs/${encodeURIComponent(ask.run_id)}`;
    const mouse = pointer(o.host);
    const ctl = new AbortController();
    try {
      mouse.say(o.words.importing);
      const got = (await (await core('GET', `${base}/plan`)).json()) as {
        plan: string;
        media: PlanMedia[];
      };
      const media: { query: string; blob: Blob; type: string }[] = [];
      mouse.say(o.words.media);
      for (const m of got.media.slice(0, 40)) {
        const r = await core(
          'GET',
          `${base}/media?name=${encodeURIComponent(m.name)}`,
        );
        const blob = await r.blob();
        media.push({ query: String(m.query), blob, type: m.type });
      }
      let plan: unknown;
      try {
        plan = JSON.parse(got.plan);
      } catch {
        throw new Error('The plan is not valid JSON.');
      }
      mouse.pulse();
      const res = await o.hooks.importPlan(
        plan,
        media,
        (text) => mouse.say(text),
        ctl.signal,
      );
      mouse.say(res.ok ? o.words.done : res.error);
      await send(`${base}/imported`, {
        ok: res.ok,
        layers: res.layers,
        scenes: res.scenes,
        error: res.error.slice(0, 380),
      });
    } catch (error) {
      await send(`${base}/imported`, {
        ok: false,
        layers: 0,
        scenes: 0,
        error: (error instanceof Error ? error.message : String(error)).slice(
          0,
          380,
        ),
      }).catch(() => undefined);
    } finally {
      mouse.remove();
    }
  };

  const doFrames = async (ask: EditorAsk) => {
    const base = `/v1/studio/agent/runs/${encodeURIComponent(ask.run_id)}`;
    const mouse = pointer(o.host);
    try {
      mouse.say(o.words.looking);
      const frames = await o.hooks.frames(
        Array.isArray(ask.times)
          ? ask.times.filter((x) => Number.isFinite(x)).slice(0, 8)
          : null,
      );
      if (frames.length) await send(`${base}/frames`, { frames });
    } catch {
      // The Core stops waiting by itself; the agent says it could not look.
    } finally {
      mouse.remove(600);
    }
  };

  return {
    /** Called at every look at /build. One ask is answered once. */
    handle(ask: EditorAsk | null) {
      if (!ask || busy) return;
      const key = `${ask.run_id}:${ask.for}:${ask.plan_version ?? 0}:${(ask.times ?? []).join(',')}`;
      // The same ask can show up again before the Core has taken our answer; answer it once.
      if (seen.has(key) && ask.for === 'import') return;
      busy = key;
      seen.add(key);
      void (ask.for === 'import' ? doImport(ask) : doFrames(ask)).finally(
        () => {
          busy = '';
          // A frames ask repeats legitimately (a later round with the same times): let it through again.
          if (ask.for === 'frames') seen.delete(key);
        },
      );
    },
  };
}
