import { takeHandoffFiles } from './handoff-store';
import { firstContentTime } from './render/first-content';
import { setHostApi } from './host-api';
import { standaloneWrapperHost } from './wiring/host-install';
import { readExpected, showMissingAssets } from './ui/missing-assets';
import {
  LIMITS_KEY,
  gatewayBase,
  gatewayToken,
  usageReporter,
} from './usage-report';
import { makeCloudBackend } from './cloud/factory';
import { Workspace } from './project/workspace';
import { readUserAssets } from './project/user-assets';
import { observeDiagnostics, installDebugReport } from './dev/debug-report';
import {
  EditorEngine,
  adoptFreeLayers,
  deserializeProject,
  serializeProject,
} from './core';
import { Autosave, LocalProjectStore } from './persistence/local';
import {
  canvasThumb,
  IdbBackend,
  ProjectLibrary,
} from './persistence/projects';
import { VersionHistory } from './persistence/version-history';
import { TabGuard } from './persistence/tab-guard';
import { createExampleProject } from './ui/example';
import { mountEditorShell } from './ui/shell';
import { confirmDialog } from './ui/components/modal';
import { t } from './i18n';
import {
  ASPECT_SIZES,
  HANDOFF_KEY,
  autosaveKey,
  claimLocalData,
  readHandoff,
  signedInUserId,
} from './auth-gate';
import { createProjectFromSettings } from './project/new-project';
import { initTheme } from './ui/theme';
import { getStudioSession, studioUserKey } from './studio-mode/session';
import { core, createCoreCloud } from './studio-mode/core-cloud';
import { mountTemplatesSync } from './studio-mode/templates-sync';
import { studioHostApi } from './studio-mode/host';
import { StudioSaver } from './studio-mode/saver';
import { writeLink } from './sync/cloud-links';
import { mountBuildLock } from './studio-mode/lock';
import { mountAgentBuild } from './studio-mode/agent-build';
import { mountStudioRoom, studioRoom } from './studio-mode/room';
import {
  coreAsk,
  mountChatBridge,
  STUDIO_EDIT_PROMPT,
} from './studio-mode/chat-bridge';
import { createEditorChatEngine } from './editor-chat';
import { locateLayer } from './render/adapter';
import { mountStudioChrome } from './studio-mode/chrome';
import { showToast } from './ui/components/toast';
import { mountUserLibrary } from './studio-mode/user-library';
import { pushMedia } from './studio-mode/media-sync';
import { initAccent } from './ui/accent';
import { mountTooltips } from './ui/components/tooltip';
import './style.css';

// Standalone build: the signed catalog + baseline pack are the library door.
// Studio installs its own host before the editor mounts.
setHostApi(standaloneWrapperHost());
// Studio M3: opened by the Studio shell, the video's document comes from the Core (see src/studio-mode).
const studio = getStudioSession();
if (studio) setHostApi(studioHostApi(standaloneWrapperHost(), studio.meta));
initTheme();
initAccent();
mountTooltips();
// H2: the canvas shows its focus ring only after keyboard navigation (a click
// focuses it for shortcuts, which should not frame the whole stage).
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Tab')
      document.documentElement.classList.add('keyboard-nav');
  },
  true,
);
document.addEventListener(
  'pointerdown',
  () => document.documentElement.classList.remove('keyboard-nav'),
  true,
);

let store: LocalProjectStore | undefined;
// P2-R2 (P2B-13): each signed-in person has their own autosave slot and
// Projects; the data made before accounts goes to the first person.
const me = studio
  ? studioUserKey(studio.email)
  : (signedInUserId(window.localStorage) ?? 'local');
const legacy = studio ? false : claimLocalData(window.localStorage, me);
// TL-001: documents open with every top-level layer as a clip on a track.
const openable = (project: unknown) => {
  const { project: adopted, adopted: count } = adoptFreeLayers(
    project as object,
  );
  return {
    project: adopted,
    note: count ? ` ${t('project.adopted', { count })}` : '',
  };
};
let initialProject = openable(createExampleProject()).project;
let initialMessage =
  'Example project · All artwork is part of the canonical scene.';
// PRJ-017: a backup that replaced an unreadable save is offered, not forced.
let recoveredProject: ReturnType<typeof openable> | undefined;
try {
  store = new LocalProjectStore(
    window.localStorage,
    // Studio: this browser's own safety copy is kept per video; the Core's copy is what opens.
    autosaveKey(
      'ai-native-editor:project',
      studio
        ? `${me}#${studio.params.preview ? 'preview-' : ''}${studio.params.videoId}`
        : me,
      legacy,
    ),
  );
  const loaded = studio
    ? { project: null, recovered: false, warning: null }
    : store.load();
  if (loaded.project) {
    const opened = openable(loaded.project);
    if (loaded.recovered) {
      recoveredProject = opened;
      initialMessage = `Recovered the last good backup. ${loaded.warning ?? ''}`;
    } else {
      initialProject = opened.project;
      initialMessage = 'Project loaded from this browser.' + opened.note;
    }
  }
} catch (error) {
  store = undefined;
  initialMessage = `Local persistence paused to protect existing data. JSON export remains available. ${String(error)}`;
}

// Studio: the saved document of this video (a video never opened starts blank, below).
let studioNote = '';
if (studio?.doc) {
  try {
    const opened = openable(deserializeProject(studio.doc));
    initialProject = opened.project;
    initialMessage =
      t('studio.opened', { name: opened.project.metadata.name }) + opened.note;
  } catch (error) {
    studioNote = String(error);
  }
}
const engine = new EditorEngine(initialProject, {
  onListenerError: (error) => console.error('Editor observer failed', error),
});
const diagnostics = observeDiagnostics(engine);
// PRJ-015/016: every saved project also lives in the Projects library.
const library = new ProjectLibrary(
  new IdbBackend(),
  undefined,
  undefined,
  () => ({ id: me, legacy }),
);
const thumbNow = () => {
  // ROUND-C1: a real frame of the Video (its first scene at the first moment
  // with content), never a black frame of a fade-in from 0:00.
  const cover = shell.coverThumb?.();
  if (cover) return cover;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '#composition-canvas',
  );
  return canvas ? canvasThumb(canvas) : '';
};
// M14: Version history lives in its own small database.
const versions = new VersionHistory(new IdbBackend('aive-versions'));
let mirrorTimer: ReturnType<typeof setTimeout> | undefined;
const mirrorNow = async () => {
  clearTimeout(mirrorTimer);
  try {
    await library.save(engine.state, thumbNow());
    void versions.auto(engine.state).catch(() => false);
  } catch {
    /* The library is a convenience copy; the main save already happened. */
  }
  // P4 Part 2: the panel's Asset Library lists what this project holds.
  try {
    const key = `aive.ws.editor.${me}`;
    const all = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<
      string,
      unknown
    >;
    all[engine.state.id] = {
      ...shell.libraryIndex(),
      at: new Date().toISOString(),
    };
    localStorage.setItem(key, JSON.stringify(all));
  } catch {
    /* A full or blocked storage only leaves the panel's list shorter. */
  }
};
// FX10: ask the browser to keep this site's data (projects and media) when
// the disk runs low; a refusal changes nothing.
void navigator.storage?.persist?.().catch(() => false);
const mirrorSoon = () => {
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => void mirrorNow(), 800);
};
// Studio: the Core backs the cloud (one object, so it remembers the saved version of this video).
const coreCloud = studio ? createCoreCloud(studio.email) : undefined;
let studioSaver: StudioSaver | undefined;
let chatSettingsNow = (): { enabled: boolean; maxMessagesPerDay: number } => ({
  enabled: true,
  maxMessagesPerDay: 50,
});
const shell = mountEditorShell(
  document.querySelector<HTMLDivElement>('#app')!,
  engine,
  {
    ...(store
      ? {
          save: () => {
            store!.save(engine.state);
            shell.message(t('status.saved'));
            shell.setSaveStatus('saved');
            // Studio: Ctrl+S also sends it to the Core now.
            void studioSaver?.flush();
          },
        }
      : {}),
    // P4 Part 2: the Cloud switch and the leave dialog use the person's real
    // cloud (Supabase, or the local account the panel signs in to) and the
    // plan's space; the import dialogs list what it holds.
    beforeLeave: async () => {
      autosave?.flush();
      await mirrorNow();
      // Studio: the Core's copy is up to date before the tab goes back to the shell.
      await studioSaver?.flush();
    },
    ...(studio
      ? {
          leaveTo: () =>
            location.assign(`/#/project/${studio.meta.project_id}`),
        }
      : {}),
    cloud: (() => {
      let backend: ReturnType<typeof makeCloudBackend> | undefined;
      return {
        backend: () =>
          (backend ??= studio
            ? Promise.resolve(coreCloud!)
            : makeCloudBackend(localStorage)),
        signedIn: () => (studio ? true : signedInUserId(localStorage) !== null),
        limitBytes: () => {
          if (studio) return studio.quotaBytes;
          try {
            const mb = (
              JSON.parse(localStorage.getItem(LIMITS_KEY(me)) ?? 'null') as {
                storageMb?: number | null;
              } | null
            )?.storageMb;
            return typeof mb === 'number' ? mb * 1_048_576 : null;
          } catch {
            return null;
          }
        },
        label: (projectId: string) => {
          // ROUND-A: "Project › Video" (the editor file is the Video).
          const ws = new Workspace(localStorage, me);
          const v = ws.video(projectId);
          if (!v) return undefined;
          const p = ws.project(v.projectId);
          return p ? `${p.name} › ${v.name}` : v.name;
        },
        where: (projectId: string) => {
          const ws = new Workspace(localStorage, me);
          const v = ws.video(projectId);
          const p = v && ws.project(v.projectId);
          if (!v || !p || v.trashedAt || p.trashedAt) return undefined;
          return { projectId: p.id, project: p.name, video: v.name };
        },
        // ROUND-A A3: the Asset Library's media rows (Import from your Library).
        userAssets: () => readUserAssets(localStorage, me),
      };
    })(),
    userId: me,
    // P2-R2: the plan's export limit; each finished export is reported.
    usage: usageReporter(
      me,
      localStorage,
      gatewayBase(),
      () => engine.state.id,
    ),
    // P3U: with a gateway server the chat dock runs on the real engine
    // (the server decides the limits and charges every call); otherwise on
    // dev and e2e pages it runs on the in-memory mock.
    ...(gatewayBase()
      ? {
          chat: (sceneId: () => string) =>
            import('./editor-chat/real').then(async (m) => {
              const base = gatewayBase()!;
              const real = await m.createRealEditorChat({
                base,
                token: gatewayToken(me, localStorage, base),
                engine,
                sceneId,
              });
              chatSettingsNow = real?.settings ?? chatSettingsNow;
              return real?.engine ?? null;
            }),
          chatSettings: () => chatSettingsNow(),
        }
      : import.meta.env.DEV
        ? {
            chat: import('./contracts/p3-mocks').then((m) =>
              m.createMockEditorChat({
                tokenDelay: Number(
                  new URLSearchParams(location.search).get('chatDelay') ?? 24,
                ),
              }),
            ),
            chatSettings: () => {
              const o = (window as unknown as Record<string, unknown>)
                .__AIVE_CHAT_SETTINGS__ as
                { enabled: boolean; maxMessagesPerDay: number } | undefined;
              return o ?? { enabled: true, maxMessagesPerDay: 50 };
            },
          }
        : {}),
    exportProject: () => {
      const url = URL.createObjectURL(
        new Blob([serializeProject(engine.state)], {
          type: 'application/json',
        }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'project.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      shell.message(t('status.exported'));
    },
    importProject: async (file) => {
      if (file.size > 20_000_000) throw new Error(t('status.sizeLimit'));
      const opened = openable(deserializeProject(await file.text()));
      if (
        await confirmDialog(t('project.openConfirm'), {
          titleText: t('project.openTitle'),
          confirmLabel: t('project.openTitle'),
        })
      ) {
        engine.load(opened.project);
        shell.message(t('project.opened') + opened.note);
      }
    },
    versions: {
      list: () => versions.list(engine.state.id),
      save: async (label) => {
        await versions.snapshot(engine.state, label, 'manual', thumbNow());
      },
      restore: async (id) => {
        const project = await versions.restore(id, engine.state);
        if (!project) throw new Error('Version not found');
        const opened = openable(project);
        engine.load(opened.project);
        shell.message(t('versions.restored') + opened.note);
      },
      rename: (id, name) => versions.rename(id, name),
      remove: (id) => versions.remove(id),
    },
    projects: {
      // FX10: the open project is always in the list, even before its
      // first background copy was written.
      list: async () => {
        await mirrorNow();
        return library.list();
      },
      currentId: () => engine.state.id,
      open: async (id) => {
        autosave?.flush();
        await mirrorNow();
        const project = await library.open(id);
        if (!project) throw new Error('Project not found');
        const opened = openable(project);
        engine.load(opened.project);
        tabGuard?.announce();
        shell.message(
          t('projects.opened', { name: opened.project.metadata.name }) +
            opened.note,
        );
      },
      rename: async (id, name) => {
        if (id === engine.state.id) {
          engine.library('Rename project', [
            { type: 'SET_PROJECT_NAME', name },
          ]);
          await mirrorNow();
          return true;
        }
        return library.rename(id, name);
      },
      duplicate: async (id) => {
        if (id === engine.state.id) await mirrorNow();
        const copyId = await library.duplicate(id, t('projects.copy'));
        // FX10: its My Templates, AI compositions and themes come along.
        if (copyId) await shell.copyProjectLibraries(id, copyId);
      },
      remove: (id) => library.remove(id),
    },
    openExample: async () => {
      if (
        await confirmDialog(t('project.exampleConfirm'), {
          titleText: t('project.exampleTitle'),
          confirmLabel: t('project.exampleTitle'),
        })
      ) {
        engine.load(openable(createExampleProject()).project);
        shell.message(t('project.exampleOpened'));
      }
    },
  },
);
shell.message(initialMessage);
// The panel's Asset Library follows My Templates and AI items.
shell.onLibraryChange(mirrorSoon);
shell.setSaveStatus(
  store ? 'saved' : 'error',
  store ? undefined : t('status.localUnavailable'),
);
const removeDebugReport = installDebugReport(
  engine,
  shell.session,
  diagnostics,
  // H2: the Help group of the main menu.
  document.querySelector('#app-menu .app-menu-group:last-child')!,
  shell.message,
);
let removeTestHook: (() => void) | undefined;
let disposed = false;
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  void import('./dev/test-hook').then(({ installTestHook }) => {
    if (!disposed)
      removeTestHook = installTestHook(
        engine,
        shell.session,
        diagnostics.getErrors,
        shell.mediaDebug,
        shell.canvasDebug,
      );
  });
}
const autosave = store
  ? new Autosave(engine, store, {
      onDirty: () => shell.setSaveStatus('unsaved'),
      // H2: the top bar shows the save state; a background save does not
      // replace the last message (a refusal must stay readable).
      onSaved: () => {
        // Studio: "saved" means saved in the Core (the studio saver says so).
        if (!studio) shell.setSaveStatus('saved');
        mirrorSoon();
        tabGuard?.saved();
      },
      onError: (error) => {
        shell.message(t('status.saveFailed', { error: String(error) }));
        shell.setSaveStatus('error', t('status.saveError'));
      },
    })
  : undefined;
const flush = () => {
  autosave?.flush();
};
window.addEventListener('pagehide', flush);
// APP-018: closing while a save is still pending (it could not be written)
// asks the browser to warn first.
const beforeUnload = (event: BeforeUnloadEvent) => {
  if (!autosave?.pending && !studioSaver?.pending) return;
  autosave?.flush();
  void studioSaver?.flush();
  if (autosave?.pending || studioSaver?.pending) {
    event.preventDefault();
    event.returnValue = '';
  }
};
window.addEventListener('beforeunload', beforeUnload);
// APP-019: the same project in two tabs never overwrites silently.
let tabGuard: TabGuard | undefined;
let conflictOpen = false;
if (typeof BroadcastChannel !== 'undefined' && !studio?.params.preview) {
  tabGuard = new TabGuard(
    new BroadcastChannel('aive-project-tabs'),
    () => engine.state.id,
    (kind) => {
      if (conflictOpen || !autosave) return;
      conflictOpen = true;
      autosave.pause();
      void confirmDialog(
        t(
          kind === 'open-elsewhere'
            ? 'tabs.openElsewhere'
            : 'tabs.savedElsewhere',
        ),
        {
          titleText: t('tabs.title'),
          confirmLabel: t('tabs.keep'),
          cancelLabel: t('tabs.reload'),
        },
      ).then((keep) => {
        conflictOpen = false;
        if (keep) autosave.resume();
        else {
          // Leave without saving this tab's copy; the other tab's save wins.
          window.removeEventListener('pagehide', flush);
          window.removeEventListener('beforeunload', beforeUnload);
          location.reload();
        }
      });
    },
  );
  tabGuard.announce();
}
// PRJ-017: offer the backup that replaced an unreadable save.
if (recoveredProject) {
  const backup = recoveredProject;
  const time = new Date(backup.project.metadata.updatedAt).toLocaleString();
  void confirmDialog(t('recovery.body', { time }), {
    titleText: t('recovery.title'),
    confirmLabel: t('recovery.restore'),
    cancelLabel: t('recovery.skip'),
  }).then(async (restore) => {
    if (restore) {
      engine.load(backup.project);
      shell.message(t('recovery.restored', { time }) + backup.note);
    } else {
      // Keep the backup reachable from the Projects list.
      try {
        await library.save(backup.project);
      } catch {
        /* best effort */
      }
    }
  });
}
// Studio M3: a new video starts blank in the size Admin's type gave it, named after the video; its first save makes the
// Core copy. Every change after that is saved to the Core (quietly, 2.5 s later).
if (studio) {
  const meta = studio.meta;
  if (!studio.doc || studioNote) {
    const [width, height] = ASPECT_SIZES[meta.aspect] ?? ASPECT_SIZES['16:9']!;
    createProjectFromSettings(
      { name: meta.title, width, height, fps: 30, background: '#ffffff' },
      engine,
      meta.id,
    );
    if (studioNote) shell.message(t('studio.docUnreadable'));
    // A video made from a template starts from it (the library must have loaded; it is waited for).
    else if (meta.template_id)
      void shell.applyLibraryTemplate(meta.template_id).then((ok) => {
        if (!ok) shell.message(t('studio.templateMissing'));
      });
  }
  if (studio.params.preview) {
    // M8-Canvas: the chat's Canvas shows the video here: the stage, play and Export. No saving, no lock, no room, no edits.
    document.documentElement.classList.add('studio-preview');
    shell.setSaveStatus('saved', t('studio.saved'));
    shell.session.setLayout('editor');
    // The stage opens on the first moment with content, not the black frame of a fade-in at 0:00.
    try {
      // A little after the picture has arrived (its fade-in is over), so the first thing seen is the picture, not a dim frame.
      const scene = shell.session.source.composition;
      shell.session.setCurrentTime(
        Math.min(
          firstContentTime(scene as never) + 0.6,
          Math.max(0, scene.duration / 2),
        ),
      );
    } catch {
      /* the stage stays at the start */
    }
  } else {
    // The editor's own cloud link: this video's cloud copy is this video (so "Save to cloud" never makes a second one).
    writeLink(window.localStorage, meta.id, {
      cloudId: meta.id,
      revision: studio.rev,
    });
    const collect = () => ({
      name: engine.state.metadata.name,
      schemaVersion: engine.state.schemaVersion,
      document: serializeProject(engine.state),
    });
    studioSaver = new StudioSaver({
      cloud: coreCloud!,
      videoId: meta.id,
      revision: studio.rev,
      collect,
      afterSave: async () => {
        await pushMedia(engine.state, coreCloud!);
      },
      status: (state, text) =>
        shell.setSaveStatus(
          state,
          state === 'saved' ? t('studio.saved') : text,
        ),
      message: (text) => shell.message(text),
      onConflict: () =>
        confirmDialog(t('studio.conflictBody'), {
          titleText: t('studio.conflictTitle'),
          confirmLabel: t('studio.keepMine'),
          cancelLabel: t('studio.useTheirs'),
        }).then((keep) => {
          if (keep) return 'mine' as const;
          // Leave without saving this tab's copy; the newer version loads fresh.
          window.removeEventListener('pagehide', flush);
          window.removeEventListener('beforeunload', beforeUnload);
          location.reload();
          return 'theirs' as const;
        }),
    });
    // What the Core already holds is not sent again.
    if (studio.doc && !studioNote) {
      studioSaver.markSaved(studio.doc, studio.rev);
      shell.setSaveStatus('saved', t('studio.saved'));
    }
    engine.on('state:changed', () => studioSaver?.schedule());
    // A video that was never saved gets its first Core copy now.
    if (!studio.doc || studioNote) studioSaver.schedule();
    // 1 chat = 1 video = 1 editor project: the videos the chat made go onto the timeline (on the first open, and when the chat's
    // "Open in editor" is pressed while the editor is open). A file already in the project is not placed again.
    const placeChatMedia = async (): Promise<number> => {
      try {
        const id = encodeURIComponent(meta.id);
        const list = (await (
          await core('GET', `/v1/studio/videos/${id}/chat-media`)
        ).json()) as { items: { name: string }[] };
        const have = new Set(
          (
            engine.state.assets as unknown as {
              metadata?: { fileName?: unknown };
            }[]
          ).map((a) => String(a.metadata?.fileName ?? '')),
        );
        const clips: { blob: Blob; name: string }[] = [];
        for (const item of list.items.slice(0, 6)) {
          if (have.has(item.name)) continue;
          const r = await core(
            'GET',
            `/v1/studio/videos/${id}/chat-media/file?name=${encodeURIComponent(item.name)}`,
          );
          clips.push({ blob: await r.blob(), name: item.name });
        }
        if (clips.length && (await shell.placeChatClips(clips)))
          studioSaver?.schedule();
        return clips.length;
      } catch {
        // The video simply stays as it is; the clips are still in the chat and the Library.
        return 0;
      }
    };
    if (!studio.doc && !studio.params.preview) void placeChatMedia();
    window.addEventListener('message', (event) => {
      if (event.origin !== location.origin) return;
      const m = event.data as { sf?: string } | null;
      if (m?.sf !== 'open-editor') return;
      void placeChatMedia().then(() => shell.session.setLayout('editor'));
    });
    // My Templates live in the person's cloud too (on by default in Studio), so another editor can import them.
    mountTemplatesSync({ cloud: coreCloud!, videoId: meta.id });
    // "Your library" (the person's One Library) in the Media panel.
    const libHost = document.querySelector<HTMLElement>('#studio-user-lib');
    if (libHost)
      mountUserLibrary({
        host: libHost,
        videoId: meta.id,
        importFile: shell.importLibraryFile,
        toast: (text, kind) => showToast(text, kind),
      });
    mountStudioRoom({
      app: document.querySelector<HTMLElement>('#app')!,
      shell: document.querySelector<HTMLElement>('.editor-shell')!,
      videoId: meta.id,
      onClose: () => shell.session.setLayout('editor'),
    });
    // A reload in the Agent room restored the layout before the panel existed: open it now.
    if (shell.session.layout === 'ai') studioRoom()?.open();
    // Chat editing: what is selected goes to the chat panel, and a request from it becomes a proposal the person applies (one undo step).
    const studioChat = createEditorChatEngine({
      engine,
      sceneId: () => shell.session.source.composition.id,
      prompt: () => STUDIO_EDIT_PROMPT,
      ask: coreAsk,
    });
    mountChatBridge({
      chat: () => Promise.resolve(studioChat),
      sceneId: () => shell.session.source.composition.id,
      scene: () => ({
        id: shell.session.source.composition.id,
        name: shell.session.source.composition.name,
      }),
      selection: () =>
        shell.session.selectedIds.map((id) => ({
          id,
          name:
            locateLayer(shell.session.source.composition.layers, id)?.layer
              .name ?? id,
        })),
      range: () => {
        const c = shell.session.source.composition;
        const r = c.playRange;
        if (!r) return null;
        const to = r.end ?? c.duration;
        return to > r.start ? { from: r.start, to } : null;
      },
      onSelection: (f) => shell.session.onChange(f),
      room: () => studioRoom(),
      words: {
        noChat: t('studio.chatEditNoChat'),
        noSelection: t('studio.chatEditNoSelection'),
        failed: t('studio.chatEditFailed'),
      },
    });
    const agentBuild = mountAgentBuild({
      host: document.querySelector<HTMLElement>('#app')!,
      hooks: shell.agentBuild,
      words: {
        importing: t('studio.agent.importing'),
        media: t('studio.agent.media'),
        done: t('studio.agent.done'),
        looking: t('studio.agent.looking'),
      },
    });
    mountBuildLock({
      onAsk: (ask) => agentBuild.handle(ask),
      app: document.querySelector<HTMLElement>('#app')!,
      shell: document.querySelector<HTMLElement>('.editor-shell')!,
      videoId: meta.id,
      openRoom: () => shell.session.setLayout('ai'),
      roomOpen: () => shell.session.layout === 'ai',
    });
    mountStudioChrome({
      root: document.querySelector<HTMLElement>('#app')!,
      meta,
      view: studio.params.view,
      openAgent: () => shell.session.setLayout('ai'),
      message: (text) => shell.message(text),
      addToChat: async () => {
        try {
          await studioSaver?.flush();
          const r = await core(
            'POST',
            `/v1/studio/videos/${encodeURIComponent(meta.id)}/snapshots`,
            {
              body: JSON.stringify({
                label: engine.state.metadata.name,
                source: 'manual',
                thumb: shell.coverThumb(360),
              }),
              headers: { 'Content-Type': 'application/json' },
            },
          );
          return r.ok;
        } catch {
          return false;
        }
      },
    });
  }
}
// P2-R1: the user panel opens the editor on a project, a new blank project,
// or a plan Director approved (built by the AI importer's own Build video).
const handoff = readHandoff(location.search);
// ROUND-B: the panel opens a Video in AI mode with ?ai=1 (and, from the
// Home box, the first message in session storage).
const wantsAi = studio
  ? studio.params.view === 'agent'
  : new URLSearchParams(location.search).get('ai') === '1';
if (wantsAi && !handoff && !studio)
  history.replaceState(null, '', location.pathname);
const openAi = () => {
  if (wantsAi) shell.session.setLayout('ai');
};
if (!handoff) openAi();
if (handoff) {
  history.replaceState(null, '', location.pathname);
  const fresh = (name: string, aspect: string, projectId?: string) => {
    const [width, height] = ASPECT_SIZES[aspect] ?? ASPECT_SIZES['16:9']!;
    autosave?.flush();
    createProjectFromSettings(
      { name, width, height, fps: 30, background: '#ffffff' },
      engine,
      projectId,
    );
    // The panel lists it at once (Projects, Asset Library).
    void mirrorNow();
  };
  if (handoff.kind === 'open') {
    if (handoff.projectId === engine.state.id) openAi();
    else
      void library
        .open(handoff.projectId)
        .then((project) => {
          if (project) engine.load(openable(project).project);
          openAi();
        })
        .catch(() => shell.message(t('projects.openFailed')));
  } else if (handoff.kind === 'new') fresh(handoff.name, handoff.aspect);
  else {
    let text: string | null = null;
    try {
      text = localStorage.getItem(HANDOFF_KEY(handoff.id));
      localStorage.removeItem(HANDOFF_KEY(handoff.id));
    } catch {
      text = null;
    }
    if (text) {
      let title = 'Director';
      let aspect = '16:9';
      try {
        const meta = (
          JSON.parse(text) as { meta?: { title?: string; aspect?: string } }
        ).meta;
        title = meta?.title ?? title;
        aspect = meta?.aspect ?? aspect;
      } catch {
        /* the importer reports a bad plan itself */
      }
      fresh(title, aspect, handoff.projectId);
      // P2-R2: the build's AI pictures and voice, then the plan finds them.
      const plan = text;
      const id = handoff.id;
      void takeHandoffFiles(id)
        .then(async (files) => {
          if (files.length)
            await shell.importHandedFiles(
              files.map(
                (f) =>
                  new File([f.bytes as BlobPart], f.name, { type: f.type }),
              ),
            );
          // The panel moves this build's Asset Library rows to the project.
          localStorage.setItem(`${HANDOFF_KEY(id)}.project`, engine.state.id);
        })
        .catch(() => undefined)
        .finally(() => {
          shell.buildHandedPlan(plan);
          // P4: files the video still waits for are listed by exact name.
          const missing = readExpected(`${HANDOFF_KEY(id)}.slots`);
          if (missing.length)
            showMissingAssets({
              missing,
              importFiles: async (files) => {
                await shell.importHandedFiles(files);
              },
              rebuild: () => shell.buildHandedPlan(plan),
            });
        });
    }
  }
}
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true;
    removeTestHook?.();
    removeDebugReport();
    diagnostics.dispose();
    flush();
    autosave?.dispose();
    shell.dispose();
    window.removeEventListener('pagehide', flush);
  });
