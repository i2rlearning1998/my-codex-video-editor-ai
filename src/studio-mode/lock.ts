// Studio: while an AI team is making this video (a Director or Team job of this video's chat) the editor is a read-only
// preview. The Core refuses to save the document meanwhile (423 video_building). The person sees a soft cinematic veil over
// the EDITOR ONLY (blur, shadow at the sides, thin letterbox bars, one line of text that changes with the work); the chat
// panel next to it is never covered and works as always (Stop, queue, Send now). Every line is read from the job (clip 2 of
// 4, joining, voice ...), never invented and never padded with fake progress. It lifts by itself when the job is done,
// stopped, paused or failed. Text only; nothing from the server is ever used as markup.
import { t } from '../i18n';
import { core } from './core-cloud';
import {
  directorStage,
  type DirectorStage,
  type DirectorKind,
} from './director-face';

interface Step {
  id: string;
  n?: number;
  count?: number;
  /** BF-2: the agent's own words for a build run's step. */
  text?: string;
}
interface Lane {
  id: string;
  status: string;
  done?: number;
  count?: number;
}
interface Build {
  kind: 'director' | 'team' | 'run';
  job_id: string;
  title: string;
  status: string;
  done: number;
  count: number;
  steps: Step[];
  lanes: Lane[];
  seconds_in: number;
  /** BF-2: a build run (the agent builds the whole video): the line the agent wrote itself, the Director's mood and the prop in his hand. */
  text?: string;
  mood?: string;
  prop?: string;
}
/** BF-2: what the agent waits for from THIS open editor (import the plan, send pictures of the render). */
export interface EditorAsk {
  run_id: string;
  for: 'import' | 'frames';
  times?: number[] | null;
  plan_version?: number;
}

const LANE_KEY: Record<string, string> = {
  clips: 'studio.lock.lane.clips',
  voice: 'studio.lock.lane.voice',
  music: 'studio.lock.lane.music',
  cover: 'studio.lock.lane.cover',
  edit: 'studio.lock.lane.edit',
  join: 'studio.lock.lane.join',
};

export function stepText(s: Step): string {
  switch (s.id) {
    case 'clip':
      return t('studio.lock.clip', { n: s.n ?? 1, count: s.count ?? 1 });
    case 'run':
      return s.text ?? '';
    case 'join':
      return t('studio.lock.join');
    case 'voice':
      return t('studio.lock.voice');
    case 'music':
      return t('studio.lock.music');
    case 'cover':
      return t('studio.lock.cover');
    case 'edit':
      return t('studio.lock.edit');
    default:
      return t('studio.lock.wait');
  }
}

export interface BuildLock {
  readonly locked: boolean;
  stop(): void;
}

export function mountBuildLock(o: {
  app: HTMLElement;
  shell: HTMLElement;
  videoId: string;
  openRoom: () => void;
  roomOpen: () => boolean;
  /** BF-2: the agent asks this editor to do something (import the plan, send frames). Called at every look. */
  onAsk?: (ask: EditorAsk | null) => void;
}): BuildLock {
  let box: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let current: Build | null = null;
  const parts: {
    title: HTMLElement;
    now: HTMLElement;
    bar: HTMLElement;
    barText: HTMLElement;
    lanes: HTMLElement;
    room: HTMLButtonElement;
    stop: HTMLButtonElement;
    stage: DirectorStage | null;
  } = { stage: null } as never;

  const make = (): HTMLElement => {
    const el = document.createElement('section');
    el.className = 'studio-lock';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const glow = document.createElement('div');
    glow.className = 'studio-lock-glow';
    glow.setAttribute('aria-hidden', 'true');
    const barTop = document.createElement('div');
    barTop.className = 'studio-lock-letter top';
    const barBottom = document.createElement('div');
    barBottom.className = 'studio-lock-letter bottom';
    barTop.setAttribute('aria-hidden', 'true');
    barBottom.setAttribute('aria-hidden', 'true');
    const card = document.createElement('div');
    card.className = 'studio-lock-card';
    const kicker = document.createElement('p');
    kicker.className = 'studio-lock-kicker';
    kicker.textContent = t('studio.lock.title');
    parts.title = document.createElement('h2');
    parts.now = document.createElement('p');
    parts.now.className = 'studio-lock-now';
    const barWrap = document.createElement('div');
    barWrap.className = 'studio-lock-bar';
    barWrap.setAttribute('role', 'progressbar');
    parts.bar = document.createElement('i');
    barWrap.append(parts.bar);
    parts.barText = document.createElement('p');
    parts.barText.className = 'studio-lock-small';
    parts.lanes = document.createElement('ul');
    parts.lanes.className = 'studio-lock-lanes';
    const row = document.createElement('div');
    row.className = 'studio-lock-row';
    parts.room = document.createElement('button');
    parts.room.type = 'button';
    parts.room.textContent = t('studio.lock.openRoom');
    parts.room.addEventListener('click', () => o.openRoom());
    parts.stop = document.createElement('button');
    parts.stop.type = 'button';
    parts.stop.className = 'studio-lock-stop';
    parts.stop.textContent = t('studio.lock.stop');
    parts.stop.addEventListener('click', () => lock.stop());
    row.append(parts.room, parts.stop);
    card.append(
      kicker,
      parts.title,
      parts.now,
      barWrap,
      parts.barText,
      parts.lanes,
    );
    el.append(glow, barTop, barBottom, card, row);
    return el;
  };

  const paint = (b: Build) => {
    if (!box) return;
    parts.title.textContent = b.title;
    // One line per thing that is happening right now (parallel clips each get their own line).
    // Only when the words change (not at every look at the job), so the line fades in once instead of flickering.
    // The Director runs around on the veil and acts out the step that is running (clip: clapperboard, voice: mic ...).
    const first = b.kind === 'run' ? b.prop : b.steps[0]?.id;
    parts.stage?.setKind(
      (
        [
          'clip',
          'voice',
          'music',
          'cover',
          'edit',
          'join',
          'plan',
          'look',
        ] as string[]
      ).includes(first ?? '')
        ? (first as DirectorKind)
        : 'dot',
    );
    if (b.kind === 'run' && b.mood) parts.stage?.face.set(b.mood, b.prop);
    const lines = b.steps.slice(0, 4).map(stepText);
    const key = lines.join('\n');
    if (parts.now.dataset.key !== key) {
      parts.now.dataset.key = key;
      parts.now.replaceChildren(
        ...lines.map((txt) => {
          const line = document.createElement('span');
          line.textContent = txt;
          return line;
        }),
      );
    }
    const pct = b.count ? Math.round((b.done / b.count) * 100) : 0;
    parts.bar.style.inlineSize = `${pct}%`;
    parts.bar.parentElement?.setAttribute('aria-valuenow', String(pct));
    parts.barText.textContent =
      b.count > 0
        ? t('studio.lock.progress', { done: b.done, count: b.count })
        : '';
    parts.lanes.replaceChildren(
      ...b.lanes.map((ln) => {
        const li = document.createElement('li');
        li.dataset.state = ln.status;
        const k = LANE_KEY[ln.id];
        li.textContent =
          (k ? t(k) : ln.id) +
          (ln.count && ln.id === 'clips' ? ` ${ln.done ?? 0}/${ln.count}` : '');
        return li;
      }),
    );
    parts.room.hidden = o.roomOpen();
  };

  const show = (b: Build) => {
    if (!box) {
      box = make();
      o.app.append(box);
      const glow = box.querySelector<HTMLElement>('.studio-lock-glow');
      const card = box.querySelector<HTMLElement>('.studio-lock-card');
      parts.stage = directorStage(box, {
        after: glow ?? undefined,
        avoid: () => card?.getBoundingClientRect() ?? null,
      });
      o.shell.inert = true;
      o.shell.setAttribute('aria-busy', 'true');
    }
    current = b;
    paint(b);
  };
  const hide = () => {
    if (!box) return;
    parts.stage?.stop();
    parts.stage = null;
    box.remove();
    box = null;
    current = null;
    o.shell.inert = false;
    o.shell.removeAttribute('aria-busy');
  };

  const poll = async () => {
    if (stopped) return;
    let next = 3000;
    try {
      const r = await core(
        'GET',
        `/v1/studio/videos/${encodeURIComponent(o.videoId)}/build`,
      );
      const d = (await r.json()) as {
        building: boolean;
        build?: Build;
        ask?: EditorAsk;
      };
      o.onAsk?.(d.ask ?? null);
      if (d.ask) next = 1200;
      if (d.building && d.build) {
        show(d.build);
        next = 1500;
      } else hide();
    } catch {
      /* the Core is not reachable: keep what is shown, ask again later */
      next = 6000;
    }
    if (!stopped) timer = setTimeout(() => void poll(), next);
  };
  void poll();
  // Coming back to this tab: ask at once.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !stopped) {
      clearTimeout(timer);
      void poll();
    }
  });

  const lock: BuildLock = {
    get locked() {
      return box !== null;
    },
    stop() {
      const b = current;
      if (!b) return;
      parts.stop.disabled = true;
      const path =
        b.kind === 'team' ? 'team' : b.kind === 'run' ? 'runs' : 'director';
      void core(
        'POST',
        `/v1/studio/agent/${path}/${encodeURIComponent(b.job_id)}/cancel`,
      )
        .catch(() => undefined)
        .finally(() => {
          parts.stop.disabled = false;
          clearTimeout(timer);
          void poll();
        });
    },
  };
  return lock;
}
