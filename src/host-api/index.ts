// The one place the editor asks "who plugs into my doors?". Studio calls
// `setHostApi` once at start; otherwise the standalone default is used.
import type { HostApi } from './types';
import { standaloneHostApi } from './standalone';

export type * from './types';

let current: HostApi = standaloneHostApi;

/**
 * Dev and e2e pages only: a test page may stand in for the Studio host
 * (`__AIVE_E2E_HOST__`: a user id and a tool runner). Never read in a
 * production build.
 */
interface E2eHost {
  userId?: string;
  context?: { category: string; type?: string } | null;
  run?: (tool: string, input: unknown) => Promise<unknown>;
}
function e2eHost(): E2eHost | undefined {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'e2e'))
    return undefined;
  return (globalThis as { __AIVE_E2E_HOST__?: E2eHost }).__AIVE_E2E_HOST__;
}
export const hostApi = (): HostApi => {
  const test = e2eHost();
  if (!test) return current;
  return {
    ...current,
    host: {
      ...current.host,
      userId: () => test.userId ?? null,
      ...(test.context !== undefined
        ? { libraryContext: () => test.context ?? null }
        : {}),
    },
    tools: test.run
      ? { ...current.tools, run: (tool, input) => test.run!(tool, input) }
      : current.tools,
  };
};
export function setHostApi(next: HostApi): void {
  current = next;
}
/** Tests only: back to the standalone default. */
export function resetHostApi(): void {
  current = standaloneHostApi;
}
