// What Admin shows for plugins. Admin never has plugin-specific code: it
// draws one section per registered plugin from the plugin's manifest, so a
// new category appears in Admin the moment it registers.
import type { Plugin, LocalText } from './types';

export interface AdminControl {
  readonly id: string; // e.g. 'video.switch.ai-mode'
  readonly kind: 'switch' | 'limit' | 'rule' | 'visibility';
  readonly label: LocalText;
  readonly value: boolean | number | null;
  readonly unit?: string;
}
export interface AdminSection {
  readonly pluginId: string;
  readonly title: LocalText;
  readonly controls: readonly AdminControl[];
}

export function adminSections(plugins: readonly Plugin[]): AdminSection[] {
  return plugins.map((plugin) => ({
    pluginId: plugin.id,
    title: plugin.name,
    controls: [
      // Every plugin can be hidden, shown or removed by Admin.
      {
        id: `${plugin.id}.visible`,
        kind: 'visibility' as const,
        label: { en: 'Show to people', hi: 'लोगों को दिखाएँ' },
        value: true,
      },
      ...plugin.switches.map((s) => ({
        id: `${plugin.id}.switch.${s.id}`,
        kind: 'switch' as const,
        label: s.label,
        value: s.defaultOn,
      })),
      ...plugin.limits.map((l) => ({
        id: `${plugin.id}.limit.${l.id}`,
        kind: 'limit' as const,
        label: l.label,
        value: l.defaultValue,
        unit: l.unit,
      })),
      ...plugin.rules.map((r) => ({
        id: `${plugin.id}.rule.${r.id}`,
        kind: 'rule' as const,
        label: r.text,
        value: true,
      })),
    ],
  }));
}
