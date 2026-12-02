// The cloud contract lives in src/host-api/cloud.ts (the editor owns it);
// this file adds the wrapper's own configuration reading.
export * from '../host-api/cloud';

export interface CloudConfig {
  readonly url: string;
  readonly anonKey: string;
}
/**
 * The cloud address and public key: `.env.local` (VITE_SUPABASE_URL,
 * VITE_SUPABASE_ANON_KEY), or in dev and e2e builds a page-provided value.
 */
/**
 * P1-33: the Google sign-in client id (`VITE_GOOGLE_CLIENT_ID`, set when
 * Google is enabled in the Supabase project); without it there is no
 * Google button. Dev and e2e pages may set it (`__AIVE_GOOGLE_CLIENT_ID__`).
 */
export function googleClientId(): string | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const page = (globalThis as { __AIVE_GOOGLE_CLIENT_ID__?: string })
    .__AIVE_GOOGLE_CLIENT_ID__;
  const allowPage = env.DEV || env.MODE === 'e2e';
  return (allowPage ? page : undefined) ?? env.VITE_GOOGLE_CLIENT_ID ?? null;
}
export function cloudConfig(): CloudConfig | null {
  const page = (globalThis as { __AIVE_CLOUD_CONFIG__?: Partial<CloudConfig> })
    .__AIVE_CLOUD_CONFIG__;
  const env = import.meta.env as Record<string, string | undefined>;
  const allowPage = env.DEV || env.MODE === 'e2e';
  const url = (allowPage ? page?.url : undefined) ?? env.VITE_SUPABASE_URL;
  const anonKey =
    (allowPage ? page?.anonKey : undefined) ?? env.VITE_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}
