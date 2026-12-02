import { vi } from 'vitest';
import {
  createNetwork,
  createSearchCache,
  type FetchLike,
} from '../../src/providers';
export const response = (value: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(value), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
export function setup() {
  let time = 0;
  const fetch = vi.fn<FetchLike>(async () => response({}));
  const network = createNetwork({ fetch, now: () => time }),
    cache = createSearchCache({ now: () => time, backend: null });
  return {
    fetch,
    network,
    cache,
    advance: (ms: number) => {
      time += ms;
    },
  };
}
