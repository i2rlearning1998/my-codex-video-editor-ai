// The one place the editor asks "who plugs into my doors?". Studio calls
// `setHostApi` once at start; otherwise the standalone default is used.
import type { HostApi } from './types';
import { standaloneHostApi } from './standalone';

export type * from './types';

let current: HostApi = standaloneHostApi;
export const hostApi = (): HostApi => current;
export function setHostApi(next: HostApi): void {
  current = next;
}
/** Tests only: back to the standalone default. */
export function resetHostApi(): void {
  current = standaloneHostApi;
}
