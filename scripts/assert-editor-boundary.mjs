#!/usr/bin/env node
// Studio M1 (step 1): which editor files import the "wrapper" folders?
// The editor must not import wrapper code (panel, account, credits, cloud
// wiring, AI director, owner config). This script lists every such import.
// Default: report only (exit 0). With --strict it fails when any exist,
// except those listed in scripts/editor-boundary-baseline.json (shrinks to {}).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('src');
// PROPOSED classification (owner confirms in the M1 report). Folder names
// under src/ that are wrapper, and root-level files that are wrapper.
export const WRAPPER_DIRS = [
  'panel',
  'ai-mode',
  'platform-config',
  'director',
  'director-rules',
  'admin',
  'admin-client',
  'library-client',
  'gateway',
  'cloud',
  'memory',
  'editor-chat',
  'mcp-card',
  'site',
  'payments',
  'providers',
  'ai-brief',
  'training',
  'features',
  'studio-engine',
];
export const WRAPPER_FILES = [
  'usage-report.ts',
  'auth-gate.ts',
  'handoff-store.ts',
  // Owner rule 2026-12-02: users never enter API keys. Keyed voice providers
  // move server-side (ToolClient). Local, key-free speech (whisper, captions,
  // model cache, pcm) stays in the editor.
  'speech/elevenlabs.ts',
  'speech/minimax.ts',
  'speech/deepgram.ts',
  'speech/google-cloud-tts.ts',
  'speech/sarvam.ts',
  'speech/http.ts',
  'speech/registry.ts',
];

const walk = (dir, out = []) => {
  for (const n of readdirSync(dir)) {
    const f = path.join(dir, n);
    if (statSync(f).isDirectory()) walk(f, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(f);
  }
  return out;
};
const topOf = (abs) => {
  const rel = path.relative(SRC, abs).split(path.sep);
  return rel.length > 1 ? rel[0] : rel[0];
};
const isWrapper = (abs) => {
  const rel = path.relative(SRC, abs).split(path.sep);
  if (WRAPPER_FILES.includes(rel.join('/'))) return true;
  return rel.length > 1
    ? WRAPPER_DIRS.includes(rel[0])
    : WRAPPER_FILES.includes(rel[0]);
};
const RE =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;
const resolveTarget = (from, spec) => {
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [
    base,
    base + '.ts',
    base + '.tsx',
    path.join(base, 'index.ts'),
  ]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return base + '.ts';
};
const found = [];
for (const file of walk(SRC)) {
  if (isWrapper(file)) continue;
  // main.ts and boot.ts are the app entry and may wire wrappers (listed apart).
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(RE)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec || !spec.startsWith('.')) continue;
    const target = resolveTarget(file, spec);
    if (target.startsWith(SRC) && isWrapper(target)) {
      found.push({
        from: path.relative(SRC, file),
        to: path.relative(SRC, target),
        spec,
      });
    }
  }
}
const entry = (f) => f.from === 'main.ts' || f.from === 'boot.ts';
const real = found.filter((f) => !entry(f));
const byFolder = {};
for (const f of real) {
  const k = f.from.split('/')[0] + ' -> ' + f.to.split('/')[0];
  byFolder[k] = (byFolder[k] ?? 0) + 1;
}
const baselinePath = path.resolve('scripts/editor-boundary-baseline.json');
const baseline = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, 'utf8'))
  : null;
const key = (f) => `${f.from} -> ${f.to}`;
const allowed = new Set(baseline ? Object.keys(baseline) : []);
const fresh = real.filter((f) => !allowed.has(key(f)));
console.log(
  `editor-boundary: ${real.length} import(s) from editor files into wrapper code (${found.length - real.length} from main.ts/boot.ts, allowed).`,
);
for (const [k, n] of Object.entries(byFolder).sort((a, b) => b[1] - a[1]))
  console.log(`  ${String(n).padStart(3)}  ${k}`);
if (process.argv.includes('--list'))
  for (const f of real) console.log('   ', key(f));
if (process.argv.includes('--write-baseline')) {
  const o = {};
  for (const f of real) o[key(f)] = true;
  (await import('node:fs')).writeFileSync(
    baselinePath,
    JSON.stringify(o, null, 1) + '\n',
  );
  console.log(`baseline written: ${Object.keys(o).length} entries`);
}
if (process.argv.includes('--strict') && fresh.length) {
  console.error(
    `editor-boundary: ${fresh.length} NEW import(s) into wrapper code:`,
  );
  for (const f of fresh) console.error('  ' + key(f));
  process.exit(1);
}
