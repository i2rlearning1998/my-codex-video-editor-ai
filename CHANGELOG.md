# Changelog

## Phase 3 / M14: editor P0 items (10 Dec, branch `phase3-dreamlab-director-editor`)

- Adjust now has 15 sliders (Light, Colour, Detail); GIF export (up to 30 s) and sound-only WAV export in the export dialog.
- Speed ramp: a clip is cut into pieces that speed up or slow down smoothly; one undo step; refuses when it would run into the next clip.
- Version history (File menu): automatic and named snapshots, Restore keeps the current video in the list; stored in its own small database.
- Timeline lane menu: Duplicate track and Delete track (with a warning when it holds clips).
- Edit / Comment / View modes enforced by the command bus (Comment allows only timeline notes; Undo and Redo only in Edit).
- Chat edits can be aimed at the chosen time range; commands outside it are refused.

## Round C5: Website & Brand, Appearance, Features & access, Director and Claude parity (16 Nov)

- The chat card's export now matches the editor's on every frame (scene cuts and scene backgrounds were missing, D-477); FIX7-024 runs as a normal test (D-478); the website header fits a phone again (D-479).
- Admin › Website & Brand: brand, colours, favicon, sections, showcase, header and footer links, banner, maintenance and legal pages with versions (D-480, D-481).
- Admin › Appearance: a picture or video for every card and hero; nothing changes until the owner sets one (D-482).
- Admin › Features & access: features on or off, rollout, beta, the plan grid with limits and archive, personal and group overrides with an end date, Who has this (D-483).
- Claude can now make a plan cheaper or richer, remove an extra idea and make a video's look the Project style; a matrix keeps the Director and Claude equal (D-484).

## Round C4: the Admin Styles Builder (16 Nov)

- Admin › Readymade Styles: list, edit every field, plan template with slot checks, Check the Style, status and tests with the publish rules, versions and rollback, delete and restore, copy, order, plans, export and import (D-465 to D-469).
- Make a Style from a Project (the owner's own account, read-only and audited) (D-470, D-471).
- Admin › Brief fields (the field library editor) and Admin › Director limits (D-472, D-473); docs/ADMIN-COVERAGE.md with a guard test.
- MCP tab: per-action credit rules and file limits (D-474); plan availability for Styles in the panel and through Claude (D-467).
- Reused media cost only what is new (D-464); card vs editor export measured and recorded as a Bug (D-463).

## Round C3: Claude as a full Director (16 Nov)

- Code graphics (Tier B and C) export inside the chat card, drawn in a nested sandbox frame with no network (D-450).
- OAuth consents and codes survive a server restart; logging in through Claude's Connect works for new people, cleared browsers and email confirmation; a Connect Claude page on the website and the panel (D-451, D-452).
- Claude shares the Director's logic: the whole Brief at once, file notes, the plan card scene by scene with rewrites, new scenes and graphics charged after a yes, dry runs, the Video sheet written by the server (D-453 to D-454).
- The assets step for Claude: needs, choices, Studio runs and outside files (D-455). The Project style, the Style chat and the upgrade step for both Directors (D-456).
- Code graphics through edit_video, the capability matrix and its guard, live data in start_here (D-457). A Claude video is a tool video in the panel, editor and AI mode (D-458).
- Readymade Styles: the structure, validateStyle, published-only lists and Claude's Style tools (D-459). The C3 TEXTS and Applies to in Admin (D-460).

## Round C2: Claude as Director (15 Nov)

- The person's own Claude connects through an MCP connector (OAuth 2.1 in two clicks, consent page in the panel) and uses the same tools as the Director on the same Projects and Videos; every call is checked, priced, rate-limited and logged (D-441 to D-444).
- One manual for both Directors (`buildManual`); the architect's TEXTS are the config defaults; docs are generated from them (D-438 to D-440).
- Export inside the chat: an MCP App card renders on the person's device, plays and downloads; measured in a host harness (D-437, D-445).
- Admin: Rules & Playbooks and MCP tabs (D-446). Door 4 and the skill and plugin bundle (D-448).

## Round C1: the AI's power (15 Nov)

- Media providers are data in Platform Config: built-ins plus REST providers the owner adds, by kind, run on the gateway behind a network guard; the Stock panels list them too (D-426).
- Shared DOM-free tools (search media and the web, read a page, check plans and graphics, build, register a graphic) and capability sheet v2 from the live config (D-425).
- Video Plan v4: effects, grade, blend, chroma, masks, transitions, keyframes, presets, speed, trim, sound, fonts, fit, groups, lock, names, stickers, new graphics (Tier B and C) saved to the Project's AI library; v4 media are found on their own with alternatives; older plans build exactly as before (D-427, D-428).
- Director: research step, untrusted web text, rulebook v2, playbook slots, authoring guide, graphics repair and frame fix, "change this graphic" (D-429).
- Layout validator and first-content posters and covers; editor first load smaller than Round B (D-430). Schema 9 unchanged; no new npm dependencies.
- Finish: the project cover no longer re-seeks the stage's video (PB-009 and PB-010 pass again); LAY-048's test waits for the expand animation (D-431). New graphics are drawn off screen and checked before the Plan card, with Stop and a vision check when the model can see (D-432). Review & swap says Picked by AI with credits and other choices; the Brief card sets the asset rule and reads a linked page as untrusted (D-433). Voices and captions from providers the owner adds (D-434).
- Layout fix (owner decision, D-436): the Editor is Round A's editor again. Ask Director is gone from the top bar, the canvas menu and the palette; one separate Editor | AI toggle enters AI mode; the mode switch and the top bar CSS are Round A's. The editor's layout no longer breaks after a visit to AI mode (data-layout belongs to the workspace). Review video plan opens in the AI category. A permanent Editor guard compares the Editor with a golden recorded on Round A (RDC1-100 to RDC1-103).

## Round B: AI mode in the editor, Style chat, panel UI pass (14 Nov)

- AI mode: a second layout of the same editor and the Director's only home (Director column, stage, scene ribbon, drawer, quick strip); the panel's Director room and the editor chat dock are gone (D-417, D-419).
- Memory by level, chats per Video, one context pack with a budget (D-418).
- Brief card from the field library, Plan card with rewrites, Assets card with the Studio form inside, build on the canvas with cancel and full refund, proposals with live preview and one undo step (D-420, D-421).
- Style chat on the Project page; existing Videos take a new style as a proposal (D-422).
- Panel UI pass: width-using layouts, one gold selection colour, Studio tools in the reference layout with the cost on the button, style cards from the owner's pictures only, shared controls (D-423).
- The editor's first load carries no Director code (D-424). Schema 9 unchanged; no new npm dependencies.

## Round A: the panel rebuilt around Project and Video (13 Nov)

- A Project is a container and one style; a Video is one editor project inside it. P4 data is migrated once, idempotently, with nothing lost (D-412).
- Limits on projects and videos per project are decided by the server when a gateway is used; plan options, the Claude flag and the owner's sentences are config (D-413).
- New Projects page, New project dialog (Ready-made Style, Director, Start with editor), Project page (Videos, Style, Assets, Memory), Video cards, Trash with Restore; Styles is the ready-made gallery only; My Styles, Save to your styles and the Start screen are removed (D-414).
- Asset Library by Project and Video with search, a type filter and Studio Libraries per tool; the editor's import dialogs list Project, then Video; Import from your Library brings Studio results into the editor (D-415).
- Studio forms follow the owner's Autodraft field lists from config (Image, Video, Story, SEO, Voice with four tabs, Captions), drawn by one reusable form (D-416).
- The editor shows sound effects, text styles and themes with no catalog set up (a baseline pack, D-411). Schema 9 unchanged; no new npm dependencies.

## P4: project-first flow, cloud sync, Admin app, security, Studio (7 Nov)

- Create with Director or Blank makes a project at once; Styles, Projects and the Asset Library (Style, Project, three libraries, Studio Libraries); Director pause and resume (D-404).
- Project, AI and My Templates sync to the cloud within the plan's space (D-405).
- Admin screens in the Owner App behind its login: providers, key vault, models, one model per job, plans, workspace rules, Director rules, emergency switch, audit (D-406).
- Security round: server-side style fee, measured storage, rate limits, redacted public settings, hosted-only payments (D-407).
- Studio rebuilt: Story, SEO, Voice with four tabs; fields editable by the owner; results in Studio Libraries (D-408).
- Test fixes found by CI (D-409). Schema 9 unchanged; no new npm dependencies.

## Phase 3 integration (P3-INTEGRATION): the UI on the real services (5 Nov)

- Part 1 (`codex/p3-engine`: payments, entitlements, admin API, Studio engine, memory) and Part 2 (`claude/p3-wiring`: Director and Studio services, vault, storage, editor chat engine) are merged into `claude/p3-ui` and reviewed against docs/CONTRACTS-P3.md section 7 (D-397).
- The panel uses the real services when a gateway is given and the in-memory mocks otherwise; every limit is asked of the server and an unreachable server never lets a limit pass (D-398).
- The admin page signs in through the server (admin role only, token held in memory) and uses the real admin API; chat and memory settings are read from and published to the live Platform Config (D-399).
- The editor chat runs on the real engine: owner prompt from config, a connected real model before the offline one, a limit check per message, a charge per call, Apply as one undo step (D-400).
- Review fixes: vault changes and settings saves are audit rows; partial refunds cannot exceed the payment; provider cost is recorded for the dashboard; one `POST /v1/entitlements/check` decides limits for browsers.
- Found by the first merged build: server code reached the browser bundle through a glob; fixed (D-401). Known gaps are listed in D-402 and reports/P3-INTEGRATION.md.
- Schema 9 unchanged; no new npm dependencies.

## Phase 3 UI (P3-UI): Director room, Studio, admin and chat dock (5 Nov)

- Home is the Director room: an Orb that thinks, speaks and rests, streamed answers with chips, refusals in the owner's words, and project memory the person can see and remove (D-390, D-392).
- Studio forms follow the chosen model, check required fields before running and show the cost first (D-391). Credits & Plan, My Styles, Settings, Brand Kit preview, Learn and Asset Library are restyled (D-396).
- A new `/admin/` page for the owner: dashboard, people, flags, audit log, emergency switches and chat settings; every change needs a reason (D-393). It runs on sample data until the server client is connected.
- The editor has a chat dock with selection chips, proposals with Apply and Discard, and owner limits (D-395). Website pricing lists each plan's features (D-394).
- On a phone the bottom navigation fits and Studio tools sit two to a row. Schema 9 unchanged; no new npm dependencies.

## Phase 2 round 2 (P2-R2): real connections, tested without keys (1 Nov)

- A gateway server (`npm run server`) holds every provider key by name in its environment, checks the sign-in, keeps credits under a per-person lock and enforces the plan (D-355).
- Real adapters for Anthropic, OpenAI, Gemini, Grok, OpenAI images, ElevenLabs voice and async video jobs, proven against local fake servers; a missing key reads "not connected".
- Supabase wiring: profiles, an append-only credit ledger, usage, exports, counters and live config versions, all behind row-level security with SQL policy tests; Supabase accounts in the panel and website; each person sees only their own projects (D-356).
- Director plans with a real model from config prompts and a capability sheet made from code, repairs once, refuses with the owner's text, offers optional upgrades, and makes AI pictures and the voice that the editor imports (D-357).
- The editor reports exports; the server counts and enforces plan limits with the owner's sentences and an Upgrade link (D-358).
- Aurora Ink look for the panel and website (tokens, fonts, generated art, Director orb, scroll story, FAQ), AA contrast tested, screenshots in reports/p2-r2/ (D-359).
- Schema 9 unchanged; no new npm dependencies; the editor side is 3,361 bytes smaller.

## Phase 2 round 1 (P2-R1): user panel, Director, gateway, website (1 Nov, local test mode)

- A website (`/site/`) with the landing page, Styles, showcase, pricing and FAQ from the Platform Config, plus sign up, log in and password reset. Nobody reaches the panel or the editor without logging in.
- A user panel (`/panel/`): Home with a Director prompt, Styles, the Brief Room (form, brief strength, model choice, cost estimate, saved drafts), the Director chat (asks only what is missing, refuses what the owner forbids), the Plan card (cost per scene and in total before anything is made, cheaper or richer scenes, shortage options), Live Build (credits held, used, the rest back; a failure gives everything back) and Open in editor, which builds editable scenes with the editor's own builder.
- Studio tools (Write, Voice with clone consent, Music & sound, Images, Video, Captions, Thumbnail, YouTube pack) with the cost shown first and results saved to the project's Asset Library; Projects (new, open, rename, duplicate, trash and restore); Credits & Plan (plans, costs, test top up, history, usage against limits); Brand Kit; Settings; Learn. English and Hindi.
- Behind it: model providers, models and prices, payments and studio roles in the Platform Config (no keys anywhere: only the names of server secrets), and a gateway with an append-only credits ledger. Everything runs offline on a test model; real AI, Supabase and payments are not connected yet.

## Phase 1 library (26 Oct)

- The shared library (shapes, backgrounds, text styles, font combinations, templates, transitions, themes, styles, sounds) now lives in the owner's signed catalog; the editor only reads it, keeps a copy in the browser and opens with a tiny basic pack when there is neither. The editor is about 106 KB smaller.
- Library items are placed in the same frame as the click or drop, even on a slow network; catalog videos, photos and sounds appear at once from a small preview and switch to the full file without moving. A failed download keeps the item and offers Retry.
- The owner's library manager (separate app, 2-step login, audit log): upload packs, media and zips with automatic checks, edit names, tags, licence, order, featured, hidden and schedule, publish, unpublish and roll back. `npm run owner` starts it with the catalog server.
- Cloud: project pictures in Open from cloud, Free space for uploaded files no project uses, Google sign-in only when it is set up. AI-built videos keep a training record (saved to the cloud with the project). Feature keys for later plans (all on today).

## AUDIT-EDITOR, EDITOR-COMPLETE and Phase 1 (25 Oct)

- Every unfinished ledger row was checked in the browser: 115 work (now proven by tests), 90 partly, 70 not built, 52 wait for later (animation, pro features, AI). Stale "planned" controls (scene Transition, Edit image Adjust colors and Filters, full-screen tooltip) now work.
- Projects: File › Projects lists every project kept in this browser (open, rename, duplicate, delete); a crash or reload never loses work; the tab title shows unsaved changes; Undo and Redo name their step.
- Timeline: m:ss ruler with frame ticks, ripple delete (Shift+Delete), Alt-drag copy, split everything under the playhead, marker rename, jump, list and clear, Snapping and Loop toggles.
- Canvas: Fit, Fill and Stretch for pictures and videos, rotate 90°, scale content to a new canvas size, Select all, tool keys V, T, R and E, arrow keys step frames with nothing selected.
- Cloud (Phase 1, needs a Supabase server): Log in or create an account in the top bar, Save to cloud, Open from cloud on another computer with its media, rename and delete cloud projects. Local saving works as before without it.

## PHASE 0 close (24 Oct)

- Build video, the AI importer and card drops show a real loader with Cancel and never freeze the page; faster blur; effect timings measured at 1920 × 1080.
- Dynamic text (date, time, scene number, page count, counter, timecode) in Text › Dynamic text, resolved in the preview and the export. Scene strip + menu has Open video plan review. Text › Captions opens Auto captions.
- Hide, grid and safe-area guides work; no control says "Planned: Wave N" any more (it says what it needs).
- Proven in the browser: 9:16 canvas ratio, filter intensity drag, first Play under the "sound after a click" policy, Devanagari conjuncts and matras. Whisper reports now name the host, status, bytes and last worker message.

## FIX5 (owner bug round, 24 Oct)

- Library cards never stay blank; AI duplicates removed; audio rows have Play / Stop (no hover play); Scene and Audio panels no longer overlap; Draw palette flyouts and Table; Text panel clean-up; readable Review video plan and AI › Video plans; first Play waits for sound; blend list and select menu height; Whisper watchdog, download errors and cloud fallback. See reports/FIX5.md.

> Status note: historical Tier restrictions and future-work statements record their original milestones; they no longer define current scope. See [AGENTS.md](AGENTS.md), [docs/DECISIONS.md](docs/DECISIONS.md), and [docs/STATUS.md](docs/STATUS.md). The current baseline is schema 8 (X-series).

## FINAL3 (leftovers, text, camera, video plans) — 2026-10-21

- **Leftovers:** all tests run at 1920 × 940; Pexels videos use the current endpoint; sound inside nested clips; Effects and Speed for a nested clip; stock adds never say Restored.
- **Text (like Canva):** auto-width and fixed-width boxes with exact heights, corner handles scale the font, double-click selects all, a visible caret, soft breaks, lists by paragraph with checklists and levels, Hindi typing kept whole.
- **Fonts:** search and filters, document and recently used fonts, upload your own font, real weights, failures with Retry.
- **Text tab and tools:** heading, subheading and body text, 24 font combinations, My text styles, aA case, superscript and subscript, kerning and ligatures, gradients up to 10 colours, a format painter, ten effects and Curve.
- **Camera (like Blender):** add cameras and shots on a Camera track, controllers instead of keyframes (push in, orbit, shake and more), presets, lens, sensor, shift, clipping, depth of field, guides, safe areas, passepartout, background image, Track To, Preview camera and an on-canvas camera frame; layers can have depth.
- **Video plans:** paste a Video Plan v2 in AI › Import and Build video finds media, speaks the narration, adds captions, camera, transitions and music; Review & swap; save the feel as a theme; the Creator playbook in docs.

## FIX1 (bug fixes from the owner's test) — 2026-10-21

- **Panels:** every panel and rail scrolls at 1920 × 940 and 1366 × 768; library search, Import and chips stay put.
- **Stock:** Pexels and Pixabay videos import (real answer shapes), quality choice, download progress with Cancel and Retry, honest error messages, icons sized and recolourable, mixed stickers.
- **Text to speech:** one tool, cloud voices only, Add pause, clear errors.
- **Captions:** Whisper shows each step and every failure; Settings has a self-test; Copy diagnostics everywhere.
- **Audio:** libraries on the left, the mixer on the right; slider rows on one line.
- **Nested clips:** open one and edit its real lanes and clips; each edit is one undo step.
- **AI import:** severity colours, plain warnings; Build video shows the new scenes.
- **Text:** no browser autofill in the text editor, a visible caret, real font weights, fonts shown in their own face, Devanagari check.

## FINAL2 (integration part 2, all the UI) — 2026-10-18

- **Settings:** Stock & API keys (save, test, clear; keys stay in this browser), offline engines with Download, and an accent colour per theme.
- **Elements:** stock Photos, Videos, Icons, Stickers and Audio with licences and credits; Tables.
- **Record & create:** Voice-over (text to speech saved to Media) and camera and screen recording.
- **Audio:** a mixer with master volume (also in the export), meters, fade presets, volume keyframes and noise reduction.
- **Text:** font search with a Hindi filter and downloadable fonts, right-to-left text, lists.
- **Effects:** masks, blend modes and chroma key.
- **Media:** probe details and Reconnect media.
- **Captions and nesting:** Transcribe, Auto captions with five styles, SRT and VTT; nested clips.
- **AI:** Build video from an AI composition; the scene camera panel.
- **Offline captions:** Whisper downloads in your browser (pin the files with `npm run models:pin`).

## FINAL1 (integration part 1) — 2026-10-17

- **Merged:** masks, blend modes and chroma key; media probe, rotation, variable frame rate and relink.
- **Auto captions (engine):** speech to caption cues with five styles, karaoke word highlight, SRT and VTT import and export, and the captions hook of the composition adapter.
- **Nested clips (engine):** several clips become one clip, with trim and speed on the outer clip and a flatten back to loose clips.
- **Scene camera:** push in, pull out, pans, Ken Burns and a handheld drift, in the preview and the export; AI compositions' camera moves now build.
- **AI compositions:** themes keep the colours the AI chose; a library slot fill can take the slot's place.
- **Local speech engines:** still not available (the model files cannot be fetched and checked here); the owner's steps are in docs/SPEECH-API.md.
- No screens changed yet (the UI pass comes next).

## J (composition adapter) — 2026-10-17

- **Composition adapter:** an AI composition (scenes, media slots, library items, effects, transitions, a voice-over and captions) becomes a real project, with a list of what is still missing (empty slots, the voice-over, captions, camera moves) and warnings. Empty required slots show as dashed frames. `npm run composition:build` prints the result for a pack. Not yet wired into the editor's screens.

## B1 (Styles and the AI video brief) — 2026-10-17

- **Styles (Part 1):** a new Creator Pack kind, `style`: a reusable creative direction (category, mood, pacing, structure, what to avoid, look, kit, asset policy, output, default freedom). Kit ids are checked against the editor; text fields refuse URLs. Three example styles and one rejected example. AI › Styles shows them as cards; "+" is Use this style.
- **New AI video (Part 2):** a large brief form in the AI category. Whatever is filled is LOCKED for the AI; whatever is empty is FREE. Only file names are kept, with a list of files to attach in the Claude chat.
- **Creator brief and My briefs (Part 3):** Copy brief gives one block (task, BRIEF, STYLE, project, library ids, rules) under 60 KB; with nothing filled, Copy AI brief is unchanged. Save as My brief lists the form under AI › Briefs; "+" reopens it.
- **Docs (Part 4):** docs/STYLES.md and docs/BRIEF-FORM.md.

## S1 (Clipchamp-level panels and menus) — 2026-10-17

- **One panel header (Part 1):** every left and right panel shows its title and one drawer button; the Back arrows and Close crosses in panel headers are gone.
- **Library layout (Part 2):** Media, AI and My Templates share one layout: 380 px panels from 1800 px windows, edge-aligned search with New folder, a full-width Import split button and drop zone in Media, two equal buttons in AI, two equal columns of big cards with clear "⋯" and "+" buttons inside the thumbnail. Media always shows Images, Videos and Audio; AI cards lose the AI bar; preset cards get a real thumbnail.
- **Drag and drop (Part 3):** AI and My Templates cards drag to the canvas (centred on the drop point) and the timeline (a clip at the drop time), like every other library.
- **Menus (Part 4):** one placement for every context menu (fixed to the window, flipped and clamped, scrolls inside when taller than the window); short code-layer, canvas and timeline menus with submenus (Code animation, Clip, Track, Style, Save to My Templates, More); Save to My Templates lists every kind; "Save as template" is removed; code animations in AI and My Templates have Duplicate and Export again.
- **Colours (Part 5):** new colours use the accent tokens.

## R-ALL (R1 to R7) — 2026-10-16

- **Groups (R1):** Group and Ungroup in the timeline menu; regrouping keeps the group's name; a toast says what happened.
- **One AI importer (R2):** AI › Import takes a code animation or a Creator Pack, checks it on its own and shows every controller before adding; the Media Import menu holds media only; AI items appear only in the AI category.
- **Shared library panel (R3, R4):** Media and AI share one Clipchamp-style panel: search with New folder, tabs only for what exists, big cards with "⋯" and "+", folders, thumbnails and hover previews; library changes are never undo steps.
- **My Templates (R5):** a left-rail category; Save to My Templates by kind from the canvas and timeline menus, scenes too; Add to scene places a copy.
- **Themes (R6):** one My themes list on the theme library, unique names, Rename and Delete in "⋯", toasts that say how many hand-picked colours were kept.
- **Animations setting (R7):** the new panels follow Settings › Animations.

## QT-series (Q1 to Q5, T1, T2) — 2026-10-15

- **Groups (Q1):** lengthening, trimming or moving a group clip carries its children; Ungroup works on normal groups by baking the group's transform; a background group is one block; a refused Ungroup shows one toast.
- **Presets and Controls (Q2):** Animate › Creator starts with None and highlights only the applied preset; Controls say what is animated ("Animating: Scale - 0.0s to 1.0s"); Remove animation; no orphan controls after deleting keyframes; Delete removes only the clicked keyframe.
- **Keyframes and pivot (Q3):** bigger, clearer keyframe diamonds; an Anchor grid for every layer; Spin and other presets turn about it.
- **AI import (Q4):** an AI category grouped by kind, AI chips, checks that run on their own and a result card that opens the AI tab.
- **Animations setting (Q5):** Settings › Animations Auto, On or Off, so panels animate even when the system asks for reduced motion.
- **Themes (T1):** a Theme panel with 8 built-in themes, one-step apply, palette slots, My themes and theme items in Creator Packs.
- **Copy AI brief (T2):** one block to paste into Claude: the task, the project, the live library, the rules and your request.

## P-series (P1 to P4), Creator Pack in the editor — 2026-10-15

- **Code-layer usability (P1):** a code layer's own canvas and timeline menus (Edit code, Controls, Save as template, Re-render; no picture or sound items); its thumbnail and "Rendering n %" before the first frames, never a blank clip, and playback from the first baked frames; live Draft render while a control is dragged, re-bake on release.
- **Import creator pack (P2):** Media › Import › Import creator pack, a paste box or a dropped .creatorpack.txt/.json file; offline `checkPack`, then render checks (three frames, blank or throwing rejected, motion baked twice byte for byte, controls must change the render); a review list with thumbnails, statuses, reasons, checkboxes and Copy report; My library (not an undo step) with versions, Creator pack badges in Elements, Text, Templates and My Templates, rename, export, delete and Restore. Kinds not built yet say "Not supported yet".
- **Presets and Controls (P3):** Animate › Creator applies a Creator preset as ordinary keyframes in one step; the rail's Animation settings is now Controls and shows only what the layer has (a Move preset shows only Move); hand-made keyframes get a simple From/To/Duration/Delay/Easing view; Edited manually with Reset to controls; Add animation.
- **Library index (P4):** Media › Import › Copy library index for AI copies a compact text (under 40 KB) of every id an AI may use.

## X-series (X1 to X6) — 2026-10-12

- **Code layer (X1, schema 8):** a code animation is a full-canvas transparent layer on a visual lane with every clip tool; its frames are baked in order into a lossless PNG cache (OPFS, IndexedDB fallback) with memory and disk budgets, Draft and Full quality and partial playback; preview and export read the same frames; the clip shows "Rendering n %" with Cancel and Resume.
- **Import (X2):** Media › Import › Import code animation, a dropped .json, .js, .mjs or .html file, or a paste; classified as a Composition Spec (A), a block (B) or free code (C), with line-numbered plain-language errors, tier badge, live thumbnail, params and duration. Edit code reuses the dialog.
- **Animation settings (X3):** one control per declared param; blocks re-render as you change them, free code with Apply; one undo step per change. Fade, Speed, Reverse, Filters, Effects, Adjust colors and Transitions work on code layers in the preview and the export.
- **Code templates (X4):** Save as template (on by default) keeps it in My Templates › Code animations with a thumbnail and a hover preview; click or drag inserts it; rename, duplicate, delete with Restore, export and import as .json. The Scene outliner shows code layers with a code icon.
- **Real runtime (X5):** Codex's sandboxed Tier C runtime is connected; the ten reference samples import, bake, play, scrub, take param changes, Fade and an effect, and export with the same pixels as the preview; hostile code is refused or stopped, heavy bakes can be cancelled, templates survive a reload.

## V7 series (V7a to V7h) — 2026-10-11

- **Right rail and icons (V7a):** the right rail is always shown (Auto Caption alone, planned, with nothing selected); a selection never opens the panel; a rail click toggles it; the drawer icon closes it; one icon scale (16/20/24), no icon under 16 px.
- **Timeline (V7b):** 18 px padding so time 0 and the playhead are whole; an empty project is just the centred drop box; a bounded 300 px/s marquee auto-scroll; the collapsed player always fits.
- **Range (V7c):** Auto mode (Clipchamp) or a fixed Manual range that no clip edit changes, with a live dim on every input; export Start frame and End frame, frames and audio exactly in range.
- **Scene outliner (V7d):** the shared vertical menus (also Shift+F10), themed 32 px rows, Duplicate collection keeps the tree, Delete keeps the layers.
- **Transitions (V7e):** one place, the right Transition panel; transitions between scenes from a "+" in the scene strip and board, played and exported across the cut.
- **Audio (V7f, V7g):** the PR #14 engine ported (EQ, compressor, loudness, ducking, preview equals export); the right Audio panel (Volume 0 to 200 %, Mute, Pan, Equalizer, Compressor, Loudness, Voice / Music and ducking); sound fades; a built-in sound pack in the left Audio category.
- **Record & create (V7h):** voiceover recording with countdown, meter, pause and review; Text to speech panel with Save and replace (browser voices preview only; no neural engine, see D-214).

## V-series (V1 to V5) — 2026-10-10

- **Shell (V1):** separate region cards with 8 px gutters and their own tones; the right rail and panel exist only while something is selected and slide in and out; the canvas stays centred.
- **Timeline (V2):** no lane headers or labels (their toggles are in the lane menu); a click on any empty space deselects and seeks; a marquee from anywhere; lanes centred live; the edge drag snaps, follows and collapses; the range dim is always live; a gap before the first clip can be deleted; duplicates and pastes go on a new lane above; plain-sentence error toasts.
- **Scene outliner (V3):** a Blender-style outliner in the left Scene category with collections (create, rename, nest, drag, delete, duplicate, copy and paste), search, rubber band, context menus and eye, lock and mute; it never changes the canvas.
- **FX panels (V4):** Clipchamp-style tile grids for Filters (49 looks) and Effects with live thumbnails of the selected picture, hover previews, inline settings; simpler Adjust colors.
- **Transitions (V5):** a "+" on a cut adds Fade through black; a lavender marker and band; the right Transition panel swaps it and sets its duration; the left Transitions category applies to the selected cut.

## T-ALL (P1 to P6) — 2026-10-09

- **Layout (P1):** Media opens first; new projects are white; the Media empty state has an illustration; the right panel follows the selection; panel toggles live in each panel's header; the left rail and panel run full height.
- **Lanes (P2, P3):** the empty timeline and ghost lanes from the spec; the playhead is always on top; the ruler band follows a clip drag; the view pages while playing zoomed in; lanes are centred; the preview keeps a minimum height.
- **Frame range (P4):** five-digit fields, the lanes dim outside the range, First and Last frame go to Start and End, playback loops in the range.
- **Layers outliner (P5, schema 7):** nested collections per scene beside the lanes, selection sync both ways, reveal in the timeline, eye, lock, solo and mute per element; organisation only.
- **FX (P6):** Codex's FX library is wired in: 47 filters, 28 effects, colour adjustments, blend modes and 21 pixel transitions, one undo step each, drawn the same in the preview and the export.

## T-series (T1 to T7) — 2026-10-04

- **Drag and drop (T1, T2):** every library and Media card drags with one pointer controller (no stuck drags); OS files dropped on the canvas or timeline are imported and placed there; a click adds an item; a real-size outline snaps to the canvas centre and edges.
- **Timeline drops (T3):** a clip-sized ghost with a guide; before, after or Replace over a clip; a + line makes a new lane; another kind's lane refuses; a lane an edit empties disappears in the same undo step; taller visual lanes.
- **Layout (T4):** no Timeline title row; drag the Player bar to resize the timeline (remembered); the scene strip is hidden behind a toggle left of Scenes; a larger status row.
- **Player bar (T5):** first and last frame, a 0:04 / 0:10 timecode you can type into, larger controls; Previous cut and Stop are in the palette.
- **Text (T6):** boxes grow line by line while typing and never jump when editing ends; Auto height can be turned off, with an overflow mark.
- **Readable, branded UI (T7):** 14 px body text, 20 px icons, 32 px controls, AA colours in both themes, and the placeholder AI-Native wordmark.

## J-series (J1 to J15) — 2026-10-03

- **Scenes (J1):** each scene has its own background (schema 6) and canvas size; a size change never moves layers; Undo opens the scene it changed.
- **Fixes (J2):** gradient colours survive Solid, Linear and Radial; Ctrl+Z works right after a panel edit.
- **Number fields (J3):** arrows, wheel and an inline slider on every number field, with a live canvas preview while sliding.
- **Text (J4, J5):** edit text on the canvas with a caret, styles on part of the text, lists, IME and copy and paste; bundled open-licence fonts (Inter, Poppins, Noto Sans Devanagari) with weights 100 to 900; exact vertical alignment.
- **Menus (J6):** Show element timing popover, saved alternative text with an ALT badge, Resize canvas to selection with a confirmation.
- **Timeline (J7 to J11):** lanes for text and shapes, visuals and audio; a loading skeleton and empty-scene hints; drop guides with Replace; clips coloured by kind; hatched gaps with a close button and a hover playhead.
- **Transitions (J12):** cross fade, fades through black and white, wipes and slides where two clips touch, in preview and export.
- **Player (J13):** back and forward 5 s, previous cut, timecode, Fit and Collapse.
- **Clip menus (J14):** a section per clip kind with shortcuts, Edit duration, Rename in place, Audio › Mute and More options.
- **Right panel (J15):** Clipchamp layout with a header, Filters and Effects lists, a 0.1x to 16x speed slider and Animate grids.

## I-series (I1 to I5) — 2026-10-02

- **Fixes (I1):**
  - Side panels slide open and shut, and toolbar buttons open a folded panel.
  - Library cards drag onto the canvas.
  - Templates ask whether to replace the scene, add onto it or make a new scene.
  - A canvas bar shows outside the page.
  - Undo no longer removes imported media.
  - Media items can be renamed, moved to folders, inspected and deleted (with Restore).
- **Browse panels (I2):**
  - Templates in categories, plus My Templates.
  - Elements with Shapes and Graphics pages.
  - A Text panel with titles.
  - A Transitions catalogue (Wave 6).
  - Media tabs, folders and designs.
  - A Draw palette at the canvas edge.
- **Scene strip (I3):** scene cards under the canvas to add, reorder, rename and save scenes.
- **Right panel (I4):** tabs that follow the selection: Canvas, Shape, Text, Image, Video, Audio, Group and Arrange, with Adjust colors.
- **Library (I5):** flowchart shapes and animated titles.

## H-series (H1 to H6) — 2026-10-01

- **Bugs (H1):** the drag-select box is painted again. Rotated objects resize smoothly. Audio stays off the canvas. Panning and the wheel can no longer lose the page. Side panels open and close from their rail category.
- **Look and layout (H2):**
  - New design tokens with dark and light themes (and System), switched from the top bar.
  - A Canva and Clipchamp style shell with the Editor | 2D Animation switch.
  - Layouts for wide, medium, narrow and phone screens.
  - Styled tooltips, menus with icons, toasts with actions.
- **Canvas (H3):**
  - One floating toolbar row per type, with a canvas size chip.
  - Font, Effects, Edit, Replace and Crop panels.
  - Crop, border and rounded corners for pictures.
  - Lock, and right-click menus with timing, alt text, set as background, download selection and info.
  - Canvas size presets for every scene.
  - Canva-style handles with the rotate button below.
  - A simpler export dialog: Quality 720p, 1080p or 4K.
- **Panels (H4):**
  - The right panel lists the sections that fit the selection: Color, Fade, Speed, Animate, and planned ones that name their wave.
  - The Inspector is one scrolling list of sections.
  - Keyframes live in 2D Animation mode; Editor mode protects animated values.
- **Library (H5):** Starter Pack 1 has 81 shapes, 40 backgrounds, 30 text styles and 12 templates, with search and previews. Shapes and backgrounds can have gradient fills.
- **Draw (H6):** signatures, by typing, drawing or uploading, kept in this browser on request.

## G-series (G1 to G5) — 2026-09-28

- **Controls:** one set of Canva-style number fields, lists and colour pickers. Deep panels open on the left with Back, and right-click submenus open on hover.
- **Size and position:** the Inspector, the toolbar and the Position panel show X, Y, W and H of what is drawn, with a ratio lock, and follow a drag live.
- **Handles:** groups, drawings and text never stretch; lines lengthen from their ends.
- **Selection:** a click on one of several selected layers selects just that one.
- **Canvas:** pan with Space, the middle button, the hand tool or scrolling; zoom toward the pointer, with a zoom % field, Fit and 100%. The marquee shows what it will select, and layers outside the page stay visible and selectable.
- **Scene bar:** with nothing selected, it sets the background and the scene's length.
- **Draw:** Pen, Marker, Highlighter, Glow pen and Eraser, each with its own size, colour and opacity; smoothing and Shift for straight lines. The Eraser removes only the ink it passes over.
- **Scenes board:** add, reorder, rename, delete and open scenes; drag a layer onto another scene. Playback and export run through all scenes.

## Wave 5 part D (W5-D) — 2026-09-26

- The **Elements** category adds shapes: rectangle, rounded rectangle, ellipse, line and arrow.
- The shape toolbar now edits:
  - **Fill**, **Fill opacity** and **No fill**;
  - **Stroke** color and **Width**;
  - **Stroke style** (dashed or dotted, flat, round or square caps, sharp, round or bevel joins);
  - **Corners** (the radius of a rectangle's corners).
- Select two or more shapes, right-click and choose **Combine shapes** to Union, Subtract, Intersect or Exclude them into one shape. Undo brings the originals back.

## Wave 2 part F5 (W2-F5) — 2026-09-26

- The text toolbar is now live:
  - **Font:** seven system fonts; the full font picker comes in Wave 3.
  - **Weight:** Regular, Semibold or Bold, plus **Italic**.
  - **Align:** left, center, right or justified.
  - **Spacing:** line height, letter spacing, paragraph spacing, and **Case** (UPPERCASE, lowercase or Title Case). Case changes only how the text looks; the typed text is kept.
- Each change is one undo step. When a bigger line height or paragraph spacing needs more room, the text box grows to fit.

## Wave 2 part F4 (W2-F4) — 2026-09-26

- The Draw panel has an **Eraser**. Drag it over freehand strokes to remove each one it touches; Undo brings them all back in one step. It never erases text, shapes, images or videos.
- Size, color and opacity are now one set shared by Pen, Marker and Highlighter. Each brush starts with its own default size and opacity until you change them.

## Wave 2 part F3 (W2-F3) — 2026-09-26

- A new **Position** button, on the toolbar and on the action bar of a multi-selection, opens a panel with two tabs:
  - **Arrange**: layer order, align and distribute as buttons, plus Relative to canvas.
  - **Layers**: every layer as a flat list, frontmost first, each with a type icon (groups show a folder and their item count). Click to select, Shift+click to add, and drag a row to change the stacking order.

## Wave 2 part F2 (W2-F2) — 2026-09-26

- The dashed box around several selected objects now has handles: corners resize them all together (Alt from the center), side handles stretch them when they are all straight and none is text, and the round handle rotates them all about the box center. Each drag is one undo step.
- Fixed: dragging a corner of a wide or tall object made it grow faster than the pointer moved. The corner now follows the pointer.

## Wave 2 part F1 (W2-F1) — 2026-09-26

- Selecting several objects now shows one dashed box around them, each object's own outline, and a small action bar above them with Group, Duplicate, Delete and More.
- Right-click menus offer only what the whole selection supports: Speed, Reverse and Freeze frame appear for video and audio clips only, never when an image, shape or text is selected.
- Ungroup, from the right-click menu, the action bar or Ctrl+Shift+G. Groups that were moved or rotated ungroup without anything moving on the canvas.
- Layer order: Bring to front, Bring forward, Send backward and Send to back in a new Layer submenu and the command palette, with Ctrl+] and Ctrl+[.
- Dropping a media card on the canvas can never import the file a second time.

## Wave 5 part C (W5-C) — 2026-09-24

- One-click animation presets from the toolbar's new **Animate** button:
  - In and Out: fade, slide, zoom, pop, wipe, typewriter;
  - Loop: pulse, float, spin, wiggle;
  - adjustable durations and speeds.
- Presets follow the clip when it is moved or trimmed, and appear identically in the exported video.
- Ken Burns (pan and zoom) for image clips.
- An easing library of named curves with previews, for keyframes.

## Wave 5 part B (W5-B) — 2026-09-24

- Keyframe animation: a stopwatch per property (position, scale, rotation, opacity, color, text size). With it on, any edit at the playhead records a keyframe.
- Easing: linear, ease in, ease out, ease in and out, hold, or a custom curve, set from the keyframe menu or the Inspector.
- Keyframes on the timeline can be selected, dragged, copied, pasted, duplicated and deleted, and moved from the Inspector. Previous and next keyframe buttons (and the `,` and `.` keys) jump the playhead.
- Playback, scrubbing and export show exactly the same animation. Moving a clip moves its animation with it.
- Project files are now schema 5; older files open unchanged.

## Wave 2 part E (W2-E) — 2026-09-24

- Context toolbar: selecting a text, image, video, shape or drawing shows its main controls floating above the canvas (position, scale, rotate, flip, opacity; text size and color; fill; brush size). Controls that are not built yet are greyed out and say which wave builds them.
- Draw: a new Draw category in the left rail with Pen, Marker and Highlighter, brush size, color and opacity. Each stroke becomes its own layer and clip, and can be moved, resized, restyled, saved and exported.
- Copy style and Paste style in the canvas right-click menu and the palette.

## Wave 2 part D (W2-D) — 2026-09-24

- Smart guides: dragging or resizing a layer snaps to the canvas edges and center, the safe margins, and other layers' edges and centers, and pink guide lines show the match. Hold Ctrl to place freely.
- Align (left, center, right, top, middle, bottom) and Distribute (horizontal, vertical) in the canvas right-click menu and the command palette, relative to the selection or the canvas.
- The interaction contract is now at revision 5 (owner-authorized).

## Wave 5 part A (W5-A) — 2026-09-24

- Real video export: the Export button opens a dialog with presets (YouTube 1080p/4K, Shorts/Reels/TikTok, Instagram, WhatsApp, custom), size, frame rate, quality, range and file name.
- MP4 (H.264 + AAC) where the browser can encode it, otherwise WebM (VP9 + Opus) with an explanation. Frames are exact, the sound is mixed in and in sync, and the export matches the preview.
- A progress bar with the time left and Cancel; missing media is caught before starting; Export frame (PNG). Project JSON export moved to the File menu.

## Wave 4 part C (W4-C) — 2026-09-24

- Sound: audio files, the sound of video clips and detached audio play in step with the picture (measured within one frame).
- Track Mute and Solo are audible, and scrubbing a paused playhead plays a short blip.
- Audio clips show waveforms on the timeline that follow trims; audio cards show waveforms in the Media tab.

## Wave 4 part B (W4-B) — 2026-09-24

- Imported video and images now draw on the canvas: scrubbing and frame steps show the exact source frame, and playback runs in real time (it drops frames rather than slowing down). A "Buffering…" note appears if a video cannot keep up.
- Speed, Reverse and Freeze frame are now visible in the picture.
- EXIF-rotated photos draw upright, and PNG and WebM transparency shows what is behind.
- Timeline video clips show a filmstrip; image clips show their thumbnail.
- Audio is still silent; it arrives in W4-C.

## Wave 4 part A (W4-A) — 2026-09-24

- Import your own video, audio and image files with the Import button or by dropping files on the editor. A progress row shows each file, and Cancel stops the import cleanly.
- Imported media is stored in the browser (OPFS, or IndexedDB when OPFS is unavailable) and survives a reload. The project keeps only references.
- The Media tab now lists the project's media as cards with thumbnails, names and duration or type badges, with empty and error states and name search (MED-035 fixed).
- Drag a card to a track to create a clip at the drop time, or onto the canvas to centre a layer on the drop point at the media's own size.
- TL-017 fixed: dragging several clips to another track keeps their track offsets.
- Media fixture pack (1.6 MB) with a manifest and a generator script.

## Wave 2 continuation (W2-C) — 2026-09-24

- Cut, copy and paste clips (Ctrl+X, Ctrl+C, Ctrl+V, the palette and both right-click menus). Paste lands at the playhead using the insert rule.
- Link and unlink clips: linked clips move, nudge, split, delete and copy together and show a link badge. Detach audio creates a separate audio clip on an Audio track (not audible yet).
- Proved 7 risky Claimed items in the browser. TL-017 (multi-track drag keeping track offsets) and CV-022 (group click and double-click) are now recorded as known bugs.
- CV-008: holding Alt while dragging a corner or edge handle resizes from the center (transform-interaction contract revision 4).
- CV-022 fixed (owner priority bump): a click inside a group selects the group; double-click enters it one level at a time and selects the child under the pointer; Esc steps out one level, then deselects; clicking outside leaves the group.

## Wave 2 continuation (W2-B) — 2026-09-24

- One clip model: every layer is a clip on a track. The built-in example and older saves are converted when opened, and canvas drops, duplicates and groups always create clips. Legacy free-layer rows are gone.
- Locked tracks now also block Delete; locked clips look locked and refused edits show a toast.
- Clips never overlap: moves, drops, duplicates and Alt+↑/↓ insert and push later clips right, with a live preview and an insertion marker. Alt+←/→ nudges stop at neighbours.
- Proved 18 previously Claimed Wave 2 items with browser tests. Moved TL-003 and TL-005 back to Todo. CV-008's Alt-from-center resize is recorded as a known bug.

## Wave 2 (W2-CLAUDE) — 2026-09-23

- Unblocked e2e in Linux sandboxes (Chromium fallback) and fixed an inspector blur re-render error that failed two browser tests.
- Timeline: the timeline now extends while you scroll or zoom near the end; clips have dedicated trim handles with grips; clip, playhead and marker drags snap with a visible guide line; cross-track drags show a ghost at the landing position.
- Trims now stop at neighbouring clips and at the source media edge (TL-019 fixed). The track header has Lock, Hide, Solo (session-only) and Mute toggles with pressed state.
- Keyboard: Alt+arrows nudge a clip or move it across tracks; `[`/`]` trim to the playhead; Up/Down jump between cuts. All are listed in the shortcut sheet.
- Clips: Speed (presets 0.25x to 4x), Reverse and Freeze frame from the timeline and canvas right-click menus. All three are non-destructive and undoable and show badges; schema stays 4.

## Wave 1 combined delivery — 2026-09-23

- Integrated the owner's 26-file Claude delivery, retaining its shell and moving browser tests to the hamburger menu.
- Restored diagnostics and the development-only read-only test hook; aligned canvas hit testing with its displayed size.
- Replaced native New Project confirmation with the app dialog; Cancel and Escape retain entered settings.
- Verified corner scaling, clean console loads, project creation and persistence; full verification passed with two known timeline bugs and the intentional error-guard probe remaining expected failures.

## Wave 1 Codex modules — 2026-09-22

- Added English/Hindi translation runtime, locale formatting, persistent language choice and text-only shell wiring.
- Added the command registry, fuzzy palette, global shortcuts with typing guards and a registry-backed shortcut sheet.
- Added New Project validation and a temporary form for aspect/resolution/frame-rate presets, even custom dimensions and solid backgrounds; transparency deferred by owner.
- Retained schema 4 and existing canvas/timeline editing, playback and persistence; temporary markup awaits Claude’s shell integration.

## Wave 0 lite — 2026-09-21

- Integrated the Wave process, ledger, briefs, report template and archived Tier rules.
- Added a real-Chrome Playwright harness, automatic error guard, six baseline proofs and three expected-failure bug reproductions. Product bugs remain unfixed.
- Added a frozen development-only test hook, production hook-leak assertion, and bounded debug reports with clipboard/download support and Ctrl+Shift+D.
- Added tested ledger/patch tooling and a GitHub Actions workflow (unrun without a remote). See `reports/W0.md` for actual verification and limitations.
- Preserved schema 4, the engine, command bus, rendering, transform contracts and existing editing behavior. No other wave started.

## T3 — schema 4 baseline (captured 2026-09-19; individual change dates unrecorded)

- Added canonical schema-4 Track→Clip ownership with multiple clips per track, stable layer/asset links, source in/out metadata, track state/order, exact clip timing, and an explicit consecutive 3→4 migration.
- Added command-driven track/clip create, delete, move, trim, enable, lock, mute and reorder operations. Timeline asset drops create linked clips, and render/Inspector/playback visibility resolves clip timing without a second state store.
- Added responsive panels/Canvas zoom, shared multi-selection/move, elapsed-time playback, split/duplicate/delete, sibling row drag reorder, marker snapping, focus-aware timeline zoom, shortcuts and supported context actions.
- Added Inspector timing edits, marker commands, basic transform keyframe authoring/indicators, and existing-asset drop integration through the same command/history path.
- Added schema 3 typed keyframes with consecutive migration and regression fixture. Media remains placeholder-only; no interpolation, source offsets, AI or T4.

## Tier 2.3 - 2026-09-12

- Replaced the static timeline with canonical layer rows, ruler, transient playhead/current time, zoom and scrolling, shared selection, clip move/trim, snapping, sibling reorder, and supported context/keyboard actions.
- Added validated SET_LAYER_TIMING transactions and shared time/pixel/frame helpers. Canvas now respects layer/ancestor timing; inspector displays canonical timing.
- Added schema 2 layer startTime/duration and explicit schema-1 migration with nested regression fixture; persistence architecture and backups are unchanged.
- Kept Tier 2.2.2 transforms frozen. No playback, waveform/keyframe/effects editing, media importing, or Tier 2.4.

## Tier 2.2.1 - 2026-09-12

- Corrected Canvas and inspector rotation to preserve the visual bounds center by committing position and rotation together; local origin and T*R*S semantics remain frozen.
- Extended the disposable selection overlay with type capabilities, rotated corner/edge graphics, a separated round rotation handle, larger hit targets, hover feedback, and directional cursors.
- Added generic single-axis edge scaling and selected-group body movement. Opposite corners/edges remain fixed through nested, nonuniform, and reflected transforms.
- Added distinct text width grips. They preserve font/scale, perform measured greedy wrapping, and atomically update typed width/height and `textWrap` properties. Text corner scaling remains separate. Existing text retains previous layout until a width edit.
- Added behavior-level regressions for pivots, edges, text reflow, nested groups, history, cancellation/no-op, high DPI, invalid inputs, property metadata, and schema-1 round trips; verified controls in the local browser.
- Updated interaction contract to revision 2. No schema, engine, command bus, history, persistence, or capability-system redesign; no dependencies, crop tools, transformed UNGROUP, Timeline functionality, or Tier 2.3.

## Tier 2.2 - 2026-09-11

- Added world-space selection boxes, four corner resize handles, fixed-origin rotation, and captured-pointer movement in the existing shell.
- Added one transient gesture controller and per-call numeric preview override. Completed drags commit changed SET_PROPERTY commands in one atomic history transaction; cancellation and no-op leave canonical state and autosave untouched.
- Added six inspector inputs using the same command builder, with canonical refresh after commits and undo/redo. Property types and reserved metadata are preserved.
- Extended the existing pure transform boundary with move, resize, and angle helpers. Nested movement uses inverse parent transforms; Shift resize preserves the initial signed scale ratio.
- Added deterministic interaction/math/DOM regressions and updated selection-render assertions for opaque UI handles.
- No schema, migration, engine, command bus, history, persistence, capability, dependency, reparent, or ungroup changes. No Tier 2.3, timeline functionality, playback, effects, AI, animation, 3D, or media importing.

## Tier 2.1 — 2026-09-11

- Replaced the foundation harness with one desktop editor shell: top bar, library/scene list, composition preview, read-only inspector, and static timeline region.
- Added a disposable scene-to-render adapter and replaceable Canvas 2D renderer using frozen affine helpers, inherited opacity, composition clipping, deterministic fallback sizes/media placeholders, and selection outlines.
- Added pointer picking with guarded inverses, keyboard-accessible scene selection, composition switching, and transient ID-only selection reconciliation. No selection writes, commands, history, or autosaves.
- Preserved local project save/open/export/recovery and added an explicitly labeled canonical example document. No asset import or generation.
- Added deterministic adapter/renderer/DOM integration tests and jsdom as a test-only dependency. Core engine, schema, commands, history, persistence, capability systems, and frozen transform module were not changed.
- No transform editing, dragging, resizing, timeline functionality, playback, effects, animation, AI, 3D, or production services. Tier 2.2 awaits architectural review.

## Tier 1.1 — 2026-09-11

- Froze coordinate frames, fixed local anchor, T*R*S composition, group/nested transforms, inherited opacity, scene order, reparenting, ungrouping, and numerical expectations in `TRANSFORM_CONTRACT.md`.
- Added pure readonly affine math: local/world matrices, multiplication, point mapping, and guarded inversion. Derived matrices retain shear and are never persisted.
- Added deterministic math and command regression tests, including transformed-UNGROUP rejection, rollback, undo/redo, and schema-1 round trips.
- Preserved local-transform MOVE_LAYER behavior and conservative stored-identity UNGROUP behavior. No persistent data change or migration; schema version remains 1.
- Updated architecture and agent rules. No Tier 2, rendering, canvas, playback, timeline, effects, keyframes, AI, 3D, or new UI work.

## 0.1.0 — 2026-09-11

Initial Phase 1 / Tier 1 foundation in an empty repository.

- Added the TypeScript/Vite project with strict checking, Vitest, Prettier, and a reproducible dependency lockfile.
- Added project/composition/layer/property/asset schemas and strict JSON validation.
- Added the canonical editor engine, semantic command bus, atomic transactions, bounded undo/redo history, and typed events.
- Added capability registration and validated namespaced command execution.
- Added serialization, schema versioning, and a consecutive migration runner that rejects newer schemas.
- Added development-only local save/load, last-good backup, corrupt-save quarantine, and debounced autosave.
- Added a browser harness for layers, history, local saves, JSON import/export, and document inspection.
- Added model, command, transaction, history, capability, migration, serialization, and recovery tests.
- Documented architecture, future development rules, limitations, and the recommended next milestone.

Canvas, timeline, playback, AI, effects, 3D, cloud storage, and production infrastructure remain outside this release.
