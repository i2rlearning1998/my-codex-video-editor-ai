import { MigrationRegistry } from './serialization';
import { applyCommand, validateCommand, type Command } from './commands';
import { CapabilityRegistry, type CapabilityInvocation } from './capabilities';
import { EventBus, type ChangeReason, type EditorEvents } from './events';
import {
  assertJson,
  freeze,
  validateProject,
  type DeepReadonly,
  type JsonValue,
  type Project,
} from './model';

export type EditorCommand = Command | CapabilityInvocation;
export interface HistoryMetadata {
  id: string;
  label: string;
  timestamp: string;
  kind: 'command' | 'transaction';
  commands: EditorCommand[];
  /** J1: the scenes (composition ids) this edit changed, added or removed. */
  compositionIds: string[];
}
interface HistoryEntry {
  metadata: DeepReadonly<HistoryMetadata>;
  before: DeepReadonly<Project>;
  after: DeepReadonly<Project>;
}
export interface EngineOptions {
  historyLimit?: number;
  now?: () => string;
  onListenerError?: (error: unknown) => void;
  /** FIX1 F6: share another engine's capabilities (a scratch engine). */
  capabilities?: CapabilityRegistry;
}

/** A rough size of a command list: its length plus the layers of any whole
 *  scenes it creates. */
function commandWeight(commands: readonly EditorCommand[]): number {
  let weight = commands.length;
  const count = (layers: unknown): number =>
    Array.isArray(layers)
      ? layers.reduce(
          (sum: number, layer: { children?: unknown }) =>
            sum + 1 + count(layer?.children),
          0,
        )
      : 0;
  for (const command of commands)
    if (command?.type === 'CREATE_COMPOSITION')
      weight += count(
        (command as { composition?: { layers?: unknown } }).composition?.layers,
      );
  return weight;
}

/** The sole owner of canonical project state. All ordinary edits enter its command bus. */
export class EditorEngine {
  #state: DeepReadonly<Project>;
  #undo: HistoryEntry[] = [];
  #redo: HistoryEntry[] = [];
  #busy = false;
  #events: EventBus;
  #limit: number;
  #now: () => string;
  readonly capabilities: CapabilityRegistry;
  readonly commands: CommandBus;

  constructor(project: unknown, options: EngineOptions = {}) {
    this.capabilities = options.capabilities ?? new CapabilityRegistry();
    this.#state = freeze(new MigrationRegistry().run(project));
    this.#limit = options.historyLimit ?? 100;
    if (!Number.isInteger(this.#limit) || this.#limit < 1)
      throw new Error('History limit must be a positive integer');
    this.#now = options.now ?? (() => new Date().toISOString());
    this.#events = new EventBus(options.onListenerError);
    this.commands = new CommandBus((commands, label, kind) =>
      this.#execute(commands, label, kind),
    );
  }

  get state(): DeepReadonly<Project> {
    return this.#state;
  }
  get canUndo(): boolean {
    return this.#undo.length > 0;
  }
  get canRedo(): boolean {
    return this.#redo.length > 0;
  }
  /** The label of the step Undo would revert. */
  get undoLabel(): string | null {
    return this.#undo.at(-1)?.metadata.label ?? null;
  }
  /** The label of the step Redo would reapply. */
  get redoLabel(): string | null {
    return this.#redo.at(-1)?.metadata.label ?? null;
  }
  get history(): DeepReadonly<{
    undo: HistoryMetadata[];
    redo: HistoryMetadata[];
  }> {
    return freeze({
      undo: this.#undo.map(
        (entry) =>
          structuredClone(entry.metadata) as unknown as HistoryMetadata,
      ),
      redo: this.#redo.map(
        (entry) =>
          structuredClone(entry.metadata) as unknown as HistoryMetadata,
      ),
    });
  }
  on<K extends keyof EditorEvents>(
    type: K,
    listener: (event: EditorEvents[K]) => void,
  ): () => void {
    return this.#events.on(type, listener);
  }

  #exclusive<T>(operation: () => T): T {
    if (this.#busy) throw new Error('Reentrant editor mutation is not allowed');
    this.#busy = true;
    try {
      return operation();
    } finally {
      this.#busy = false;
    }
  }

  #notify(reason: ChangeReason, compositionIds?: readonly string[]): void {
    this.#events.emit('state:changed', {
      state: this.#state,
      reason,
      ...(compositionIds ? { compositionIds } : {}),
    });
    this.#events.emit('history:changed', {
      canUndo: this.canUndo,
      canRedo: this.canRedo,
    });
  }

  #execute(
    inputs: readonly EditorCommand[],
    label: string,
    kind: 'command' | 'transaction',
  ): readonly JsonValue[] {
    return this.#exclusive(() => {
      if (!label.trim() || label.length > 256)
        throw new Error('History label must contain 1–256 characters');
      if (!inputs.length)
        throw new Error('Transaction must contain at least one command');
      const id = crypto.randomUUID();
      let activeType = 'INVALID';
      try {
        assertJson(inputs);
        const commands = structuredClone(inputs);
        let draft = structuredClone(this.#state) as unknown as Project;
        const results: JsonValue[] = [];
        // A small edit validates after every command; a big one (a built
        // composition: thousands of commands) only at the end, since validating the
        // whole project per command took minutes (PHASE 0 E1). The final
        // state is always validated below.
        const every =
          commandWeight(commands) > 300 ? Number.POSITIVE_INFINITY : 1;
        let index = 0;
        for (const raw of commands) {
          index++;
          activeType = typeof raw?.type === 'string' ? raw.type : 'INVALID';
          this.#events.emit('command:before', {
            type: activeType,
            transactionId: id,
          });
          if (activeType.startsWith('plugin:'))
            results.push(
              this.capabilities.execute(draft, raw as CapabilityInvocation),
            );
          else {
            applyCommand(draft, validateCommand(raw));
            results.push(null);
          }
          // Validate each semantic boundary, not just the transaction's final state.
          if (index % every === 0 || index === commands.length)
            draft = validateProject(draft);
        }
        // T3: a lane never stays empty. A lane whose last clip left in this
        // edit (moved, replaced, deleted or cut) goes in the same undo step.
        draft = removeEmptiedLanes(this.#state, draft);
        // No-op actions do not invalidate redo or create empty history entries.
        if (JSON.stringify(draft) === JSON.stringify(this.#state))
          return Object.freeze(results);
        draft.metadata.updatedAt = this.#now();
        const after = freeze(validateProject(draft));
        const metadata = freeze({
          id,
          label,
          timestamp: draft.metadata.updatedAt,
          kind,
          commands: [...commands],
          compositionIds: changedCompositions(this.#state, after),
        });
        this.#undo.push({ metadata, before: this.#state, after });
        if (this.#undo.length > this.#limit) this.#undo.shift();
        this.#redo = [];
        this.#state = after;
        // Applied events refer only to committed changes; a rollback emits none.
        commands.forEach((command) =>
          this.#events.emit('command:applied', {
            type: command.type,
            transactionId: id,
          }),
        );
        this.#events.emit('transaction:committed', {
          id,
          label,
          commandCount: commands.length,
        });
        this.#notify(kind);
        return Object.freeze(results);
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        this.#events.emit('command:failed', {
          type: activeType,
          transactionId: id,
          error,
        });
        this.#events.emit('transaction:failed', { id, error });
        throw error;
      }
    });
  }

  undo(): boolean {
    if (this.commands.access !== 'edit') return false;
    return this.#restore('undo');
  }
  redo(): boolean {
    if (this.commands.access !== 'edit') return false;
    return this.#restore('redo');
  }
  #restore(direction: 'undo' | 'redo'): boolean {
    return this.#exclusive(() => {
      const source = direction === 'undo' ? this.#undo : this.#redo;
      const destination = direction === 'undo' ? this.#redo : this.#undo;
      const entry = source.pop();
      if (!entry) return false;
      destination.push(entry);
      this.#state = direction === 'undo' ? entry.before : entry.after;
      // J1: the scenes this edit changed, so the editor can open them.
      const present = new Set(this.#state.compositions.map((item) => item.id));
      this.#notify(
        direction,
        entry.metadata.compositionIds.filter((id) => present.has(id)),
      );
      return true;
    });
  }

  /**
   * I1.6: library changes that are not project edits (a media import,
   * rename or delete, or the project's name) and so are not undoable. Only
   * ADD_ASSET, REPLACE_ASSET and SET_PROJECT_NAME are accepted. They apply to the current document and are
   * carried into every stored undo and redo snapshot, so undoing a later
   * edit never removes or restores media. History is left as it is.
   */
  library(label: string, inputs: readonly EditorCommand[]): void {
    this.#exclusive(() => {
      if (!label.trim() || label.length > 256)
        throw new Error('Library label must contain 1–256 characters');
      if (!inputs.length) throw new Error('No library change given');
      assertJson(inputs);
      const commands = structuredClone(inputs).map((raw) => {
        const command = validateCommand(raw);
        if (
          command.type !== 'ADD_ASSET' &&
          command.type !== 'REPLACE_ASSET' &&
          command.type !== 'SET_PROJECT_NAME'
        )
          throw new Error(
            `${command.type} is a project edit, not a library change`,
          );
        return command;
      });
      const apply = (
        snapshot: DeepReadonly<Project>,
        strict: boolean,
      ): DeepReadonly<Project> => {
        const draft = structuredClone(snapshot) as unknown as Project;
        for (const command of commands) {
          if (command.type === 'SET_PROJECT_NAME') {
            applyCommand(draft, command);
            continue;
          }
          const exists = draft.assets.some((asset) =>
            command.type === 'ADD_ASSET'
              ? asset.id === command.asset.id
              : asset.id === command.assetId,
          );
          // Snapshots that already (or never) hold the asset stay as they are.
          if (!strict && (command.type === 'ADD_ASSET') === exists) continue;
          applyCommand(draft, command);
        }
        try {
          return freeze(validateProject(draft));
        } catch (error) {
          if (strict) throw error;
          return snapshot;
        }
      };
      const next = apply(this.#state, true);
      if (JSON.stringify(next) === JSON.stringify(this.#state)) return;
      const rebase = (entries: HistoryEntry[]) =>
        entries.forEach((entry) => {
          entry.before = apply(entry.before, false);
          entry.after = apply(entry.after, false);
        });
      rebase(this.#undo);
      rebase(this.#redo);
      this.#state = next;
      this.#notify('library');
    });
  }

  /**
   * J3: the project as it would be after `inputs`, validated and frozen, for
   * a live preview. The editor's state and history are not touched.
   */
  preview(inputs: readonly EditorCommand[]): DeepReadonly<Project> {
    assertJson(inputs);
    let draft = structuredClone(this.#state) as unknown as Project;
    for (const raw of structuredClone(inputs)) {
      if (typeof raw?.type === 'string' && raw.type.startsWith('plugin:'))
        this.capabilities.execute(draft, raw as CapabilityInvocation);
      else applyCommand(draft, validateCommand(raw));
      draft = validateProject(draft);
    }
    return freeze(draft);
  }

  /** One-time persisted-theme migration: remove only legacy theme payload markers,
   * including history snapshots, so undo cannot resurrect duplicate storage.
   * Call after the library write succeeds, outside engine event callbacks. */
  removeLegacyThemeMarkers(): void {
    this.#exclusive(() => {
      const clean = (
        snapshot: DeepReadonly<Project>,
      ): DeepReadonly<Project> => {
        const draft = structuredClone(snapshot) as unknown as Project;
        for (const scene of draft.compositions)
          scene.markers = scene.markers.filter(
            (marker) => !marker.label.startsWith('aive:theme '),
          );
        return freeze(validateProject(draft));
      };
      this.#state = clean(this.#state);
      for (const entry of [...this.#undo, ...this.#redo]) {
        entry.before = clean(entry.before);
        entry.after = clean(entry.after);
      }
      this.#notify('library');
    });
  }

  /** Explicit document/session boundary, never an edit or an undoable command. */
  load(project: unknown): void {
    this.#exclusive(() => {
      const validated = freeze(new MigrationRegistry().run(project));
      this.#state = validated;
      this.#undo = [];
      this.#redo = [];
      this.#notify('load');
    });
  }
}

/**
 * T3: deletes every lane that had clips before an edit and has none after,
 * through the ordinary DELETE_TRACK command. Lanes that were already empty
 * (an older document, a fixture) are left alone.
 */
function removeEmptiedLanes(
  before: DeepReadonly<Project>,
  draft: Project,
): Project {
  const hadClips = new Set(
    before.compositions.flatMap((composition) =>
      composition.tracks
        .filter((track) => track.clips.length)
        .map((track) => `${composition.id}/${track.id}`),
    ),
  );
  let changed = false;
  for (const composition of draft.compositions)
    for (const track of [...composition.tracks])
      if (
        !track.clips.length &&
        hadClips.has(`${composition.id}/${track.id}`)
      ) {
        applyCommand(draft, {
          type: 'DELETE_TRACK',
          compositionId: composition.id,
          trackId: track.id,
        });
        changed = true;
      }
  return changed ? validateProject(draft) : draft;
}

/** J1: composition ids whose content differs between two snapshots. */
function changedCompositions(
  before: DeepReadonly<Project>,
  after: DeepReadonly<Project>,
): string[] {
  const old = new Map(before.compositions.map((item) => [item.id, item]));
  const ids: string[] = [];
  for (const composition of after.compositions) {
    const previous = old.get(composition.id);
    old.delete(composition.id);
    if (
      previous !== composition &&
      JSON.stringify(previous) !== JSON.stringify(composition)
    )
      ids.push(composition.id);
  }
  ids.push(...old.keys());
  return ids;
}

/** M14: who may change the video. Edit: everyone's work; Comment: only notes on the timeline; View: nothing. */
export type AccessMode = 'edit' | 'comment' | 'view';
const COMMENT_COMMANDS = new Set([
  'ADD_MARKER',
  'UPDATE_MARKER',
  'DELETE_MARKER',
]);

export class CommandBus {
  // Closures (not private fields), so a wrapper made with Object.create(bus)
  // (the nested-scene view) reaches the same state.
  readonly setAccess: (mode: AccessMode) => void;
  readonly getAccess: () => AccessMode;
  readonly allow: (commands: readonly EditorCommand[]) => void;
  get access(): AccessMode {
    return this.getAccess();
  }
  /** J3: commands recorded instead of run while `capture` is active. */
  #captured: EditorCommand[] | null = null;
  constructor(
    private readonly run: (
      commands: readonly EditorCommand[],
      label: string,
      kind: 'command' | 'transaction',
    ) => readonly JsonValue[],
  ) {
    let access: AccessMode = 'edit';
    this.setAccess = (mode) => {
      access = mode;
    };
    this.getAccess = () => access;
    this.allow = (commands) => {
      if (access === 'edit') return;
      if (
        access === 'comment' &&
        commands.every((c) => COMMENT_COMMANDS.has(String(c?.type)))
      )
        return;
      throw new Error(
        access === 'view'
          ? 'This video is in View mode. Switch to Edit to change it.'
          : 'Comment mode only allows notes on the timeline. Switch to Edit to change the video.',
      );
    };
  }
  execute(command: EditorCommand, label: string = command.type): JsonValue {
    if (this.#captured) {
      this.#captured.push(command);
      return null;
    }
    this.allow([command]);
    return this.run([command], label, 'command')[0] ?? null;
  }
  transaction(
    label: string,
    commands: readonly EditorCommand[],
  ): readonly JsonValue[] {
    if (this.#captured) {
      this.#captured.push(...commands);
      return commands.map(() => null);
    }
    this.allow(commands);
    return this.run(commands, label, 'transaction');
  }
  /**
   * J3: runs `action` and returns the commands it would have executed,
   * without executing them (no state change, no history). Used to preview a
   * control's edit live while it is being dragged.
   */
  capture(action: () => void): EditorCommand[] {
    if (this.#captured) throw new Error('Command capture is already active');
    this.#captured = [];
    try {
      action();
      return this.#captured;
    } finally {
      this.#captured = null;
    }
  }
}
