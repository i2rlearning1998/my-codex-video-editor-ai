# Brief S-M1: Editor clean-up for the Studio platform

Branch: `studio-m1` (from `c5`). Authority: `AGENTS.md`, then this brief. Master plan: StudioForge repo `docs/STUDIO_PLAN_V5.md` section 11 and 13 (owner rules 2026-12-02).

## 1. Goal

The editor engine stops knowing about the old wrapper (panel, account, credits, cloud wiring, AI director, owner config). It talks to the outside only through three slots (Host, LibrarySource, ToolClient) and a plugin door, so Studio can host it and new categories (presentation, design, ...) plug in without rewriting it.

## 2. Step 1 (DONE in this commit): measure

`scripts/assert-editor-boundary.mjs` lists every import from editor files into wrapper code. Baseline: **91** imports (after allowing main.ts/boot.ts), recorded in `scripts/editor-boundary-baseline.json`. `--strict` fails on any NEW import, so the number can only go down. No editor behavior changed.

## 3. Proposed classification (owner/lead confirms)

Wrapper (to leave the editor): panel, ai-mode, platform-config, director, director-rules, admin, admin-client, library-client, gateway, cloud, memory, editor-chat, mcp-card, site, payments, providers, ai-brief, training, features, studio-engine, usage-report.ts, auth-gate.ts, handoff-store.ts.
Undecided (editor files that mostly talk to wrapper): `wiring/` (gateway+director services), `tools/`, `speech/` (needs `providers`), `project/` (needs platform-config), `library/`, `sync/`, `storage-backends/`.

## 4. Next steps (not started)

1. Define the 3 slots as interfaces in a new `src/host-api/` (no imports from wrapper): `EditorHost` (identity, limits, save/open, cloud), `LibrarySource` (catalog + taxonomy), `ToolClient` (run a tool, estimate cost).
2. Cut `ui -> library-client` (15) and `ui|speech -> providers` (26) first: biggest groups.
3. Move wrapper-only screens out of `ui/` (plan/brief/cloud/projects/services dialogs) behind the host.
4. Plugin door: category registry (`registerCategory`) with the existing video category as the first plugin; dummy category test.
5. `font` as a Creator Pack item type; 14 Earth graphics become Style kit 1.
6. Re-run `npm run verify` and the Circumference v8/v9 import (22 frames, 71 layers) after every step.

## 5. Stop rules

Do not change schema or frozen contracts. Do not delete a wrapper feature that the old product still ships without the owner's confirmation. Each step ends with `npm run verify` green.
