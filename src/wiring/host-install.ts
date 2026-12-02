// The standalone build's host: the old wrapper (signed catalog, gateway,
// owner Platform Config, AI mode) plugged into the editor's doors. Studio
// replaces this file's job with its own host. Only main.ts / boot.ts import
// it; the editor itself never does.
import type { HostApi } from '../host-api/types';
import type { PlanMediaApi } from '../host-api/extensions';
import { standaloneHostApi } from '../host-api/standalone';
import { catalogLibrarySource } from '../library-client/door';
import { maintenanceSentence } from '../sync/real-backend';
import { gatewayBase } from '../usage-report';
import { signedInUserId } from '../auth-gate';
import { registerEarthKit } from '../kits/earth';

export function standaloneWrapperHost(): HostApi {
  // Style kit 1 (Earth graphics): in Studio it comes from the content store.
  registerEarthKit();
  const stock = async () =>
    (await import('./stock-registry')).loadRegistryProviders(
      signedInUserId(window.localStorage) ?? 'local',
    );
  return {
    ...standaloneHostApi,
    library: { ...catalogLibrarySource(), loadStock: stock },
    extensions: {
      aiMode: () => import('../ai-mode'),
      planMedia: async (): Promise<PlanMediaApi> => {
        const m = await import('./plan-media');
        return {
          registryMedia: (options) =>
            m.registryMedia(options as Parameters<typeof m.registryMedia>[0]),
          importRegistryPick: m.importRegistryPick,
        };
      },
      maintenanceNotice: (language) =>
        maintenanceSentence(gatewayBase(), language === 'hi'),
    },
  };
}
