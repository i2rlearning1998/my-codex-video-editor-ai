// The plugin door (owner rule 2026-12-02 08:24): a new category (Presentation,
// Design, Print ...) or feature joins the editor and Admin by registering one
// plugin; no core file changes. A plugin brings its manifest (what Admin may
// show, hide, limit) and, for a category, what the editor needs to host it.
import type { EditorLayout } from '../ui/editor-layout';

export interface LocalText {
  readonly en: string;
  readonly hi: string;
}

/** One thing Admin may switch on or off for this plugin. */
export interface PluginSwitch {
  readonly id: string;
  readonly label: LocalText;
  readonly defaultOn: boolean;
}
/** One limit Admin may set (null = no limit). */
export interface PluginLimit {
  readonly id: string;
  readonly label: LocalText;
  readonly unit: string;
  readonly defaultValue: number | null;
}
/** A Rulebook entry the plugin adds for the AI Director/Agent. */
export interface PluginRule {
  readonly id: string;
  readonly text: LocalText;
}
/** A sub-type of a category (a pitch deck, a wedding card ...). */
export interface PluginType {
  readonly id: string;
  readonly name: LocalText;
}

export interface PluginManifest {
  /** Stable id, e.g. 'video'. Lower-case letters, digits, dashes. */
  readonly id: string;
  readonly kind: 'category' | 'feature';
  readonly name: LocalText;
  readonly version: number;
  readonly switches: readonly PluginSwitch[];
  readonly limits: readonly PluginLimit[];
  readonly rules: readonly PluginRule[];
  /** Library item kinds this plugin uses (Admin uploads them for it). */
  readonly libraryKinds: readonly string[];
  /** Tools (ToolClient ids) the plugin's Agent room may call. */
  readonly agentTools: readonly string[];
}

/** The strip under the canvas: a timeline, a slide strip, a page strip. */
export type StripKind = 'timeline' | 'slide-strip' | 'page-strip';

export interface ExportKind {
  readonly id: string;
  readonly label: LocalText;
}

export interface CategoryPlugin extends PluginManifest {
  readonly kind: 'category';
  readonly types: readonly PluginType[];
  /** The rail of the left panel (which panels this category has). */
  readonly layout: EditorLayout;
  readonly strip: StripKind;
  readonly exports: readonly ExportKind[];
}
export interface FeaturePlugin extends PluginManifest {
  readonly kind: 'feature';
}
export type Plugin = CategoryPlugin | FeaturePlugin;
