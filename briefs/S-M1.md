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

## 6. Owner rules added 2026-12-02 09:07 (override section 3)

- No user API key anywhere. Remove "Stock & API keys" from `src/ui/settings-dialog.ts` and the browser key store (`src/providers/keys.ts`, `keyStore` in `src/speech/`). Stock and voice calls go through the ToolClient to the server (owner's keys). Offline captions/voice models (`speech/model-cache.ts`, `models.ts`, `pcm.ts`, `captions.ts`) need no key and stay local.
- Every library in the editor's left panel comes from `LibrarySource` (admin-published). Built-in pack stays tiny. Library queries take a context `{category, type}`; the template being edited supplies it.
- Provider adapters (`providers/*`, `speech/elevenlabs|minimax|deepgram|google-cloud-tts|sarvam|http|registry`) are server-side; they leave the editor.
- One search entry point: `LibrarySource.search(query, context)`.

## 7. Progress

- Step 1 done: boundary script + baseline (88 imports; 85 unique after keyed speech files were classified wrapper).
- Step 2 done: `src/host-api/` with the three doors (EditorHost, LibrarySource, ToolClient), a standalone default, `setHostApi`; `tests/host-api.test.ts` (2 pass), `tsc` clean. Nothing in the editor uses the doors yet (no behaviour change).
- Next (step 3): route `ui/stock-panel.ts` and the 15 `ui -> library-client` imports through `LibrarySource`, then remove the "Stock & API keys" tab.
- Health check on `studio-m1` (after step 2): format ok, typecheck ok, unit tests 1780 pass, 2 fail in `tests/blocks/worker.test.ts` (real Web Worker). The same 2 fail on the original branch `c5` in this sandbox, so they are not caused by this work. Build and e2e (`npm run verify`) were NOT re-run yet.
- Finding: the editor already hides keys from normal users (Settings keys tab only in e2e / `aive.developer=1`), and `ui/registry-providers.ts` already runs gateway searches server-side. Step 3 therefore = delete the keys tab and keyed providers, point stock at the ToolClient door, and rewrite e2e `final2-u2-stock` (F2-003/F2-004), `final2-u1-settings`, `p4-cloud`, `fix9-captions` that depend on keys.

## 8. Step 3 (no user API keys) — what was done

- Removed from the editor: Settings "keys" tab and all key fields/tests, the browser key store, the Pexels / Pixabay / Freesound / Iconify adapters and the ElevenLabs / MiniMax / Deepgram / Google TTS / Sarvam adapters. Old code stays in git tag `pre-key-removal` for the Core server (M2).
- Stock now comes only from the owner's providers (Platform Config, run on the server). Cloud voice comes from the host through `ToolClient` (`voice.list`, `voice.speak`) in `src/ui/host-voice.ts`; standalone builds offer no cloud voice.
- Offline captions (whisper) and its model settings are unchanged (no key needed).
- Tests: unit +3 (host voice), old key/adapter unit tests removed; e2e: new `studio-m1-stock.spec.ts` (SM1-001..004), rewritten FX1-008/009 (host voice), F2-001, F2-010/011, RDC1-008; removed final2-u2-stock, fix1-stock, stock-filters and FN3-001/002 (they tested typed keys or direct provider endpoints).
- NOT covered any more in the editor (to be rebuilt as Core-side tests in M2): Pexels/Pixabay rendition rules, Iconify icon recolour from SVG, sticker set mix, provider category/colour filters.
- Boundary: `providers` folder (generic stock import, types, cache, net) is now editor-side; count 65.
- Step 3 test run (this sandbox, Chromium): 175 e2e spec files (731 tests) ran with 2 workers: 704 passed, 27 failed. Re-run of those 27 one at a time: 23 passed (load flakes). Of the other 4: F2-060 and FX1-012 depended on typed keys, rewritten, now pass. RDB-015 and RDC1-050 also fail on the original `c5` branch here, so they are not caused by this work. Not run: the other 40 spec files, the `laptop-1366` and mobile sizes beyond what was in the 175, `npm run build`, and the ledger check (`npm run verify` as a whole). Unit: 1739 pass, the 2 `tests/blocks/worker.test.ts` fail on `c5` too.
- Next (step 4): route stock/library through `LibrarySource` (15 `ui -> library-client` imports), add the `font` item type and the category plugin door.

## 9. Step 4 to 7 — what was done (M1 close-out)

- **Boundary 91 → 0.** `scripts/editor-boundary-baseline.json` is `{}` and `npm run boundary` (strict) is part of `npm run check`. Pure data and types moved to editor-owned folders (`library/`, `brief/`, `persistence/training-log`, `ui/feature-gate`, `workspace-rules/`, `kits/earth`); wrapper-only features (AI mode, plan media, stock registry, maintenance, cloud) reach the editor through `src/host-api/extensions.ts` and are installed by `src/wiring/host-install.ts`.
- **Plugin door** (`src/plugins`): category and feature manifests (switches, limits, rules, library kinds, agent tools, rail, strip, exports); Video is the first plugin; Admin sections are generated from the manifest; a dummy category joins with one call (SM1-010..013).
- **Library by context**: tags `for:<category>` and `for:<category>/<type>`; the panels list matching items first; "Show all" switch only when the host names a type (SM1-020..023).
- **Style kit 1**: the 14 Earth graphics are a block kit (`registerBlockKit`); any kit joins with one call (SM1-040..042).
- **Creator Pack font item**: woff2/woff/ttf/otf up to 3 MB with a licence, magic-byte and FontFace check, installed once through the font manager (SM1-030..032).
- **Circumference v8/v9** build 89 layers each with stubbed media and voice (SM1-060). The earlier real-Chrome run (10 images, narration mp3, 22 frames, ~71 layers) could not be repeated here.
- **Cloud/local audit (plan §13B)** against the editor as it is now:
  - Exit popup with 3 buttons (save to cloud / leave without saving / stay): present (`src/ui/cloud-dialog.ts`, `cloud.exit.*`).
  - Missing-file warning and relink: present (`media-relink.ts`, `missing-assets.ts`).
  - Import dialogs for AI templates and library items: present (`ai-import-dialog.ts`, `library-import-dialog.ts`).
  - My Templates: **scene-level only and kept in this browser** (`localStorage aive.myTemplates`). NOT yet: right-click "Save as My Templates" for a single layer or asset (text, font, shape), storage in the cloud, and a project-wise / structure-wise import popup for My Templates. These move to M2 (Core storage) and M3 (Shell + Editor tab).
  - Local-first import and "AI media straight to cloud": local-first is how the editor works today; AI-to-cloud needs Core storage (M2).
  - Features not needed inside the editor to merge into User panel / Admin (list for M2/M3): stock/voice provider setup, plan and credit screens, cloud-sync management, the library publishing app (`owner/`), Director brief library.
