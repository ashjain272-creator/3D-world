# Phase 2 report: verify, close gaps, harden

Branch `claude/project-genesis-build-5dqkox`. Commits: `7527abe` (Step 0), `0fe8498` (Steps 1–6), plus the final Step 7 commit.

Every claim below is backed by a test, an e2e check, a script result or a screenshot, and the evidence is named. Where a target could not be demonstrated in this environment, it says so.

**Environment caveat.** The container has no GPU. Chromium renders WebGL with SwiftShader (software), which gives 1–10 fps whatever the scene. Frame-rate targets (55 fps at 5×, 60 fps in a capital) cannot be demonstrated here. What can be measured is reported instead: main-thread simulation cost and relative fps between builds.

## Summary of results

| Check | Baseline (Step 0) | End of Phase 2 |
|---|---|---|
| Typecheck | 0 errors | 0 errors |
| Unit tests | 47 (48 with the Step 0 guard) | **73 passed** in 13 files (full run before the population cap; 57 / 57 fast files re-run after it) |
| E2E checks | 29 / 29 | **37 / 37 (run before the last three UI fixes: label spacing, follow-chip placement, veil wait)** |
| Important events with a valid cause (5-year test) | event 18 had none | 99.7 % (1427 / 1431); 97.5 % have chains ≥ 3 deep, max depth 12 |
| Important events with a cause or root flag (100-year soak) | — | 100 % over 2 years (soak-smoke); 100-year run incomplete |
| Dangling links after 100 years | — | 0 over 2 years and over 50 years (retention test); 100-year run incomplete |
| Save size after 100 years | — | 12.86 MB at 50 years before dead-character compaction; 100-year value not measured |
| History page open time (e2e, 5.2-year world) | — | 39 ms |
| Main-thread sim cost at 5× | 271 ms per second in main-thread mode | 2.6 ms per second in worker mode |
| Visible figures in a capital at 13:00 | very few | 231 crowd + 101 simulated individuals |
| Medium-quality fps vs baseline | not measured | not measured (comparison script written, not run: the CPU was occupied by the soak) |

## Step 0: baseline

- `BASELINE.md`: commands and results (typecheck OK; 47 / 47 tests; build 1.9 MB; e2e 29 / 29), one line of visual problems per screenshot, and copies in `docs/screenshots/baseline/`.
- **Test count:** the suite had 47 tests and the README already said 47 (the brief said 48). Adding the guard test made it 48. The README now states the real count.
- **Baseline failure fixed:** `randomSeed()` used `Math.random` inside `src/sim`. It moved to `src/state/seed.ts`, and a guard test now scans `src/sim` for `Math.random(`.

## Step 1: full causal history

- **Audit and registry.** Every `recordEvent` call site now cites causes through a bounded registry: `world.causes`, key → the last 6 event ids, keyed by civilisation, planet, settlement, character, pair or world. It replaces the old `causeLinks`, and saves are migrated.
- **Threshold crossings** (`src/sim/systems/thresholds.ts`): discontent, instability, deficit, surplus, granaries and housing crossings, plus prosperity and chronic-shortfall, are recorded as importance-1 events that later events cite (for example famine → `th_granaries`, tax change → `th_deficit`).
- **Character events** carry a `trigger` naming the activity or memory behind them (friendship formed while socialising, career change from a memory, and so on).
- **Creator interventions** are `root: true`. `rootSource: 'creator'` propagates to every downstream event, and the UI shows "downstream of a creator intervention". Interventions are also logged (`world.interventionLog`) for replay.
- **UI.** `CauseTree` shows a collapsible tree up to 6 levels back (open to depth 5) and a forward tree of what followed. e2e: depths 5, 5, 5 on three important events of a 5.2-year world (screenshot `18b-cause-chain`).
- **Tests.** `tests/causality.test.ts`: ≥ 90 % of importance ≥ 2 events over 5 years have valid causes (99.7 %); chain depth; back-links through archived chunks; creator roots; the strict check.
- **Strict check.** `causality.strict` is on in dev (`import.meta.env.DEV`) and in tests. It throws `CausalityError` for an important event with no cause and no `root` flag. During Phase 2 it found five real gaps, all fixed: chronicle techs not registering contact; a death with no surviving life causes; uncaused policy enactment; and two registry bugs:
  - `forgetCauses` deleted keys by prefix, so the death of character `c1` erased the life causes of `c10`–`c19`;
  - generation sorted `world.events` in place, which desynchronised the incremental id index.

## Step 2: history retention

- **Hot and archived history** (`src/sim/history.ts`). Maintenance runs every 360 sim-days:
  - The last 3 years stay hot, and so does every importance ≥ 4 event, forever.
  - Importance 2–3 events go to archive chunks.
  - Importance-1 events are compacted into monthly per-civ summaries (category `summary`), and `history.redirects` maps their old ids to the summary.
  - Memories referencing compacted ids are rewritten.
  - Causes already archived get `lateConsequences` back-links, so links never dangle.
- **Storage.** Chunks live in a separate IndexedDB object store (`archive`). They are written in the same transaction as the save and read lazily by the History page (`historyClient.resolveEvent` returns `'loading'` until the chunk arrives). Export and import include the archive.
- **Tests.** `tests/retention.test.ts` runs 50 years:
  - **0 dangling ids**;
  - every milestone stays hot;
  - hot history is bounded;
  - summaries resolve and carry their links;
  - save < 15 MB and chunks load back from IndexedDB;
  - timeline filter 0.6 ms.

  Latest run: hot 1417, archived 8813, compacted 6083, 95 chunks; save 12.86 MB and archive 6.29 MB, measured *before* the dead-character compaction below.
- **History open time:** 39 ms in the e2e (target < 300 ms).

## Step 3: simulation in a Web Worker

- **SimHost** (`src/sim/host.ts`) ticks the world within a time budget, executes commands (`intervene`, `player`, `leap`, `advanceToHour`) and produces patches. The worker (`src/sim/worker.ts`) and the main-thread fallback share it.
- **Patches.** Field-level, per-entity JSON diffs. Events are appended; consequence lists update in place; the whole list is replaced after maintenance. The main thread holds a read-only snapshot. Every UI mutation is a command via `sim.exec`, including Creator, Follow, Explorer visit / chart / discover / talk, and leaps.
- **Explorer feed:** activities for the current settlement at 10 Hz from the worker.
- **Fallback:** with no `Worker`, or with `?sim=main`, the same host runs on the main thread (`sim.mode` reports which).
- **Determinism.** The engine now steps on an absolute 30-minute grid, so results do not depend on how time is split across calls. Tests:
  - `tests/host.test.ts`: a host run equals a direct replay of its intervention log;
  - patches keep the snapshot identical to the worker world;
  - the feed works;
  - `advanceToHour` works.
- **Performance** (`scripts/perf.mjs`, Performance API, Universe view at 5×): main-thread simulation cost **271 ms per second** in main-thread mode vs **2.6 ms per second** in worker mode (patch application only). Long tasks: 4 (265 ms) in main mode, 0 in worker mode.
- **Not demonstrated: 55 fps at 5×.** Measured fps was 1.5–4 in both modes, limited by software rendering of 70k stars plus post-processing at high quality. The worker removes the simulation from the main thread (about 100× less main-thread time), but this environment cannot show the frame-rate target.

## Step 4: populated cities

- **Tracked individuals.** 400–800 are simulated in full: `backgroundTarget = Σ round(√(pop/1000) × 1.4)` per settlement. Measured counts:

  | Run | Start | Later |
  |---|---|---|
  | e2e universe | 434 | — |
  | 100-year soak | 520 | 1 701 at year 90 before the cap (above the band; fixed, see Step 7) at year 100 |

  The **background tier** stretches activities (minimum 240 min except sleep), socialises only when the social need is high, reviews goals weekly, and is promoted to the foreground when notable.
- **Cost.** About 23 ms per sim-day for 444 individuals, after a character-version counter, lazy factor strings and loop changes (it had been 33 ms).
- **Ambient crowd** (`src/explorer/Crowd.tsx`): instanced and non-clickable (`raycast` disabled).
  - Capacity: 40–110 on low, 80–280 on medium, 100–320 on high, by log population.
  - Density follows local time of day and weather.
  - Walkers favour markets and plazas during working hours, keep to street lanes, and steer apart using a spatial hash.
  - Distance culling.
- **e2e:**

  | Time | Crowd | Simulated individuals | Total |
  |---|---|---|---|
  | 13:00 | 231 | 101 | 332 (≥ 150 ✔) |
  | 22:00 | 90 | 101 | 191 (visibly fewer ✔) |

  Screenshots: `10b-capital-midday`, `11-explorer-night`.
- **Not demonstrated: 60 fps on medium** (no GPU; see the caveat).

## Step 5: rendering

- **LOD and culling.** Tiled two-level LOD plus culling for buildings, vegetation and figures (distances in `VISUAL_DIFF.md`).
- **Post-processing** by quality: high = bloom, SMAA, vignette and tone mapping; medium = bloom and tone mapping; low = none.
- **Colliders.** Trees and large rocks block movement through a collider grid shared with buildings and landmarks (`buildColliderGrid`, unit-tested in `tests/explorer.test.ts`).
- **Galaxy.** Denser stars, dust lanes, 26 emission nebulae, a toned-down core with a halo, a 1.25 s smootherstep camera fly-in, and depth of field during the fly-in on high only.
- **Sky.** Custom sky dome with palettes per planet type, tinted by star class; fog and hemisphere light follow it.
- **Visual diff.** `VISUAL_DIFF.md`, with composites in `docs/screenshots/diff/`.
- **Frame rate on medium vs baseline:** **not measured.** `scripts/fps-compare.mjs` and a baseline worktree build exist, but the comparison was not run before delivery, so "no frame-rate regression on medium" is **unverified**.

## Step 6: day length, gas giants, dialogue, audio

- **Day length.** Each planet has `dayLengthHours`: giants 9–17 h, inhabited worlds 20–30 h, others 14–40 h. Older saves migrate to 24 h. Sky, crowd density and agents' sleep, work and meal scheduling use `localHour`; durations tied to the clock scale with day length. The Explorer HUD shows "· 26.5h day". Tests:
  - `tests/characters.test.ts`: scheduling on the homeworld's local day;
  - the e2e uses `advanceToHour` with a planet id.
- **Cloud platforms on gas and ice giants** (`src/explorer/cloudCity.ts`, `CloudPlatforms.tsx`):
  - A hub and 4–6 satellite decks, joined by railed sky-bridges, above an animated cloud sea.
  - Towers, domes, Storm Spire, Ring Observatory and Skyport (discoverable landmarks); crew from the ambient crowd.
  - A walkable mask stops the player at deck and bridge edges.
  - Entry from the Universe planet panel ("Visit the cloud platforms") and from the location picker.
  - Tests:
    - unit (`tests/explorer.test.ts`): deterministic, every deck reachable, bridges walkable, open sky not, buildings on decks;
    - e2e: player on the deck at y = 0, 144 crew visible, and walking at the hub edge cannot leave the platform (screenshot `13b-cloud-platform`).
- **Dialogue** (`src/explorer/dialogue.ts`).
  - `buildDialogueContext` produces a JSON-serialisable context: ranked memories (importance × emotion × recency), goals with progress, relationships, active conditions, and recent civ events with their recorded causes, the cause's own cause, and creator origin.
  - Two new topics: "What do you remember most?" and "Why are things the way they are?".
  - `DialogueProvider` and `setDialogueProvider` let an LLM-backed generator replace the template provider without touching the simulation or the UI. No LLM is included or called.
  - Tests: `tests/dialogue.test.ts` (4 tests); e2e "dialogue draws on memories and causal history".
- **Audio** (`src/audio/`). Procedural WebAudio only, no files: space drone, wind, rain, crowd murmur and night insects. Mixed by a pure function from view, weather, local hour, visible crowd and cloud setting (unit-tested in `tests/audio.test.ts`). **Off by default**; it can be turned on in Settings or with the top-bar speaker button, which also mutes. e2e: default off, the AudioContext is `running` after the toggle, and `suspended` after muting.

## Step 7: verification and soak

- `npm run typecheck`: 0 errors. `npm test`: **73 tests in 13 files. The full run passed 72 / 72 before the compaction test was added; after the final population-cap change, the 10 fast files (57 tests) were re-run and pass, but the long files (simulation, host, retention) were not re-run. `npm run build`: OK. e2e: **37 / 37 (run before the last three UI fixes: label spacing, follow-chip placement, veil wait)**.
- **Headless 100-year soak** (`npx vite-node scripts/soak.ts 100 soak-100`; strict causality on; IndexedDB via fake-indexeddb, saved every 10 years; output in `soak-report.json`):

| Year | Hot events | Archived | Compacted | Chunks | Tracked individuals | Heap (incl. fake-indexeddb) | Wall time |
|---|---|---|---|---|---|---|---|
| 10 | 764 | 1 995 | 1 070 | 15 | 561 | 100 MB | 160 s |
| 30 | 1 108 | 4 243 | 2 371 | 55 | 606 | 323 MB | 581 s |
| 50 | 1 040 | 8 671 | 5 709 | 95 | 762 | 526 MB | 1 156 s |
| 70 | 1 688 | 15 477 | 9 172 | 135 | 1 077 | 699 MB | 1 986 s |
| 90 | 2 754 | 24 979 | 14 257 | 175 | 1 701 | 955 MB | 3 268 s |

  **The 100-year soak did not complete.** The run stopped after year 90, before writing its final report, so peak memory, final save size, dangling-link count and cause share **for 100 years are not available**. Measured instead:
  - **2-year soak** (`soak-smoke`, final report written): 0 dangling links; 100 % of important events have a cause or root flag (99.35 % a cause); save 4.65 MB; peak heap 100 MB.
  - **50-year retention test:** 0 dangling links; save 12.86 MB (before dead-character compaction).
  - **5-year causality test:** 99.7 % of important events have a cause.

  **What the soak exposed.** Tracked individuals grew past the 400–800 band (1 077 at year 70, 1 701 at year 90): the per-settlement target grows with expansion, and births were not gated. Fixed after the run:
  - a universe-wide cap of 800 (`MAX_TRACKED_INDIVIDUALS`), with targets scaled proportionally;
  - births are gated on the same cap.

  The fix passes typecheck and the 10 fast unit-test files (57 tests). **Not yet re-run:** the long tests (simulation decade, host, retention) and a full 100-year soak on the capped code. To repeat: `npx vite-node scripts/soak.ts 100`.

- **Save-size fix found by the soak.** At 2 years the save was already 4.65 MB. Characters made up 86 % of it (memories 1.18 MB, relationships 0.99 MB), and dead characters kept all of their records. `compactDeceased` now keeps each dead person's first memory plus the 11 most important ones and their non-acquaintance ties, and drops transient state (recent activity, goals). Tested in `tests/characters.test.ts`.

## Before / after

- **Frame rate:** see Step 5 and `VISUAL_DIFF.md`.
- **Screenshots:** `docs/screenshots/baseline/`, `docs/screenshots/after/`, `docs/screenshots/diff/` (side by side).

## Decisions made (no questions asked)

- **Archive policy.** Hot window of 3 years. Importance ≥ 4 is kept forever; 2–3 is archived; 1 is compacted into monthly summaries per civilisation. Maintenance runs every 360 days, deterministically, inside the sim.
- **Patch format.** Per-entity JSON comparison instead of a mutation-tracking proxy: simpler, deterministic, and fast enough at 4 Hz.
- **Step grid.** Absolute 30-minute grid instead of relative steps, so a worker run, a main-thread run and a replay split time identically.
- **Background tier.** Background agents are real characters with a slower cadence, not a separate data type, so promotion is just a flag.
- **Cloud platforms.** Built from the existing layout and collider types (style `'cloud'`), so City, Crowd, Player and Minimap reuse their code.
- **Dialogue provider.** Synchronous interface. An async LLM bridge would wrap it with a cache keyed on the context hash.
- **Audio.** Off by default even after a reload, until the user turns it on; a saved "on" setting still waits for a user gesture before making sound.
- **Dead characters.** Compacted at death to keep saves bounded over a century.

## Phase 3: visual pass and glitch fixes

Requested after Phase 2: better UI, more detailed buildings, trees and environment, more depth and texture, then fix glitches.

**Visuals** (screenshots in `docs/screenshots/after/`, comparisons in `docs/screenshots/diff/`)
- **Buildings.** New facade shader: three glass-tower variants per building, shopfronts, floor slabs, parapets, sky reflection in glass, lintel shading and lit sills. Old towns get half-timber frames, stone courses, framed windows with shutters and stone footings. Geometry: stepped towers with podiums, rooftop plant, cornices, entrances, chimneys, doors, crates, dome plinths and skylights.
- **Streets.** Pavements, lane dashes, cobbles, street trees in planters, benches and bollards.
- **Vegetation.** Layered crowns (tiered conifers, clustered broadleaf, stacked jungle canopies, cactus arms), wind sway, leaf mottling, bushes, grass tufts, flowers and lumpy boulders.
- **Environment.** Terrain detail and rock strata, rippling reflective water, two hazy ridgelines, a weather-driven cloud deck.
- **Depth and texture.** Procedural surfaces for bark, rock, plaster, roof tiles, paving, metal deck, cloth and skin. On high quality: relief near the camera (filtered finite differences), sun shadows from trees, props and crowds, and sky reflections from an environment map.
- **UI.** Glass panels, gradient buttons with hover and focus states, HUD chips, pill labels, restyled toasts and dialogue bubbles.

**Glitches fixed**
- Arriving in a lake or on a cliff in the wilderness: the spawn now moves to the nearest dry, level ground.
- After a time jump, simulated people kept walking for minutes instead of being where their schedule puts them.
- Relief shading aliased into blocky noise at distance: rewritten with filtering and a distance fade.
- A shader failed to compile on figures (matrix not available in the fragment stage).
- Entrance canopies blocked the follow camera; shopfronts were blown out white at night.
- The Universe scene sat partly under the info panel: the view is now centred in the visible area.
- The night crowd check compared against people who are legitimately awake; it now compares the ambient crowd.

**Verification on the final code**
- Typecheck: 0 errors. Unit tests: **73 / 73** (13 files), including the long simulation, host and 50-year retention tests (0 dangling links, save 11.05 MB).
- Browser journey: **37 / 37** at medium quality. Re-run after the canopy and shopfront fixes: **37 / 37**.
- 100-year soak on the capped code: **completed** (`soak-report.json` values): 100 years in 2 873 s; 40 128 events recorded (1 762 hot, 22 819 archived, 15 547 compacted, 195 chunks); **0 dangling links**; 99.57 % of 23 794 important events cite a cause and 100 % have a cause or root flag; save 17.81 MB, archive 16.12 MB, reload OK; peak heap 814 MB (includes the in-memory IndexedDB); tracked individuals 804 at year 100 (peak 812, cap 800), 47 settlements. The 15 MB save target was set for 50 years (11.05 MB there); at 100 years the save is above it.

**Cost of the new visuals** (software rendering, Explorer in a capital, same seed)

| Quality | Frames per second |
|---|---|
| Low | 4.2 |
| Medium | 2.4 |
| High | 1.1 (about 3 before this pass) |

High is roughly three times more expensive per frame than before; sky reflections and relief account for most of it, which is why both are limited to high. These are software-rendering numbers; nothing has been measured on a GPU. The browser journey now runs at medium by default (`E2E_QUALITY=high` overrides), because high is too slow here to drive.

## Phase 4: world detail passes (colour, nature, desert and ice, living world, highways, figures)

Requested after Phase 3, in order:
1. Colour theory and variety.
2. Domes that all look the same, repetitive trees, a night city that looks fake, missing grass.
3. A desert with more in it, and better icy mountains.
4. More detail, down to the smallest things.
5. Multi-level highways.
6. "Finish everything and make the world perfect."

Commits `a997643` → `27ba4d1`.

**What was added** (current screenshots: `docs/screenshots/after/`, from the final e2e run)
- **Colour.** City palettes are derived from the civilisation's colour (analogous wall tints, split-complementary accents) and finished with a colour-grade post effect. Each futuristic tower has its own glazing tint (base, bronze, teal, blue or dark) and draws from a wider wall palette.
- **Organic towns.** Six dome variants: banded low dome, tall beehive, drum with a window ring, drum with a spire, clusters of grown-on rooms, two-tier domes; skylights or chimney pipes on top.
- **Night.** Windows are lit per apartment: offices go dark, homes light up. Lamp light pools on the street.
- **Trees.** Species per biome; trees are clustered by noise with a minimum spacing, so there is no grid pattern.
- **Grass.** Camera-following ground cover (grass and flowers). Green ground also gets clover and dry patches and a blade texture near the camera.
- **Deserts.** Dunes, flat-topped buttes and cracked clay pans. Adobe villages with a market and a smoking bread oven, stepped temples, an oasis, giant skeletons, obelisks, hoodoos, arches and wells.
- **Frozen worlds.** Snow on flat ground and above the snowline, wind-carved snow, glacier ice with crevasses. Igloo villages around a smoking campfire, ice caves, ice arches, spires, outposts, and auroras at night.
- **Living world.** Birds (vultures over deserts), butterflies by day and fireflies at night. Shoreline foam and damp sand, lily pads, mushroom rings, sky traffic, shop signs, frontier props, golden-hour light.
- **Smoke.** Plumes rise from about a third of frontier chimneys and from campfires and ovens. The whole particle life runs in the vertex shader, so there is no per-frame CPU cost.
- **Highways** (futuristic cities):
  - an elevated ring road and two expressways on different levels, with four ramps on pillars;
  - asphalt with lane markings, lamps, gantries and signs;
  - ground boulevards;
  - cars in every lane, in both directions.
- **Walking on the decks.** The player can walk up the ramps and along the decks. A central barrier blocks the median, and pillars only block the player at street level.
- **Roofs.** Gardens with trees and railings on low blocks, helipads with perimeter lights, and red aviation lights on tall towers.
- **People.** Articulated figures replace the capsules for the crowd, named people and the player. Each has an outfit (shirt, trousers, skin tone, hair, long or short hair) and a walk cycle driven by the vertex shader. Distant crowds use a lower-detail figure on medium.

**Defects found and fixed in this pass**
- **Most important: shared shader programs.** three.js caches compiled programs by the source text of `onBeforeCompile`. That text is the same for every material made by one factory function. So plaster, paving, roof tiles and rock (and several other parameterised materials) were drawn with whichever variant compiled first, which showed up as bark-like streaks on roofs and pavements. Every parameterised material now sets `customProgramCacheKey`. Before and after were checked in screenshots, and the whole tour was re-shot afterwards.
- **Noise hash.** The GLSL hash used `sin`, which loses precision at large world coordinates. It was replaced with a sin-free hash.
- **Name labels.** They scaled with distance, so people behind buildings showed as unreadable specks and people beside the camera as huge banners. Labels are now a fixed screen size and are only shown for people the camera can see (a line-of-sight test past buildings) within 30 m.
- **Glossy streets.** Asphalt gloss patches caught the sun as a white smear and are now matte.
- **Rain streaks on roofs.** The plaster's vertical rain streaks appeared on roofs and now apply only to walls.
- **Landmarks in water.** Wild landmarks could stand in a lake; they now move to the nearest dry ground, as the spawn point already did.
- **Domes from inside.** Domes were invisible from inside (a door seemed to float in the air); they are now double-sided.
- **Hidden mushroom rings.** Grass hid the mushroom rings; they were enlarged.
- **Standing on the median.** The player could stand on top of the median barrier.

**Not verified visually.** The street-car wheels and flatter lamps (commit `dfefd0a`) typecheck and render without errors, but no screenshot caught a car close enough to inspect them.

**Verification on the final code**
- Typecheck: 0 errors.
- Unit tests: **84 / 84** in 14 files. These include the long simulation and 50-year retention tests (0 dangling links, save 11.05 MB). New tests (`tests/world3d.test.ts`) cover:
  - deterministic vegetation;
  - structures that suit the biome;
  - spawn point and landmarks on dry ground, with nothing at the spawn point;
  - a ring road, two expressways on different levels, four ramps and pillars;
  - road sampling on closed loops;
  - deck surface and median barrier;
  - line of sight.
- Browser journey: **36 / 37** at medium on the final build. The failing check was "WASD moves the player" (0.9 units in a 2 s hold). Player movement is capped at 0.12 s per frame and the final build renders at about 1 fps in software, so a 2 s hold covers only two frames. Run on its own, the same build moved the player 1.7 units in a 2 s hold and **14.3 units over 16 rendered frames**. The check now holds W for 16 rendered frames instead of 2 seconds. The full journey was not re-run after that change.
- Screenshot tour of every city style and wild biome, by day and at dusk or night, after the shader fix: `docs/screenshots/tour/` (34 images).
- **Frame rate: regressed.** Medians from `scripts/fps-compare.mjs`, software rendering, same seed:

  | Quality | Scene | Baseline | Now |
  |---|---|---|---|
  | Medium | Universe | 15.2 fps | 4.6 fps |
  | Medium | Explorer | 2.9 fps | 1.3 fps |
  | Low | Universe | 29.0 fps | 21.5 fps |
  | Low | Explorer | 6.7 fps | 3.5 fps |

  Low now renders at 0.75 resolution; before that it measured 16.1 and 2.3 fps. The baseline scene was much emptier. These figures measure CPU-side shading cost under SwiftShader and say nothing direct about GPU frame rates.
- Renderer cost on medium (Explorer, from `renderer.info`):

  | Scene | Draw calls | Triangles |
  |---|---|---|
  | Futuristic capital | 266 | 457k |
  | Organic capital | 352 | 542k |
  | Forest | 338 | 244k |
  | Desert | 201 | 300k |

## Phase 5: districts in futuristic cities

Requested: "look at cities like Dubai… areas with skyscrapers, areas with mansions, areas with loads of shops… flyovers, highways, mosques, temples… the mansions should all look amazing and have some variety."

What makes a Gulf city read as varied is its zoning. There is a supertall downtown with one signature tower, a corridor of towers along the expressways, low old souk quarters of arcaded shophouses with wind towers, malls, villa districts of walled plots with pools and palms, and mosques and temples set among them. Futuristic cities now follow that pattern. The layout is deterministic per settlement, and every building records its district. Screenshots are in `docs/screenshots/districts/`.

- **Zoning** (`layout.ts`). The grid is split by ring and sector, with a random rotation per city:
  - downtown inside 40 % of the radius;
  - a villa sector in the outer ring;
  - a souk sector;
  - mixed towers and blocks elsewhere.

  Each capital or city gets one mall (in the souk), one mosque and one temple on whole blocks. Downtown plots are whole blocks. Its tallest buildings become supertalls, and the first one beside the central plaza is the city's signature tower: 230–260 m in a capital.
- **Supertalls** (five silhouettes, `City.tsx`), all with a lobby podium and a red aviation light:
  - a Y-plan needle that steps back seven times under a spire;
  - a tower twisting through 90°;
  - a curved sail with lit edges;
  - twin towers joined by a sky bridge;
  - an octagonal tower with a crown of lit fins.
- **Facade fix.** The window shader now measures floors from street level in futuristic cities. Before, every stacked tier of a set-back tower began with a shopfront band in mid-air.
- **Mansions** (five styles, `districts.ts`):
  - modern, with a cantilevered upper volume, floor-to-ceiling glazing, a timber or stone screen and a glass balustrade;
  - Mediterranean, with a tiled hip roof and wing, arched windows, shutters, a balustraded balcony, pots and a pergola;
  - Gulf courtyard house, with crenellated sand walls, a gold, white or turquoise dome, a slatted wind tower, an arched portal and carved doors behind wooden screens;
  - classical, with a portico of four or six columns under a pediment, lower wings and a tiered fountain;
  - glass pavilion, with a floating roof plane on slim columns, a stone core and a rooftop studio.

  Every plot has a lawn, a garden wall or clipped hedge, gate piers with lamps, a driveway with a parked car, a pool with deck, loungers and an umbrella, and palms (conifers on cold worlds). Wall, roof and dome colours, column counts and accents vary per house. At night the panes light up room by room, in warm or cool light, and the pools glow.
- **Souk.** Terraces of two or three shophouses with arcades, glowing shopfronts and coloured signs, goods set out on the pavement, arched upper windows behind wooden screens, crenellated parapets, wind towers on about half the roofs, awnings and lanterns.
- **Mall.** A stone-clad block with bands, a ribbed glass atrium dome, a glazed portal under a canopy, signage, and a plaza of palms in planters.
- **Mosque.** Courtyard walls with an arched gate, a prayer hall with arched windows, a great dome on a windowed drum, four corner domes, a tall arched iwan, two or four minarets with lit balconies and gold finials, an ablution fountain and palms.
- **Temple.** A stepped plinth, a pillared hall under a stepped roof, and a sanctum with a nine-course shikhara tower with ribbed buttresses, a cap, a gold finial and a saffron flag. Four corner shrines and a row of lamps surround it.
- **Boulevards.** Palms in planters line the wide avenues on warm worlds.

**Verification**
- Full unit suite: **88 / 88** in 14 files (the long simulation and retention tests included). The browser journey was not re-run after this phase.
- New tests in `tests/world3d.test.ts`:
  - large futuristic cities contain villas, a souk and a mosque, and each kind sits in its own district;
  - at most one mall, mosque and temple per city;
  - deterministic district geometry with more than 500 pieces in a capital;
  - a lit pool or fountain for every villa;
  - palms only on warm worlds;
  - every villa piece stays inside its plot;
  - all five villa styles occur across the universe;
  - other city styles are untouched.
- Screenshots (day, and night for villas, souk, mosque and skyline) are listed in the file names under `docs/screenshots/districts/`. The temple and skyline were checked from several angles. Supertalls can only be judged from a distance, so the skyline shots are the evidence for them.
- **Renderer cost.** A capital's districts add 2 095 instanced pieces in 49 shape-and-material groups (a city 1 644, a town 887). At medium in the futuristic capital (`renderer.info`, same seed and view as Phase 4):

  | Measure | Before districts | After |
  |---|---|---|
  | Draw calls per frame | 266 | 390 (505 before the district tiles were enlarged to 240 m) |
  | Triangles per frame | 457k | 579k |
  | Software frame time | about 0.70 s | about 1.07 s |

  The fps comparison against the baseline was not re-run after this phase.

## Phase 6: grander mansions, places of worship spread out, bigger cities

Requested: "The mansions should look much better… distribute the buildings, mosques and all much better… all the temples, mosques and other religious things are in one area… if they don't fit, make the city bigger."

**City size and distribution** (`layout.ts`, `terrain.ts`)
- **Bigger cities.** Futuristic cities are larger: capital radius 175 → 262 m, city 145 → 215, town 110 → 150, outpost 75 → 95. Their terrain grows from 720 m to 960 m across, with resolution scaled so detail per metre is unchanged, so the framing mountains still start beyond the city. The ring road sits 26 m outside the city, and its countryside ramps were shortened to fit.
- **Districts.** Two villa enclaves sit on opposite sides of the outer ring. There is a souk sector, downtown within 36 % of the radius, mixed blocks elsewhere, and pocket parks (four in a capital).
- **Worship sites and malls.** They are placed by farthest-point spreading: each new site goes to the allowed block farthest from everything already placed. The allowed districts are:
  - mosques: mixed, souk and villas;
  - temples: mixed, villas and souk;
  - the church: mixed and villas.

  A capital gets 4 mosques, 2 temples, 1 church and 2 malls. A city gets 3, 1, 1 and 1.
- **Reference capital (seed `vis-check-3`).** The plan in `docs/screenshots/districts/district-map.jpg` is drawn from the real layout:
  - mosques stand in all four quarters (two in villa enclaves, one in the souk);
  - one temple stands to the north and one to the north-east, and the church to the east;
  - the nearest two worship sites are 130 m apart.
- **Estates.** Villa estates occupy two neighbouring blocks with the street between them closed, never across the inner avenues that carry the expressways. Plots are about 60 × 24 m, with houses of 19–24 × 12–14 m and 9.5–12.5 m tall (up to three floors). Single-block villas remain where no pair fits.

**Mansions rebuilt** (`districts.ts`), six styles:
- **Common to every style.**
  - Framed windows on every face, with a mullion and transom and a projecting sill.
  - A stone plinth, flower beds and facade uplights.
  - Striped lawns and walls with coping, or clipped hedges.
  - Lamp piers along the frontage, gate piers with lamps or urns, iron gates.
  - A kerbed drive with lamp posts and one or two cars, and trees along the back wall.
- **Estates also have** a pool with a deck, loungers, an umbrella and a pool house, plus one of:
  - a tennis court with lines and a net;
  - a formal parterre of clipped hedges round a tiered fountain, with topiary cones and a flower bed;
  - a marble gazebo with a table.
- **The six styles:**
  - **Modern:** floor-to-ceiling glazing with mullions, a cantilevered upper floor with timber or stone fins, thin roof planes with lit soffits, a glass penthouse on three-floor houses, a stone feature wall and an entrance canopy.
  - **Mediterranean:** a hipped terracotta roof with eaves and a chimney, an arcaded loggia carrying a balustraded balcony, arched French doors, shuttered windows all round, a hipped wing, and bougainvillea climbing the corners.
  - **Courtyard palace:** U-shaped round a marble courtyard with arcades, a tiered fountain and palms. It has crenellations, a great dome on a windowed drum, two small domes, two slatted wind towers, wooden oriels and a crenellated arched gateway.
  - **Classical:** rustication, a string course, a cornice with a balustrade and urns, a cupola, and pedimented windows. A portico of four or six columns with bases and capitals stands on steps, and wings carry their own balustrades.
  - **Glass pavilion:** two glass volumes crossing at right angles under white roof plates with a lit soffit, a stone wall, a timber deck and a fire pit with lounge seats.
  - **Tropical** (new): timber-framed glass pavilions under deep hipped roofs, joined by a covered walk, with a lily pond, stepping stones and stone lanterns.
- **Night.** Windows light up room by room, pools glow, and lamps line the walls and drives.

**New buildings**
- **Church:** a buttressed nave with stained-glass lancets, an apse, a west tower with belfry openings, pinnacles and a tall slate spire with a cross, a rose window, and a churchyard with yews.
- **Pocket parks:** crossing paths, a tiered fountain, trees or palms, flower beds, benches and lamps.

**Verification**
- Full unit suite on the final code: **88 / 88** in 14 files (log: `logs/unit-tests-mansions.log`).
- Tests (`tests/world3d.test.ts`):
  - capitals have at least six worship sites, other big cities at least four;
  - no two are closer than two blocks (72 m);
  - they stand in at least two districts and at least three quarters of the city;
  - estates exist;
  - every villa has more than 80 pieces, all inside its plot;
  - churches and parks are built;
  - all six styles occur across the universe.
- Screenshots of every style (estates and single plots), the church, a park, mosques, the temple, the skyline, night estates and the plan map are in `docs/screenshots/districts/`.
- **Renderer cost** (futuristic capital, medium): 415 draw calls and 1.19M triangles per frame, against 390 and 579k before this phase. Software frame time stayed about 1.06 s.
- **Not done:** the browser journey and the fps comparison against the baseline were not re-run after this phase. Garden walls still have no colliders.

## Phase 7: real parks, neighbourhoods, better mansions, building photos

Requested:
- parks that look like parks, with swings, play equipment, picnics and different sizes;
- distribution "better but still not good enough";
- mansions that look better;
- a picture of each type of building on its own.

**Distribution** (`layout.ts`)
- **Neighbourhoods instead of pie slices.** Each futuristic city scatters 3–13 neighbourhood seeds outside the downtown core: villa enclaves, souks, mixed areas and, in capitals, a second skyline cluster out in the ring. Every block belongs to the nearest seed, with a deterministic jitter so the borders are irregular. The villa and souk districts therefore come in several patches of different sizes in different parts of the city.
- **Places of worship.** They are placed in one interleaved sequence (mosque, temple, mosque, church, …), each on the allowed block farthest from every landmark already placed.
  - In the reference capital (seed `vis-check-3`) that gives 6 mosques, 3 temples and 2 churches across all four quarters, mixed with each other.
  - The nearest two are 114 m apart.
  - The plan is at `docs/screenshots/buildings/district-map.jpg`.
- **Parks in three sizes.**

  | Park | Blocks | Approx. size | Capital | City | Town | Outpost |
  |---|---|---|---|---|---|---|
  | Central | 2 × 2 | 62 × 62 m | 1 | 1 | – | – |
  | Long | 2 × 1 | 62 × 26 m | 2 | 1 | 1 | – |
  | Pocket | 1 × 1 | 26 × 26 m | 3 | 2 | 2 | 1 |

  Streets inside a park are closed, there are no street lamps at the closed crossings, and highway pillars are kept out of parks and villa gardens.

**Parks** (`districts.ts`)
- **Every park:**
  - a lawn with meadow patches;
  - a winding path loop with entrances from each side;
  - benches and lamps along the path;
  - tree clusters (round trees, conifers, autumn trees, palms on warm worlds);
  - flower beds and a low hedge with gaps at the entrances.
- **Playgrounds** on a coloured safety surface behind a low fence:
  - swings on A-frames, a slide tower with a roof and ladder;
  - a seesaw, a roundabout, spring riders;
  - on larger ones, a climbing frame and a sandpit with a bucket.
- **Picnic areas** with picnic tables, blankets, hampers and a barbecue.
- **By size:**
  - pocket parks hold a playground or a picnic lawn;
  - long parks hold a playground, a picnic area and a café kiosk with umbrella tables;
  - the central park adds mounds, an irregular pond with reeds, lily pads, ducks and a footbridge, a basketball court or a five-a-side pitch, and a bandstand.

**Mansions**
- **Glass.** Glass is lighter, reflects the sky at grazing angles, and lights up room by room at night. Before, the glass houses read as dark slabs.
- **Estates.** Houses now stand at the back of the plot behind a gravel motor court with kerbs, lamps, cars drawn up at the sides, and a tiered fountain or topiary island.
- **Details:**
  - stone quoins on Mediterranean and classical houses;
  - chimneys and dormers;
  - a belvedere tower with an open arcade on Mediterranean houses;
  - a planted roof and a bronze band on modern houses;
  - a teak deck, timber screens and planters on tropical houses.

**Building photos.** A free photo camera (`commands.photo`) frames a single building, trying several angles and heights until the sight line clears other buildings, with the interface hidden. `docs/screenshots/buildings/` holds 39 photos, one per type:
- **Futuristic, mansions:** six styles, each as a single villa and as an estate (12 photos).
- **Futuristic, skyscrapers:** four supertall silhouettes (the twisted one did not appear in the reference capital; the "twin" shot shows the skyline from too far away to tell it apart), tower, block, slab.
- **Futuristic, other:** souk shophouse, mall, mosque, temple, church, and the three park sizes.
- **Organic:** six dome variants, the treehouse and the pod.
- **Frontier:** house, hall, silo, windmill.

**Verification.** Full unit suite **88 / 88** on this code (`logs/unit-tests-parks.log`). New checks:
- parks come in more than one size, including one over 2 500 m²;
- mosques are at most 60 % of the places of worship;
- villas and souks appear in several quarters of the city.

**Problems still visible in the photos**
- Organic domes read grey rather than cream in this light.
- A few shots still have a nearby tower or the highway deck in the foreground. The camera angle search only checks building footprints.

## Phase 8: a Premier League stadium and an NBA arena

Requested: "Make a basketball NBA sized stadium, make a football Premier League sized stadium, and make them extremely detailed and good looking."

**Placement** (`layout.ts`, `roadNetwork.ts`)
- **Which cities get them.** Capitals get both venues, cities get the arena. The capital radius grows from 262 m to 300 m so the districts keep their space.
- **Blocks.** The stadium reserves 5 × 4 blocks (170 × 134 m) and the arena 4 × 4 (134 × 134 m), with their inner streets closed. Neither may cross the two central boulevards or sit in the downtown core, and the two are kept apart.
- **Landmarks.** A landmark that would land on a venue is moved elsewhere. Before, it deleted the venue.
- **Expressways.** An expressway that cannot find a clear avenue is now left out rather than driven over a stadium roof. The first version had one crossing the pitch.
- **Checked across seeds.** In five seeds every capital has both venues and every city has an arena.

**Football stadium** (`venues.ts`)
- **Pitch and markings.**
  - A 105 × 68 m pitch with 18 mowing stripes and run-offs.
  - Every marking: touch and goal lines, halfway line, centre circle and spot, both penalty areas (40.3 × 16.5 m), goal areas, penalty spots and both Ds.
  - Goals with posts, crossbars and nets, and corner flags.
- **Pitchside.**
  - 22 players in two kits plus a referee and the ball.
  - Two dugouts with perspex roofs and team seats, technical areas, the players' tunnel and TV cameras.
  - A ring of LED advertising boards.
- **Stands.**
  - Four two-tier stands: a lower tier of 16 rows, a glazed and lit band of executive boxes, and an upper tier of 13 rows with an LED ribbon on its fascia.
  - Aisles cut through the rows, vomitories, and back walls.
  - Corner fills with giant screens above them.
- **Roof.** Cantilevered over every stand on back columns, with trusses, a translucent leading edge, floodlight strips and a lit sign on the main stand.
- **Outside.**
  - A glazed ground floor under tall alternating fins with a lit band in club colours.
  - Four glazed stair towers.
  - A main entrance canopy with turnstiles and a lit crest, and flags in the fan zone.

**NBA arena**
- **Court and baskets.**
  - A 28.65 × 15.24 m maple court on a team-colour apron.
  - All NBA markings: sidelines and baselines, halfway line, centre circle, painted keys (4.88 × 5.79 m), free-throw circles, restricted arcs, three-point arcs (7.24 m) and the straight corner sections.
  - Padded stanchions, glass backboards with red frames, rims, nets and shot clocks.
- **Courtside.** A lit scorer's table, team benches, two rows of courtside seats, and ten players with a ball.
- **Bowl.**
  - Three tiers of 14, 8 and 10 rows, each set back and raised, with angled corner sections.
  - Ribbon boards on the tier fronts.
  - A glazed, lit suite level.
- **Overhead.**
  - A centre-hung scoreboard with four large screens, LED rings and a lower ring of small screens.
  - Two catwalks with light rigs, and a dark ceiling with trusses.
- **Outside.**
  - A 40-segment glazed elliptical drum with metal panels, fins and a team-colour LED band, fully glazed over the main entrance.
  - A roof with a lit rim and a glass lantern.
  - An entrance canopy with a lit sign, a statue on a plinth, and banners round the building.

**Crowd and lighting**
- **Crowd shader.** A shader fills every seating row with fans: shoulders and heads seen from above, torsos and heads above the seat backs on the row fronts. About 10 % of seats are left empty. Clothing is muted and varied, with about a third of fans in club colours.
- **Night.** The pitch, the court and the crowd carry their own floodlight after dark.

**Verification**
- **Tests** (`tests/world3d.test.ts`):
  - every capital has a stadium and every capital and city an arena, at real sizes;
  - no street runs through a venue and no expressway pillar stands in one;
  - venues have more than 100 crowd rows;
  - the stadium has its D arcs and two nets;
  - the arena has two three-point arcs and its court.
- **Full unit suite:** **89 / 89** in 14 files on this code (`logs/unit-tests-venues.log`).
- **Photos** in `docs/screenshots/venues/`:
  - stadium: exterior, aerial, stands, goal, pitchside;
  - arena: exterior, entrance, interior, court, scoreboard;
  - night versions of the exteriors, the stands and the arena interior.
- **Cost.** In the futuristic capital at medium, draw calls went from 415 to 513 per frame. Triangles are 1.09M per frame. The stadium is 1 937 instanced pieces and the arena 1 437. Frame time was not measured cleanly: the run overlapped the test suite.
- **Not done:** the arena has a single collider for its whole footprint, so the player cannot walk inside; the interior photos use the free photo camera. The browser journey was not re-run.

**Follow-up: visible markings.** Requested: "make the game lines more visible, I can barely see them".
- **Cause.** The pitch lines sat 1 cm below the tops of the mowing-stripe boxes, so they were hidden. The court lines shared a height with the painted keys and flickered against them. Both sets were also thin (12 cm and 8 cm) and lit like the ground, so they faded in shade and with distance.
- **Fix.**
  - Every marking is now drawn in unshaded white paint, pushed in front of its surface.
  - Pitch lines are 30 cm wide at 18 cm height, above the stripes.
  - Court lines are 15 cm wide at 24.5 cm height, above the keys and centre disc.
  - Arcs (centre circles, the Ds, corner arcs, free-throw circles, restricted and three-point arcs) are built from short segments of the same width. Before, scaled ring geometry thinned out on the large circles.
  - The court gained hash marks along the keys.
- **Checks.**
  - Tests now assert that every pitch marking is above 0.16 m and every court marking above 0.23 m.
  - The stadium and court photos in `docs/screenshots/venues/` were re-shot.

**Follow-up: stadium roof.** Requested: "make the stadium roofs look better". Before, each stand had a flat grey slab with thin ribs, and the corners were open.
- **Panels.** The roof is now 6 m bays of alternating metal panels (two tones) and translucent strips, tilted to rise 4 m from the back to the leading edge.
- **Structure.** White trusses with top chords and posts sit over every second bay. Back columns carry a white box beam.
- **Leading edge.** A deep white fascia carries an LED band in club colours (white on the main stand, which also has a lit sign), a row of floodlights every 3 m beneath it, and a catwalk.
- **Corners.** Corner roofs close the gaps, with diagonal fascias and LED bands joining the stand edges. The giant screens now hang under the corner roofs from pylons.
- **Masts.** Four masts rise from the stair towers. Each has red beacons, four stay cables to the nearest points of the leading edges, and a back-stay to the ground.
- **Photos.** `docs/screenshots/venues/stadium-roof.jpg` and `stadium-roof-night.jpg` are new; the stadium exterior, aerial and stands photos were re-shot.

**Follow-up: arena exterior.** Requested: "make the arena look better too". Before, it was a plain drum of identical panels with a flat roof disc and a small canopy.
- **Concourse.** A glazed concourse ring at street level, 9 m high with mullions, sits under a continuous canopy ring with a lit soffit. Both are built as rings of segments, because a solid disc would cut across the bowl inside.
- **Upper drum.** It is set back behind 48 leaning white and silver fins that cross in an X pattern over dark glass.
- **LED ribbon.** A 72-segment media ribbon runs round the drum in team colour, second colour and white.
- **Roof.** A white rim with a team-colour band, four stepped rings with 24 radial ribs, and a glass lantern with mullions, a white cap and a lit ring.
- **Ceiling.** Inside, the ceiling gained radial trusses. It is sized to the drum, so it no longer pokes out of the walls.
- **Entrance.** A projecting glass atrium, 30 m wide and 17 m high with a mullion grid, carries a framed video wall (team-colour screen with lit name bands). In front are a 40 m canopy on slender columns with a lit soffit, broad steps, planters with trees, bollards, a gold statue on a plinth, and banners round the building.
- **Fit.** The drum still clears the bowl: the outer rows reach about 57.4 m from the centre and the drum is 59.5 m.
- **Photos.** The arena exterior, roof, entrance, interior and court, plus night exterior and roof, are in `docs/screenshots/venues/`.

**Follow-up: interiors.** Requested: "make the interior better and way more amazing for both of them".

**Stadium**
- **Colour zones.** The main stand is dark. The home end and the far side are in club colours. The visitors fill the lower tier of the far end in their own colours.
- **Home end.** A card mosaic (tifo) in club colours and white, with a gold emblem, lies across the whole upper tier on the rake of the seats.
- **Banners.** Banners hang from the other upper-tier fronts, in club colours at the far side and in the visitors' colours at the away end.
- **Directors' box.** A glazed, lit box projects from the centre of the main stand.
- **On the pitch edge.**
  - An inflatable players' tunnel in club colours.
  - Photographers with cameras behind both goals.
  - Ball kids at the corners.
  - Six substitutes in bibs warming up along the far touchline.
- **Roof edge.** Goal-line cameras sit under the roof edge, aimed at each goal.
- **Floodlight beams.** Additive haze cones from the floodlights. They fade in after dark only, because by day they read as solid cones.

**Arena**
- **Court edge.** LED boards run along both sidelines (broken at the scorer's table) and behind both baselines.
- **Centre court.** A logo: a gold ring round a white and second-colour disc.
- **Apron.** Sponsor panels painted on the apron.
- **People and cameras.** Eight dancers with pom-poms on the baselines, and four broadcast cameras on posts at the court corners.
- **Banners.** Six championship banners (team colour, gold band, white) and four retired-number banners hang in the rafters above the club level at one end.
- **Light beams.** Four light beams fall from the rigs onto the court. They are always on, since the arena is indoors.
- **Tunnels.** Tunnel mouths at the four corners of the lower bowl, with lit signs.
- **Scoreboard.** A lit halo in the second colour under the scoreboard.

**Checks**
- The court sponsor panels sit above the apron surface. The tests were adjusted to require paint above the apron (0.18 m) everywhere and above the keys (0.23 m) for the court markings.
- Photos re-shot in `docs/screenshots/venues/`: stadium stands (day and night), pitchside, home end, goal; arena interior (day and night), court, scoreboard.

**Follow-up: seats and light beams.** Requested: "make the arena seats more realistic, and the beams of light look weird".

**Seats**
- **Arena seat scheme.** The lower bowl and upper deck use a deep shade of the team colour, and the club level is black leather.
- **Clothing.** Fans dress like a real crowd: mostly black, navy, grey and white, about a third in team jerseys, the rest in muted colours. Before, every fan had a saturated rainbow shirt.
- **Seen from above.** Each occupied seat shows shoulders and a head, with skin or hair showing.
- **Row fronts.** Seat backs with armrest gaps and a lit top edge, with torsos and heads above them.
- **Hash fix.** The hash that picks a person now uses the same 0.8 m cells as the drawing, so a person never changes colour halfway across.
- **Distance.** Far away, the per-seat detail fades to the crowd's average tone, so distant stands read as a dense crowd instead of shimmering noise.
- **Night glow.** The crowd's night glow was cut by half.

**Light beams**
- The beams were solid cones with a cap and hard edges.
- They are now open cones in an additive shader, brightest along the axis and near the lamp, fading to nothing at the silhouette and towards the floor.
- This applies to both the arena (always on) and the stadium (after dark only).

**Photos.** Re-shot in `docs/screenshots/venues/`: arena interior (day and night), court and scoreboard, and the stadium stands (day and night).

## Limitations and unfinished items

- **Frame-rate targets unproven** (55 fps at 5× in Universe; 60 fps with ≥ 150 figures on medium): no GPU in this environment. Measured relative to the baseline under software rendering, the current build is 2–3× slower at medium (see Phase 4).
- **E2E screenshots** come from different random universes in each run, so the baseline/after pairs compare screens, not identical frames. A few after-captures predate the last two UI fixes (label overlap and follow-chip placement), as noted in `VISUAL_DIFF.md`.
- **The system view's outer orbits** still pass under the side panel (unchanged from baseline).
- **The worker sends a full-world snapshot once at start**, and history whenever maintenance changes it. Very large worlds would want structured-clone transfer of chunks.
- **Dialogue** is still template text built from real state. The provider interface is ready for an LLM, but none is included (no paid APIs).
- **The `index` chunk grew to 442 kB** (postprocessing). Splitting post-processing into a lazy chunk was not done.
- **Soak memory figures include fake-indexeddb's in-memory store**, which holds every saved record in the same Node heap, so they overstate what the simulation itself uses.
- **GitHub push** fails with 403: the Claude GitHub App has no write access to `ashjain272-creator/3D-world`. All commits are local on the branch.

## Phase 9: a Dubai-style coastal corridor

The research behind this phase is in `reports/Dubai urban layout patterns.md`, which sets out 45 generator rules. The futuristic capital is no longer laid out as rings around a centre. It is a corridor along the coast, built in bands parallel to the sea at -z:

- **Sea and beach:** a carved coastline, a deep-teal sea plane, public and resort beaches, and a coastal road.
- **Old town:** at the mouth of a winding creek, with courtyard houses, souks, abra piers and dense small mosques.
- **Spine:** the main avenue, with a 3-lane elevated express road and a metro viaduct carrying 4 stations and footbridges. Malls sit on it.
- **Downtown:** a ring road around a lake with fountains, the signature supertall, a mall and corner towers.
- **Further along the coast:** a canal loop lined with towers and park strips, then the Marina (a canal of supertalls), JBR-style slabs on a podium and JLT-style tower clusters around lakes.
- **Inland:** an arterial road with a second express road, gated villa estates (loop roads around golf, or lanes around a lake), the stadium and arena, and two worship compounds (church and temple) placed apart from each other.
- **Mosques:** Friday mosques are spread across the city, and small mosques are placed by catchment (one per 95 m, 65 m in the old town).

Capital radius is 340 m (the terrain is 1.2 km). Fog was lengthened so the whole corridor reads from the air.

Screenshots are in `docs/screenshots/corridor/`. The corridor test in `tests/world3d.test.ts` checks:

- the bands are in order and no building stands in the sea;
- the creek and canal reach the sea;
- every mosque catchment is covered;
- there are 2 compounds, the estates exist and the parks come in varied sizes;
- the express roads and ramps are in place.

## Phase 10: a bigger capital and a real road hierarchy

**Size.** The futuristic capital's radius goes from 340 m to 520 m, so it is about 1.04 km across (a city is 380 m). The terrain grows to 1.64 km. A capital now holds about 690 buildings, up from about 250. Fog was pushed back so the whole corridor reads from the air.

**Roads**, from widest to narrowest:
- **Boulevards:** the spine (16 m), the arterial (14 m) and the coastal road (12 m).
- **Collector roads (11 m):** every fourth grid line.
- **Local streets (7 m):** the grid lines between collectors.
- **Old-town lanes (6 m).**

In villa quarters there are no through cross-streets between collectors, only lanes, so traffic stays on the collectors as it does in Dubai's residential superblocks.

**Roundabouts** go where wide roads meet, away from the spine, the coastal road and Downtown, and at least 140 m apart. Each has an asphalt circle, a white give-way ring, a kerbed planted island and a fountain, palms or a tree. There are no traffic lights, zebra crossings or kerb furniture on them.

**Expressways** no longer stop in the fields. Past their ramps they carry on at ground level to the edge of the map.

**Downtown** had become an empty plaza at the new size. It now has towers on both sides of the ring boulevard, around a smaller lake.

**Fix:** the three towers of each JLT-style cluster overlapped one another. They are now 9 m towers set 8 m from the cluster centre.

**Tests:** a new test checks that no two buildings in a futuristic city overlap. It also checks that the capital is at least 500 m in radius and that every roundabout sits on a 4-way crossing.

Screenshots and the plan map are in `docs/screenshots/corridor/`.

## Phase 11: flagship malls

Both malls are rebuilt in the style of Dubai's waterfront malls such as Marina Mall. The old ones were plain boxes with a dome.

**Sites**
- **Spine mall:** the flagship. It takes three by two blocks facing the spine (98 × 41 m) and is set back to leave room for a forecourt.
- **Downtown mall:** 46 × 34 m, facing the lake.
- **Expressway:** the connector road now keeps clear of malls as well as venues.

**Building**
- **Main body:** two levels clad in cream stone with vertical fins. Glazed shopfronts with lit shop signs run along the ground floor, and LED billboards hang on the upper level.
- **Roof:** a ribbed glass barrel-vault atrium runs the full length of the mall. Around it sit skylights and rooftop plant.
- **Anchor stores (flagship only):** dark-glass blocks at both ends, each with a big lit logo.
- **Entrance rotunda:** a glass drum taller than the mall, with steel fins, a ring canopy on columns lit underneath, and a lattice glass dome with a spire. The mall's name is lit on the drum. Inside are gallery rings, escalators and a chandelier.
- **Observation tower (flagship only):** a slender shaft with lit rings, a glazed viewing pod and a spire.

**Forecourt (flagship)**
- a drop-off lane with taxis
- a row of flagpoles
- two show-fountain basins with jets and underwater light
- palms in planters, benches, and planted side walks

**Tests:** malls must face the spine (front edge within 40 m of it) or sit in Downtown. Downtown ring towers keep clear of the mall.

Screenshots are in `docs/screenshots/mall/`.

## Phase 12: walkable malls

You can now walk into both malls, all the way through.

**Route inside:** you enter through the rotunda's open doorway, cross the rotunda, and go through a passage at its back into a concourse that runs the full length of the mall under the glass barrel vault.

**The concourse**
- **Floor:** marble with inlaid bands and gold strips.
- **Shops:** shopfronts on both levels and both sides, with goods lit behind the glass, lit fascia signs and stone pilasters.
- **Galleries:** an upper gallery along each side, with a glass balustrade and lit underside, and footbridges across the void between them.
- **Escalators:** crossing pairs, built as flights of treads between glass panels with lit handrails.
- **Centre:** kiosks, planters with trees and benches, with pendant lamps and banners hanging from the vault.
- **Ends:** on the flagship, the anchor stores' shopfronts close the concourse. The Downtown mall has glass end walls.

**The rotunda chandelier** is now a gilt crown with three rings of crystal drops on fine cables.

**Colliders** follow the new shell. A test walks from the rotunda centre through the passage and along the whole concourse without hitting anything. It also checks that the shopping wings, the back block and the concourse ends are solid.

## Phase 13: the international airport

The futuristic capital now has an airport inland, behind the city. Its flattened rectangle is 1.54 km × 0.355 km. Terrain gets an optional list of flat rectangles, and the map grows to fit them: 2.16 km for the capital. No vegetation, rocks or grass are placed on the airfield, which is shaded as mown grass, or as pale ground on frozen worlds.

**Layout, from the city outwards**
- **Landside:** car parks, the gateway sign, the kerb road, the forecourt, the terminal, and glazed link bridges to the concourse.
- **Airside:** the apron, the parallel taxiway, then the 1.3 km × 45 m runway.
- **Plan:** `airportPlan()` in `layout.ts` holds the whole plan. The builder and the colliders both read it.

**Access road**
- An elevated expressway leaves the inland expressway along a street line. The line is chosen so that only houses stand under the deck.
- The deck climbs to clear the outer band, comes down to the ground beyond the city and ends on the terminal kerb road.
- No roundabout is placed on the access line.

**Runway**
- Asphalt with shoulders and darker rubbered touchdown zones; blast pads with yellow chevrons.
- Edge lines and centreline dashes, threshold piano keys, and seven-segment "09"/"27" designators.
- Aiming points and touchdown-zone bars.
- Lights: white edge lights, centreline lights, green threshold bars and red end bars.
- An approach light system out to 300 m with a crossbar, PAPI units, and windsocks.

**Taxiways and apron**
- **Taxiways:** a yellow centreline and blue edge lights; square links at the runway ends and two 30° rapid exits; holding-position markings with lit signs; apron links.
- **Apron:** concrete slabs with joints; each stand has a lead-in line, stop bar, red equipment lines and a stand number.
- **Floodlights:** masts whose light pools on the stands after dark.

**Buildings**
- **Terminal:** curtain-wall glazing, and a faceted vaulted roof with a skylight ridge and deep overhangs. Tree columns carry the overhang over the kerb. Glazed end walls, a departures sign, entrance doors, a row of flags, a taxi rank and buses.
- **Concourse:** about 500 m long under a ribbed glass vault, with rounded glass ends and lit gate numbers.
- **Control tower:** 88 m, with a tapering shaft, four fins, lit rings, a glazed cab, a radome and beacons.
- **Support buildings:**
  - two hangars with curved roofs and open, lit doors, each with an airliner inside;
  - a cargo terminal with docks, containers, trucks and a freighter;
  - a fire station with two crash tenders;
  - a fuel farm of four tanks with spiral stairs in a bund;
  - a radar mast;
  - car parks with three decks of parked cars.
- **Fence:** posts and mesh around the airside.

**Aircraft**
- **Types:** narrow-body twin, wide-body twin and a four-engined double-deck jet, in seven liveries.
- **Built from:**
  - a fuselage with nose and tail cones and a belly fairing; cheatline, windows (two decks on the four-engined jet) and cockpit glazing; doors;
  - swept, tapered wing panels (new `wingR`/`wingL` planform shapes) with dihedral, winglets and flap-track fairings;
  - engines with intake lips, fan faces, spinners and exhausts, on pylons;
  - a swept tailplane and a swept fin (new `fin` shape) with the airline's emblem and a dorsal fillet;
  - navigation lights, beacons and strobes; gear with wheel bogies; antennas and an APU exhaust.
- **At the stands:** eight aircraft at the concourse with jet bridges (rotunda, glazed tunnel, drive column). Around each are a pushback tug, cones, a belt loader with a baggage-cart train and a ground power unit; wide-bodies also get a catering truck with its box raised and a fuel truck.
- **Elsewhere:** one aircraft taxiing and one holding short of the runway.

**Flights:** two aircraft fly, both in the same direction. One makes a 3° approach, flares, touches down and rolls out. The other rolls, rotates and climbs out.

**Fix:** with the larger map, `Math.max(...heights)` exceeded the call-argument limit and crashed the view. It is now a loop.

**Tests:** the airport test checks:
- the order of the bands;
- that everything lies inside the flattened rectangle;
- the stand spacing;
- that the terrain is flat under the runway, apron and terminal;
- that the access road reaches the kerb at ground level, and nothing under its deck reaches it;
- that no city building or tree stands on the airfield;
- that the flights stay within the runway's length while on the ground.

Screenshots are in `docs/screenshots/airport/`.

## Phase 14: walk-in terminal, retracting gear, dry ground, and the airport's cost

**Walk-in terminal and concourse**
- **Walls:** the curtain walls are now thin glass panes with doorways at the kerb (nine entrance doors). The walls facing each other open onto two glazed link corridors at ground level, and the corridors open into the concourse. Colliders follow the walls (`airportColliders`).
- **Check-in hall:**
  - a marble floor with bands and a lit ceiling grid under the roof;
  - interior tree columns and clerestory glazing up to the roof shell;
  - four check-in islands, each with twelve desks around a baggage belt, a two-sided backlit sign band and queue lines of posts and belts;
  - departure boards, two cafés with tables and stools, security arches and scanner tunnels at the links, benches and planters.
- **Concourse:** travelators with glass balustrades, rows of seats at every gate facing the apron, gate desks with lit signs, duty-free islands, and a lit ceiling under the vault.

**Gear:** each flying aircraft is built twice, gear down and gear stowed with the doors closed. `flightPose` reports when the gear is down: always while landing, and on take-off until about five seconds after lift-off. A screenshot hook (`sceneDebug.flightTime`) fixes the flight clock for photographs.

**Dry ground:** within 500 m of an airfield, the terrain stays above the water table, so no lake opens beside the runway. Open water now appears only past the map's edge, as at every edge on that world.

**Map size:** the margin beyond the airfield grew to 330 m, so mountains frame the runway. The terrain grid is capped at 352 cells a side, so the larger map does not double the terrain's triangles.

**Airfield lights:** the hundreds of lamps and posts use eight-sided prisms instead of 18-sided cylinders and spheres.

**Cost**

Medium quality, headless software renderer, same three views. Before means the build just before the airport (`ad52a33`); after means this build.

| view | before: fps / draw calls / triangles | after: fps / draw calls / triangles |
|---|---|---|
| street in the city | 0.97 / 357 / 1.50 M | 0.86 / 431 / 1.81 M |
| city from the air | 0.74 / 821 / 1.98 M | 0.68 / 864 / 2.25 M |
| looking at the airport | 1.07 / 327 / 1.45 M | 0.84 / 440 / 1.78 M |

- **Before these optimisations:** the airport added 0.6 M triangles.
- **Now:** it adds about 0.3 M, which costs 8–11% frame time in city views and 21% when looking straight at the airfield.
- **Caveat:** the software renderer is CPU-bound, so the absolute fps says nothing about a GPU.

**Tests:** the airport test now also:
- walks from the kerb through a door, across the hall, down a link and along the concourse;
- checks that the walls stand between the doors;
- checks that the ground stays above water 450 m around the airfield;
- checks that the departing aircraft stows its gear once climbing, and the arriving one has it down.

## Phase 15: a larger, more detailed terminal and concourse

**Sizes**
- **Terminal:** from 240 × 46 × 17 m to 340 × 64 × 22 m.
- **Concourse:** from 500 × 20 × 12 m to 560 × 28 × 15 m, with up to twelve stands.
- **Airside:** the apron, taxiway and runway moved 28 m further out to make room. The flattened rectangle now runs to R + 375.
- **Links:** three glazed corridors (one in the middle).
- **Doors:** thirteen entrance doors.

**Terminal**
- **Roof:** a 55 m great hall in the middle, under its own vault rising 22 m, with white ribs and a skylight ridge. The two wing vaults rise 10 m. Glazed gables fill where the hall rises above the wings, with clerestories over the walls and glazed end walls. The roof edges carry lit fascias, and plant stands on the wings.
- **Landside face:**
  - white fins every 6 m and sun louvres across the upper storey;
  - over the great hall, a portal: two lit pylons and a lintel carrying the airport's name;
  - a gilt diamond lattice screen, and a cantilevered, lit canopy on columns;
  - a reflecting pool with jets on the forecourt.
- **Inside:**
  - four check-in islands, placed by the plan;
  - departures mezzanines along both wings: slabs on columns with glass balustrades, lit shopfronts, and escalator pairs up from the hall;
  - in the great hall: an indoor garden of trees round a fountain, a round information desk, departure screens, hanging boards, and a sculpture of three gilt rings in the vault.

**Concourse**
- A taller vault and a domed hub over the middle where the central link arrives: a glazed drum with steel fins, a gilt crown, a lattice-ringed dome, a spire and a lit ring.
- Lit airline names along the airside face, and larger gate signs.

**Walking:** the garden and the information desk block the walker. The walk-through test still passes, from the kerb through a door, across the hall, down a link and along the concourse.

## Phase 16: a living, broken-up city with an island, a theme park, desert life and a height-aware draw distance

**Things that move** (`movers.ts`). A mover is a set of pieces with a pose that is a pure function of time, so tests and screenshots can ask where anything is at any moment.
- **Metro:** trains on two tracks shuttle between all four stations, easing in and waiting at each.
- **Creek and canals:** water taxis cross between their piers, dhows work up and down the creek, and yachts cruise out of the marina to sea and back.
- **Island:** a monorail shuttles out to the island's hotel, and boats circle the island's lagoon.
- **Theme park:** coaster cars ride the track, including round a vertical loop. The wheel turns, the drop tower climbs and falls, the carousel spins, and rings drift round the lazy river.
- **Desert:** camels run laps and buggies bounce over the dunes.

**The palm island** (`palm.ts`), off the coast between the creek and the marina mouths, on raised terrain strips.
- **Trunk:** apartment slabs along a boulevard, with the monorail in the median.
- **Fronds:** twelve fronds of beach villas, full mansions with plots facing each frond's road, plus mosques placed by catchment. Each frond has private beaches and a thatched beach club at its tip.
- **Crescent:** a breakwater with resort hotels and a rock-armoured outer edge. At the apex stands a grand hotel: twin towers joined by a bridge over a great gilt arch.
- **Access:** a causeway from the coastal road.
- **Terrain:** the ground stays level a few metres inside the drawn sand and drops steeply below sea level, so the channels between fronds stay clean.

**The theme and water park** (`themepark.ts`): a venue in the outer band, open behind a themed gate.
- **Rides:** a looping coaster with a lift hill, drop and camelbacks; an observation wheel; a drop tower; a carousel; food stalls.
- **Water park:** a wave pool with a beach, a lazy river, a slide tower with three spiral flumes and a speed slide, a splash pad and cabanas.

**The desert edge** (`desert.ts`, desert and wasteland worlds only).
- **Safari camp:** Bedouin tents round a majlis and fire pit, an oasis of date palms, couched camels and 4x4s.
- **Camel track:** a racing oval with a grandstand and royal box. The camp and the track stand on graded ground the terrain levels for them, between the two expressways that leave the city.
- **Dunes:** a buggy course over the open dunes.

**Breaking the grid**
- **Diagonal avenue:** the longest clear line from a fan of starts and angles out from Downtown.
- **Curved boulevard:** an arc round Downtown.
- **Both:** palm-lined planted medians and lamp posts. They clear ordinary buildings, drop lake-tower podiums in their way, and stop short of mosques, venues, malls, supertalls, estates and compounds.
- **Mixed districts:** some side streets between neighbouring blocks are dropped, never a collector and at most one per crossing, so blocks come in varied sizes.

**Height-aware draw distance** (`lod.tsx`)
- **Shared scale:** `drawDistance.t` follows the camera's height above the ground, eased over about half a second. Every tiled instance level draws to `maxDist × (groundScale … 1.15)`.
- **On foot:** small props keep 40%, district details 50%, building details 50%, near buildings 60%, and the skyline (the far building level and tall district pieces) 85%.
- **From high up:** everything draws in full.
- **Fog, movers and cars:** the fog closes in on foot. Movers cull with distance. Highway cars beyond the reach are packed out of the draw count.
- **Low detail far away:** rounded district shapes (spheres, cylinders, cones, domes, rings, rods, palms) switch to low-detail stand-ins beyond 150 m. Lamps always use them.

**Cost** (medium quality, headless software renderer; before is the previous commit):

| view | before: fps / draw calls / triangles | after: fps / draw calls / triangles |
|---|---|---|
| street | 0.82 / 672 / 2.11 M | 0.78 / 588 / 1.70 M |
| walking the spine | 0.65 / 797 / 2.48 M | 0.83 / 641 / 1.72 M |
| walking Downtown | 0.81 / 744 / 2.20 M | 0.89 / 615 / 1.65 M |
| city from the air | 0.65 / 1052 / 2.41 M | 0.79 / 733 / 1.49 M |
| airport from the air | 0.76 / 663 / 2.10 M | 0.89 / 614 / 1.68 M |

**Tests** cover:
- trains staying on the viaduct and stopping at every station, and boats staying on water;
- the island's fronds inside the crescent and apart, its buildings on its land, level ground under them, and the monorail reaching the hotel;
- the theme park's rides staying inside its walls, a car going over the loop, and the gate being open;
- the desert sites being out of the city, on graded ground and clear of roads, with camels and buggies on the ground, and none of it on wet worlds;
- the avenues being clear of buildings and podiums, and at least one of them not running along the grid.

## Phase 17: the palm becomes one royal palace estate

The villas, apartment slabs, crescent hotels, monorail and grand hotel are gone from the palm. The whole island is now one estate (`palace.ts`, `palm.ts`).

**The palace** stands on a raised terrace 168 m across, mid-trunk.
- **Terrace:** a marble terrace with a gilt band, balustrades and lamp urns. A grand staircase rises between gilded fountain urns.
- **Wings:** four wings, 96 × 120 m and three storeys, round a courtyard.
  - **Outer facades:** bays of arched windows with carved arch hoods, pilasters with gilt capitals, first-floor balconies with balustrades, gilt string courses, a cornice on brackets with a lit groove, and stepped merlons.
  - **Courtyard facades:** an open arcade of pointed arches on marble columns, with lanterns.
- **Entrance portal:** a 38 m portal with a deep pointed iwan framed in gold, tiers of gilded muqarnas, an alfiz frame with a lit inscription band, carved doors standing open, and a fanlight. Two 76 m minarets flank it.
- **Corner towers:** four octagonal towers 44 m high, with gilt bands, two balcony galleries, arched windows on every face, and golden domes.
- **Great hall:** at the back of the courtyard, a windowed base under a crenellated parapet carries an octagonal drum with sixteen lit windows. On it sits a ribbed golden dome 22 m high, with a windowed lantern and a finial of stacked spheres and a crescent ring, and four satellite domes.
- **Roofs:** golden and white domes along the wings.
- **Courtyard:** a long reflecting pool of paired jets lit from below, a tiered fountain, and four parterres of lawn, hedge borders and flower stars.
- **Around the palace:**
  - a forecourt with a great two-tier gilded fountain ringed by jets, a crescent of flags, guard pavilions, lamps and palms;
  - garden rows beside the terrace and a pool behind it.
- **Night:** the walls are floodlit (a new `lit` finish that glows warm after dark), with light washing up the facades, towers, portal and dome.

**The estate around it**
- **Trunk:**
  - **Gatehouse:** two domed towers with a gilt arch.
  - **Ceremonial avenue:** a central channel of jets, lawns, palms, lamps and flags.
  - **Royal gardens:** run behind the palace to a domed rotunda at the tip.
- **Fronds:** formal gardens with a water channel of jets, paths, hedges, rows of trees and flower beds. Each frond has two domed pavilions and, at its tip, a guest palace with turrets, a dome, a pool, a jetty and a yacht.
- **Crescent:** a crenellated sea wall with domed watchtowers. At its apex stands a sea pavilion: an octagonal arcaded hall under a great golden dome, with four towers and jetties for the royal yachts. Boats still cruise the lagoon.

**Walking:** the courtyard can be walked into through the portal. The palace wings, towers and great hall are solid.

**Test:** the palace test checks:
- that no other buildings stand on the island;
- that the palace and forecourt stand on level land;
- that there is a clear walk from the forecourt through the portal into the courtyard, while the wings are solid;
- that the palace has more than 3,000 pieces, with at least ten golden domes.

## Phase 18: walk into the palace; gold that glows at night; finer detail

**Fixes from Phase 17**
- **Gold at night:** gold leaf now glows warm gold after dark (brighter gold emissive, rising with nightfall). This applies everywhere gold is used: palace domes and gilding, mosques, finials.
- **Walking in:** the terrace was drawn 3 m above the ground but the walker stayed at ground level, so stepping in put the eye inside the marble. The terrace, its grand staircase and the throne dais are now walkable surfaces, like highway decks (`palaceSurface`). The terrace edge is a wall from the ground and holds you from above; it is open at the staircase (`palaceTerraceColliders`).
- **Rooms:** the great hall and the side wings are now hollow, and their doors line up with the colliders through shared measurements (`PALACE`, `palaceHallZ`, `palaceGalleryDoors` in `layout.ts`).
- **Towers:** still solid. There is no stair or lift system, so you cannot climb them.

**Throne room (great hall)**
- **Door:** a 5.2 × 9 m arched door from the courtyard, with a gilt arch, jambs and alfiz, tiled corners, a lit inscription band, and carved doors standing open inside.
- **Floor:** pale marble with a lapis ring, an eight-pointed gilt star and a medallion, and a crimson runner edged in gold.
- **Colonnade:** a ring of sixteen marble columns with gilt bases, bands and capitals, carrying arches and an entablature. A lamp hangs in each arch.
- **Walls:** a turquoise tile dado with a gold rail, gilt string courses, a gilt cornice, and inner faces for every window.
- **Throne:**
  - a three-tier marble dais with gilt edges, the runner climbing it;
  - a gilded throne with crimson cushions, arms, a tall arched back and finials, under a gilt canopy on four columns with drapes;
  - a lapis niche framed in gold behind it, and braziers either side;
  - crimson benches with gold cushions along the side walls.
- **Dome from inside:**
  - the roof opens in an octagon under the drum;
  - the drum's eight windows glow;
  - a gilt ledge rings the foot of the dome;
  - the dome is painted lapis, with sixteen gold ribs, fifty-four stars and a glowing oculus;
  - a great three-tier chandelier hangs 47 m from the crown.

**Reception galleries (side wings)**
- **Shape:** each side wing's ground floor is a gallery 84 m long and 15 m wide. Seven arched doors open into it from the courtyard arcade.
- **Floor:** bays of two marbles with gilt joints, and a crimson runner.
- **Columns and ceiling:**
  - two rows of marble columns, arched along each row and across the gallery;
  - a coffered ceiling of gilt beams and lapis panels with gilt rosettes;
  - seven chandeliers.
- **Furnishings:**
  - majlis groups between the windows: a rug, a sofa, chairs, a low table with a brass coffee pot, and a lantern;
  - potted plants by the courtyard windows;
  - a tile dado.

**Exterior detail**
- **Facades:**
  - a turquoise tile frieze with gilt lozenges and white stars under every cornice;
  - carved surrounds on the upper windows: jambs, a hood following the arch, and a gilt keystone;
  - keystones, jambs and corbelled sills on the ground windows;
  - stepped corbels under the balconies;
  - a rusticated plinth.
- **Towers:** a tile band with lozenges, a rusticated base, and gilt ribs on their domes. Satellite domes have ribs too.
- **Portal:** tiled spandrels with gilt lozenges between the arch and the alfiz, and a tiled dado with gilt niches lining the iwan.
- **Great hall exterior:** carved hoods and keystones on its windows, a tile frieze, and a drum rebuilt with flat faces, stone pilasters and gilt window hoods.
- **Courtyard and terrace:**
  - citrus trees in gilt-rimmed marble planters lining the pool;
  - lantern posts along the arcades;
  - gilt star inlays in the paving;
  - urns of flowers and lamps along the terrace balustrade.

**Rendering**
- **New finishes:**
  - `ceiling`: painted interior, double-sided;
  - `hallMarble`: interior marble;
  - `rug`: interior carpets and cushions;
  - `lamp`: indoor lights.
  - The first three glow in each piece's own colour, so a lapis dome reads lapis in a room the sun never reaches. They brighten after dark, so interiors stay readable at night.
- **New shape:** `octTube`, an open octagonal shell. The drum and the gold ring above it had been closed solids whose bottom faces hid the dome from the hall.
- **Lamps:** indoor lamps use a medium-detail sphere and cone close by and the simple shape farther away. Streetlights keep their simple shape.

**Cost** (triangles, previous commit → now; headless software renderer, so fps is not meaningful):

| View | Before | Now | Change |
|---|---|---|---|
| Street | 1.50M | 1.50M | none |
| Spine | 1.54M | 1.55M | +0.7% |
| Downtown | 1.48M | 1.49M | +0.9% |
| City aerial | 1.64M | 1.66M | +0.9% |
| Airport aerial | 1.71M | 1.71M | none |
| Palace aerial | 1.59M | 1.67M | +5% |
| Palace courtyard | 1.37M | 1.67M | +21% |
| Throne room | 1.35M | 1.62M | +20% |

Draw calls rise from 268 to 334 at the courtyard and from 266 to 305 in the hall; elsewhere they are within four.

**Tests:** the palace test now also checks:
- a clear walk from the courtyard through the hall door to the dais, while the hall walls hold;
- in each wing, a clear walk through an arcade door into the gallery and its full length, while the courtyard wall between doors and the outer wall hold;
- climbing the grand staircase step by step (no step over 0.6 m, never dropping) to terrace height;
- standing on the top tier of the dais;
- the terrace edge as a wall from the ground but not from the terrace top, with the staircase open.

Screenshots: `docs/screenshots/palace/` (pal-halldoor, pal-hall, pal-domein, pal-domeup, pal-throne, pal-gallery, pal-detail, pal-towerd, pal-nightdome, pal-nighthall, pal-nightgal).

## Demo (not part of the game): scale-model style

A standalone page, `model-demo.html` (page code in `src/demo/modelDemo.ts`, builders in `src/model/`, shared with the game), tries out the look of a developer's sales model before anything in the game changes. The game uses the builders, not the page.

- **The block:** four towers behind a podium arcade, a pool deck, seven terraced mid-rise blocks, about 560 trees, paths with bollard lights, and a boulevard with a planted median, street lamps and cars.
- **Towers:**
  - a cross-shaped plan;
  - a crisp white slab edge on every floor;
  - individually lit windows (86% lit, warm amber tones) in white frames;
  - glass-railed balconies across the long faces;
  - full-height white fins and charcoal accent strips;
  - a double-height lit lobby with a canopy;
  - a crown with a lit groove, a set-back penthouse and a pergola.
- **Mid-rise blocks:** projecting terrace slabs with glass railings, set-back lit window walls, charcoal unit frames, solid white ends, and a set-back top floor with a pergola.
- **Look:**
  - matte white board;
  - foam-ball trees;
  - ambient occlusion;
  - soft bloom on the lights;
  - a tilt-shift blur that makes the scene read as a miniature.
- **Toggles:** scene, view (model, front, aerial, street, close), light (dusk or day), setting (on a black model table, or in the city), and miniature blur on or off.

**Second pass: more detail**
- **Towers:**
  - every window framed with a centre mullion and a transom;
  - a white divider between each pair of balconies, with planters on some;
  - stone-clad lobby piers and band;
  - three kinds of crown: a pergola over a penthouse, a tall open frame lit along its edges, or stepped glass floors.
- **Site:**
  - an entrance plaza with gate pillars, a gatehouse, a round fountain and flagpoles;
  - pool cabanas, towels on the loungers and a pool bar;
  - a tennis court with lines and a net, and a play area with a slide and swings;
  - a drop-off loop with parked cars;
  - benches and tall lamps along every path, zebra crossings, and columnar trees among the round ones;
  - about 250 people.

**Second scene: Downtown** (`downtown.ts`), after the downtown sales model:
- **Supertall:** about 680 m to the tip of the spire. It has a Y-shaped plan of three wings round a hexagonal core, and the wings set back one at a time in a spiral. Every floor's windows are lit cool white, with silver fins up the wings, blue light at the wing ends, and a staged spire.
- **Park:** round the supertall, with pools and palms.
- **Lake:** two rounded lobes, a promenade, palms, a boardwalk, an arc of 70 lit fountain jets, and rings of light in the water.
- **Glass towers:** 21 of them, each with a band of windows on every floor, white floor lines, mullions and blue or violet corner light strips.
  - plans: square, chamfered, round and slim;
  - some set back, one twisted;
  - crowns: spires with beacons, sloping tops, helipads and lit rings.
- **Mall:** four storeys of cream panels and lit glass bands, glazed entrance halls, a roof of barrel skylights with a glass dome, and a four-level car park.
- **Souk:** across the lake, with arcades of lit arches, seven domes, crenellations and wind towers.
- **Old town:** a street grid of sand-coloured courtyard blocks, five to nine floors, with:
  - arched windows lit warm;
  - shopfronts behind arcades;
  - crenellated parapets, wind towers and roof pergolas;
  - a pool and palms in each courtyard.
- **Mid-rises:** smaller glass ones fill the rest of the grid.
- **Roads:**
  - a ring boulevard with a palm median, lamps and cars;
  - a 10-lane highway with sign gantries and traffic;
  - an elevated metro with a train and a station under a gold shell.

Screenshots: `docs/screenshots/model-demo/`.

## The model estates in the city

The two scenes from the scale-model demo are now in the game beside the futuristic capital and cities. They're built exactly as in the demo, with the same builders, shapes and materials. Nothing in the existing city was changed.

**Placement**
- **Residences block:** stands west of the city.
- **Downtown ensemble:** stands inland beyond the airport, or beyond the city where there is no airport.

**Supporting changes**
- **Ground:** each estate has levelled ground (`estateSites` in `layout.ts`, added to the terrain's flats). The map grows to take Downtown.
- **Terrain:** the grid keeps its triangle budget, so the larger capital map has coarser ground detail beyond the flat areas.
- **Collisions:** the buildings block movement. The builders now record their footprints in the kit (`Kit.solid`), and `modelEstates.ts` turns those into colliders.
- **Drawing:** the estates are drawn in tiles that follow the city's height-aware draw distance (`EstatesView.tsx`). Tall pieces keep the skyline from the street, and everything draws from high up.
- **Night:** windows, pools and lamps follow the game's clock instead of the demo's dusk/day switch.
- **Shared materials:** the demo and the game take them from `src/model/materials.ts`.

**Tests:** a new test checks, for each capital and city:
- no city building or street stands on an estate, and the estates stay off the airport, the shore and each other;
- the ground is level under both estates;
- the estates lie inside the walkable map, and the terrain grid stays within budget;
- the estates are built in full (more than 20,000 and 50,000 pieces);
- the supertall and a tower are solid, and the pool deck is open.

**Cost** (triangles, before → now):

| View | Before | Now | Change |
|---|---|---|---|
| Street, looking inland towards Downtown | 1.50M | 1.86M | +24% |
| Walking the spine | 1.54M | 1.60M | +4% |
| City from the air | 1.64M | 1.85M | +13% |
| Palace aerial | 1.59M | 1.73M | +9% |

The extra triangles are the estates' towers in view.

Screenshots: `docs/screenshots/estates/`.

## Estates joined to the city, set in motion, on the map; the far city fixed

**Roads**
- **Residences:** the Residences block now sits so its boulevard lines up with the inland expressway, which runs straight on into it.
- **Downtown:** a new road leaves the inland expressway east of the city, runs inland past the airport's east side, and turns onto Downtown's highway.
- **Towns:** a town's block sits inland of the expressway, because the coast is too close for the boulevard to line up. A short link road joins them.
- **Clipping:** the expressways stop at an estate's edge instead of crossing its grounds.
- **Site positions:** these now live in the city's features (`features.modelEstates`), so the terrain, the roads and the estates all read the same sites.

**Moving parts** (`src/model/motion.ts`; the demo page itself stays still). In the game, these replace their still copies:
- traffic in both directions on the Residences boulevard, Downtown's ring road and the 10-lane highway;
- the metro train shuttling along the viaduct and stopping at the station;
- the 70 fountain jets rising and falling in waves;
- 160 people strolling round the lake.

Movers animate only when you are near an estate or high above it.

**On the map**
- **Places:** The Residences, Downtown Lake and The Needle are labelled in the scene and marked on the minimap.
- **Locations:** the list (M) has a "Near *city*" section that sets you down at each place: the Residences entrance plaza, the lake promenade, and the Needle's park.

**Terrain**
- **Before:** on the large capital map (5.2 km), the terrain had one 14.8 m grid.
- **Now:** heights are kept every 7.5 m over the city, the airfield and the estates, and the mesh is 11 m there and 20 m out towards the mountains (`terrain.inner`, `meshAxis`).

**Estates from a distance**
- **Round shapes:** trees, domes and columns switch to low-poly shapes beyond 160 m.
- **Small things:** people, cars, court markings and railings are dropped at a distance.
- **Windows:** beyond about 420 m, window panes are painted onto the tower, glass and old-town walls by a shader instead of drawn as thousands of pieces. Rooms are lit after dark in the same shares as up close.

**The city's far towers**
- **At night:** the far detail level used to glow a uniform pale blue. It now shows window cells lit room by room, with the same share lit and the same colour as the near level.
- **By day:** it has a faint window grid.
- **Before and after:** `docs/screenshots/estates/city-night-before.png` and `city-night-fixed.png`.

**Cost** (triangles, from the earlier comparison):

| View | Before the estates | With estates | Now |
|---|---|---|---|
| Street | 1.50M | 1.86M | 1.71M |
| City aerial | 1.64M | 1.85M | 1.91M |

The city-aerial number now includes the finer terrain.

**Tests:** the estate test now also covers:
- road ends meeting both estates, with no road on the Residences grounds or over the airfield;
- the inner terrain area containing the estates, within the triangle budget;
- every mover staying inside its estate;
- each place's drop-off being open ground;
- futuristic towns.

## Real frame rates, lighter frames, interiors, people, driving, other cities

**Frame rates measured on real hardware** (Apple M4 Mac mini, Chrome on Metal, vsync off).

At 1080p, medium quality (fps):

| View | fps |
|---|---|
| Street | 157 |
| City spine | 170 |
| Downtown lake | 182 |
| City from the air | 82 |
| Palace courtyard | 191 |
| Throne room | 196 |
| Residences | 108 |
| Downtown estate | 117 |
| City from the air, night | 76 |

At full 4K, high quality, the same views ran at 30–47 fps. The cost is set mostly by how many pixels are drawn.

| Setting | 4K (3840×2160) | 1080p |
|---|---|---|
| High quality, street | 36 fps | 115 fps |
| Medium quality, street | 48 fps | 157 fps |

**What changed as a result**
- **Adaptive resolution** (`AdaptiveResolution.tsx`): the canvas draws at most about 3.1M pixels however sharp the screen. The render scale steps down when frames fall below 50 fps and back up above 75.
  - On a 4K Retina-style window at high quality, the street went from 36 to 70 fps, the palace hall from 44 to 87, and the Downtown estate from 37 to 65.
- **The aerial view was CPU-bound, not GPU-bound**: about 0.8 ms of draw-call issue per render, with the shadow pass drawing everything twice. Changes:
  - Shadows from high up are redrawn every third frame (every other at middle heights).
  - Skyline sets draw from coarse tiles four times as wide from high above, so aerial draw calls fall from 1,070 to 590. The city's own buildings keep their detailed facades.
  - Street lamps use low-poly bulbs and six-sided poles; estate movers are culled when out of view and low-poly.
  - Triangles: street 1.71M → 1.50M (back to before the estates), city aerial 1.91M → 1.69M.
- **macOS and Windows builds fixed**: `Districts.tsx` and `ModelEstates.tsx` clashed with `districts.ts` and `modelEstates.ts` on case-insensitive disks. They are renamed `DistrictsView.tsx` and `EstatesView.tsx`.

**Walk into Downtown**
- **Mall:**
  - three doors under the glazed entrance halls, and a raised floor;
  - shopfronts with lit signs on two levels;
  - an upper gallery on columns with glass railings, and a lit coffered ceiling;
  - a fountain court with palms in planters, benches, kiosks and escalators;
  - shoppers.
- **Souk:** every third arch is a doorway into a covered market street. Stalls stand under striped awnings, with carpets on the wall, spice sacks, lanterns, a warm light strip and browsers.
- **The Needle:**
  - a glass lobby with lift doors;
  - stepping into the lift takes you to a viewing deck 360 m up, with a glass railing, deck lights and telescopes;
  - the deck is a walkable surface, the wings block you there, and the lift brings you back down.

**People in the estates**
- **Residents:** the city's named, talkable residents now spend about a third of their leisure, meals and meetings in the estates: the Residences gardens, the mall court, the souk and the lake promenade. They arrive directly, being far from the streets, and stand on the mall's raised floor.
- **Background walkers:** walkers stroll the Residences paths and pool deck, shoppers walk the mall's aisles and the souk, and the promenade walkers now turn back at the mall instead of walking through its corner.

**Getting about** (`vehicle.ts`)
- **Car:** press F to get into a car.
  - you can drive anywhere on the ground and on the highway decks;
  - speed builds and steering grows with speed;
  - Shift boosts, and running into something sheds speed;
  - a chase camera follows.
  - F gets you out.
- **Metro:** at a metro station, F waits on the platform for the next train. You ride it, and F gets you off at the next stop, on the pavement by the station.
- **Timetable:** the drawn trains and riders read one shared timetable (`metroTrain`).
- **HUD:** shows what F does.

**Frontier and organic towns**
- **Frontier:** covered porches with posts, a rail, a shingle roof, a rocking chair and a lantern; rain barrels; and hitching rails and water troughs at halls.
- **Organic domes:** round windows that glow after dark, flower beds round the walls, and glowing mushroom lamps by the path.

**Clean-up:** the model builders moved to `src/model/` and are shared by the demo page (`src/demo/modelDemo.ts`) and the game. The game's moving copies come from `Kit.moving` instead of module-level switches.

**Tests:** the estate test now also covers:
- walking into the mall through each door, along the souk street, and into the Needle lobby;
- the lift reaching the deck, and the deck holding you;
- residents' spots being open ground;
- estate walkers not walking through buildings.

New tests cover driving (speeding up, turning with speed, braking, reversing, stopping at a wall) and riding the metro (boarding, the train arriving, staying on the viaduct, alighting at another station on open ground).

Screenshots: `docs/screenshots/round20/`.

## Clothes by place and job, real cars, showrooms, restaurants and a hotel

**What people wear** (`wardrobe.ts`, the humanoid's garments)
- **Garments:** the figure now has a jacket (with long sleeves to the wrist), an open shirt collar, a tie, a bow tie, a waistcoat, an apron, a chef's toque, a cap, a skirt, and gold livery trim. Each is switched on per person, so one instanced draw dresses a whole crowd.
- **Roles:** business (a suit, shirt and tie, or a skirt suit), smart (a blazer and chinos, or a polo), casual, worker (hi-vis and a cap), bistro waiter (all black with an apron), fine-dining waiter (white shirt, black waistcoat, bow tie, long white apron), chef (whites and toque), doorman (livery with gold trim and a cap), car salesperson (a dark suit and red tie).
- **Variety without sameness:** suits come from seven cloths, five shirts and ten ties, each a shade off. Suits differ from one another but cluster into a handful of looks.
- **By place:** the crowd's mix depends on its home district.
  - Downtown is mostly suits (about two thirds of passers-by).
  - The villas, the Residences and the mall are smart.
  - The souk and the mixed band wear everyday and work clothes.
  - Other cities wear everyday clothes.
  - Named residents dress for their job and where they work. Estate walkers and standers are dressed figures too.
- **Seated pose:** diners and clients sit, with thighs forward and forearms on the table, and now and then raise a fork or a glass.

**Cars** (`carModels.ts`): fourteen kinds, from a hatchback to a supercar, plus a bus and a box truck.
- **How each is built:** from its side profile. The body has rounded edges and wheel arches with dark liners, and narrows in plan towards the nose and tail. The glasshouse is pillars, a crowned roof and glass panels.
- **Details:**
  - head lamps in dark housings with a light strip, indicators, tail lamps (a full-width bar on the premium ones);
  - grilles (chrome-barred on the limousines and the luxury SUV), lower intakes, side scoops on the supercar;
  - bumpers (plastic or chrome-lipped), number plates, exhausts (one to four), mirrors on stalks, door seams and handles, side skirts;
  - five- to ten-spoke rims with hub caps and brake callipers (red on the sporty ones).
  - **Per kind:** a rear wing, roof rails, a taxi sign and side stripe, a pickup bed, a cargo box with a roller door, bus doors and a destination board.
- **One material** colours the body from the instance (the paint) and every other part from its own finish. Lamps light up after dark. A whole fleet of one kind is one draw call, and a lighter model (about a third of the vertices) is drawn beyond 110–150 m.
- **Where the money is:**
  - Downtown kerbs carry executive saloons, electric saloons, taxis, limousines and luxury SUVs (a fifth or more top tier), and a supercar is about two in a hundred.
  - The villas lean to SUVs and grand tourers.
  - The mixed band has almost no top-tier cars.
  - The old quarter has none: there it is hatchbacks, vans, pickups and lorries.
- **Paint follows the tier:** whites, silvers and greys with the odd colour for everyday cars; black, pearl and champagne for the luxury tier; red, yellow, orange and lime for supercars.
- **Where they appear:** all road traffic, the estates' traffic, kerbside cars, the mall's car park and the player's own car (a silver grand tourer).
- **Traffic flow:** each lane flows at a steady speed, so cars never drive through one another. Lorries and buses keep to the slow lane.

**Showrooms, restaurants and a hotel** (`venues.ts`): built on lots the Downtown estate's street grid left empty, in the game only. Nothing else moves, the demo is unchanged, and each is in Locations.
- **Meridian Prestige (prestige showroom):**
  - glass on three sides;
  - supercars, a grand tourer, a limousine and a luxury SUV on lit turntables, each shown with its interior through clear glass;
  - spotlights, sales desks with suited staff and seated clients, a leather lounge, a coffee bar with a barista, browsers walking round the cars;
  - two cars on plinths and flags on the forecourt.
- **Velo Motors (mainstream dealer):** a glass-fronted hall of everyday cars, salespeople at desks, a service reception with a roller door, and a forecourt of cars for sale under bunting.
- **Used-car lot:** rows of tired everyday cars with price cards, bunting all round and a cabin office.
- **Aurum (fine dining):**
  - **Dining room:** a glass pavilion with a gold fascia, white-clothed round tables, velvet chairs, and plated courses (steak with jus, pasta, fish with lemon and asparagus, salad, chocolate cake, risotto). Tables have wine glasses, cutlery, candles and flowers, under chandeliers.
  - **Bar and piano:** a bar with backlit bottles and stools, and a grand piano with its pianist.
  - **Kitchen:** an open kitchen of ranges and a pass under heat lamps, with chefs at work.
  - **Staff:** waiters in waistcoats and bow ties walk between the pass and the tables. A maître d' stands at the podium and a doorman under the canopy by a red carpet.
  - **Terrace:** umbrella tables under a string of lights.
- **Café Lune (bistro):** a terracotta front under a striped awning, pendant lamps, a chalkboard, and a counter of pastries with a coffee machine. Black-aproned waiters serve pizzas, burgers and fries, salads and coffee, at tables inside and on the pavement.
- **Route 9 Diner (roadside):** chrome bands and a neon sign, a chequered floor, red booths with burgers and milkshakes, a counter with stools and a pie case, cooks at the hatch, and pickups and a lorry outside.
- **The Grand Meridian (hotel):** a sixteen-storey tower over a double-height lobby.
  - **Lobby:** a marble floor, columns, and a reception desk before a backlit wall with staff. A great chandelier hangs over a round ottoman, with armchairs round low tables, a lobby bar and lifts.
  - **Entrance:** a porte-cochère with doormen, a bellhop's trolley of suitcases, and a limousine and a luxury SUV at the kerb.
- Walls block movement and leave a doorway, and every room has a floor to stand on.

**Tests:**
- clothes by place and role;
- every car kind built to its size with every part, plus the far model and the show interior;
- where the expensive cars go, and how rare supercars are;
- the area lookup;
- walking in through each venue's door and standing on its floor;
- staffing and furnishing by tier;
- venue walkers not walking through furniture or walls.

**Cost.** Counted against the commit before the cars (23ce491), same seed and same camera, high quality, headless:

| View | Draw calls before → after | Triangles |
|---|---|---|
| Ring boulevard (traffic) | 352 → 368 | +8% |
| Downtown estate from the air | 469 → 477 | +5% |
| Prestige showroom inside | 425 → 466 | +12% |
| Velo Motors forecourt | 237 → 272 | +13% |
| Aurum dining room | 348 → 410 | +13% |
| Hotel lobby | 295 → 340 | +15% |

Each figure is per frame, shadow pass included.
- **The cars:** one draw per kind and detail level, so traffic adds little.
- **The venues:** they cost more, mostly through small furniture and food pieces, and only near them.
- **Frame rates** were not re-measured on the Mac in this round.

Screenshots: `docs/screenshots/round21/`.


## A cinematic look: night that is dark, golden hour, HDR lights, stylised water and clouds

**How it rendered before**
- **Tone mapping:** ACES Filmic (exposure 0.9). On medium and high the composer's own ACES pass does it.
- **Lights:** one shadow-casting sun that followed the player (up to 2.6). There was a separate moon at 0.42 with no shadows, and a hemisphere fill of 0.12 + 0.38 × day.
- **Night spill:** a cool 22-intensity point light around the player at night, and an environment map at a constant 0.42 day or night.
- **Fog:** linear, in the horizon colour and then tinted for weather and climate, so it no longer matched the sky. That mismatch was the grey band.
- **Water:** flat turquoise in the estates and districts, with an emissive that brightened at night.
- **Windows:** mostly cool white, and at most about 0.55 in the city.
- **Bloom:** threshold 0.82, so daylit surfaces bloomed.

**What changed**
- **Night is night (`SkyWeather`):**
  - After dusk the shadow-casting light becomes a low, cool, dim moon (0.36, `#86a4ff`), so silhouettes keep soft shadows at no extra cost.
  - The hemisphere fill drops to about 0.04, and environment reflections fade to about a fifth.
  - The night spill around the player is warm and weaker (9).
  - The lagoon and pools no longer brighten after dark.
- **Lamps and uplights:**
  - Warm pools of light lie under the estates' street lamps. The city's futuristic lamp pools are warm instead of blue.
  - The supertalls (Lumen Tower among them) and the Needle get a warm wash up their lower floors and a pool of light on the plaza at their feet (`Uplights`).
- **Four presets (`moods.ts`):** `golden_hour`, `crisp_stylized_day`, `cinematic_night` and `crimson_alarm`.
  - Choose one with `?mood=…` in the URL, or `window.__genesis.mood('…')`. With none, the sky follows the clock as before.
  - Each preset sets the sun's height, angle and colour, the moon, the fill, the zenith, horizon and pale midband of the sky, the haze, the reflections, the colour grade and the bloom.
  - **golden_hour:** an amber sun about 21° up with crisp shadows, a cool sky-blue fill, a warm scattering haze, and a sky passing from gold through a pale band to deep blue.
- **The horizon band is gone:** the sky dome's horizon is set to the fog's own colour every frame, so distant ground melts into the sky by day and by night.
- **Windows (estate panes, painted far bodies, city near and far facades):**
  - About 60% warm amber, 25% warm white and 15% cool cyan.
  - Some rooms are dark, whole floors go unlit here and there, and every eleventh storey is a dark plant-room band.
  - Lit panes go to HDR levels (about 2), so only lights bloom.
- **Post-processing (`PostFX`):**
  - Bloom with mipmap blur, thresholded at 1.05 (intensity 0.5, a little stronger at night).
  - ACES, then a grade with an S-curve, vibrance and split toning that follow the preset.
  - A subtle vignette on medium and high; SMAA on high.
- **Stylised water (`stylizeWater` in `env.ts`, for the estates, the city's pools and lakes, the sea and the open water):**
  - ripples driven by the shared clock;
  - Fresnel reflection of the sky (sunset gold by day, deep navy at night);
  - after dark, warm streaks of reflected tower light stretched towards the viewer;
  - darker towards the middle of a basin, with a crisp light line at its edges, and a gentle in-water glow so pools stay vivid;
  - soft additive mist and bright droplets round the lagoon's fountain jets.
- **Clouds and ground:**
  - Layered flat-bottomed cumulus at about 260 m and 620 m drift with the clock and wrap round the viewer, lit warm on the sun side and dark at night.
  - Open sand gets wind-carved dune shading with golden crests and cooler troughs. It is shading only, so the walkable ground keeps its height.

**Verification**
- Typecheck is clean, and the full suite passes (110 tests, including a new `tests/look.test.ts` for the presets and the water shader).
- **9:16 screenshots** (1080×1920, HUD off, high quality, software WebGL), before and after:
  1. Lumen Tower, golden hour;
  2. Lumen Tower, night;
  3. airport to skyline, golden hour;
  4. the Residences compound, golden hour.
- The after set also has the skyline in `crisp_stylized_day` and `crimson_alarm`.
- Before shots use the clock (16:36, 23:00); after shots use the presets.
- Files are in `docs/screenshots/look/`: `baseline/` is before, `after/` is after, `diff/` is side by side.

**Limits**
- The Lumen Tower shots look up from the lagoon, so the water itself is barely in frame.
- The fountain mist is on the city lagoon only, not the estate fountain.
- The aurora on cold worlds shows only with no preset or at night.
- Frame rates on a real GPU were not re-measured.

## Director Mode: episodes rendered as vertical video

`?mode=director&episode=test4&w=1080&h=1920` opens the episode renderer instead of the game: no
HUD, no simulation, only the canvas. It builds the set from the manifest's seed (a futuristic
capital: downtown lake, the signature supertall, the palm island and its palace) and hangs the
gas-giant platform complex over downtown: the hub deck centred over the supertall 70 m above its
crown, glass lift shafts with glowing cores and moving cabins rising from every tall tower under a
deck into its underside, and steel suspension cables strung with beacon lights from the deck rims
down to the tallest crowns (`src/director/Megastructure.tsx`).

- **Manifest** (`src/director/schema.ts`, `episodes/*.json`): shots of 2-4.5 s with a mood, a camera
  move, actors and lore props. Positions are relative to named anchors of the set (`lumen`,
  `lumenTop`, `decks`, `lake`, `island`, `palace`, `palaceCourt`, `portal`), optionally in a frame
  facing another anchor, so a shot holds its composition whatever the seed. `validateEpisode`
  checks durations, moods, presets, faces, poses, props, points and cast.
- **Camera** (`camera.ts`): pure functions of shot progress: a cubic Bezier eye path under a CSS
  cubic-bezier ease; presets `god_wide` (crane: slow start, late rise), `low_hero`, `ots`,
  `tracking_walk`, `macro_prop`.
- **Determinism**: `window.__DIRECTOR_SEEK__(frame, fps)` sets t = frame / fps on every clock that
  moves things (shader time, traffic, sky traffic, the cloud sea, flight paths, lift cabins, poses,
  the countdown), places camera, actors and props, and renders with R3F `frameloop="never"`.
  After a cut or a jump it settles the sky's smoothing over a few steps first.
  `__DIRECTOR_FRAME__()` returns the canvas as PNG (Html labels never reach it).
- **Actors** (`actorRig.ts`, `poses.ts`, `faces.ts`): the city's figure posed directly through new
  optional uniforms in `humanoid.ts` (shoulders, elbows, hips, knees, head pitch and yaw; off by
  default, so every existing figure is unchanged). Poses: idle_breathe, walk, point_up, look_up,
  climb, raise_hand, freeze_shock. Faces (canvas decals that turn with the head): neutral,
  worried, shocked, angry, clenched, smirk. A right-hand slot follows the arm for props. A key light
  beside the camera lights the actors (warm by day, cool at night).
- **Lore props** (`loreProps.ts`): a carved monument (text fitted per line, bump-mapped), a
  blueprint on a drafting table, a warning monitor whose countdown runs on the shot clock (emissive
  above the bloom threshold, washing red light forward), a framed photograph on an easel.
- **Moods**: `golden_sunset`, `crisp_cloud_day`, `bioluminescent_night`, `industrial_haze`, plus the
  shared `crimson_alarm`. The explorer's four presets are untouched.
- **Additive engine props** (defaults keep the explorer as it was): `CloudPlatforms` `offset`,
  `sea`, `anchors`; `fixedClock` in `env.ts` read by SkyWeather, Highways, City sky traffic and the
  cloud sea; directed-pose uniforms in `humanoid.ts`.

### The exporter

`scripts/render-episode.mjs` builds, serves `dist/`, and drives Chromium on the hardware GPU (the
installed Chrome when present; Metal on macOS, D3D11 on Windows, Vulkan on Linux); `--software`
switches to SwiftShader. Outputs go to `out/<episode>/`:

- `--preview-grid`: start, middle and end of every shot at 360x640, tiled 3 across;
- `--keyframes`: each shot at 60% through, full resolution;
- default (or `--mp4`): every frame piped to ffmpeg, `libx264` CRF 16, `yuv420p`, 30 fps, 1080x1920;
- `--subs`: single-word captions as ASS (bold yellow, thick black outline, 68% down, a small pop).

Full MP4 on a Mac (Chrome and `brew install ffmpeg`):
`npm ci && node scripts/render-episode.mjs --episode test4 --subs`

### Episodes

- `test4` (10 s, 4 shots): the megastructure at sunset (crane), the deck undersides from the
  tower's foot, Ari and Nell beside the NEVER LOOK UP / NEVER CROSS monument in the palace
  courtyard, and the night warning monitor counting down with Ari in close-up.
- `ep01` (53 s, 20 shots): every mood and camera preset, all props, a walk and a climb.

`tests/director.test.ts`: manifests valid (and invalid ones caught), anchors resolve, timeline
mapping, easing monotonic, camera paths start and end on their points, pure and smooth frame to
frame, the crane's late rise, night darkness, poses pure, hand position, countdown labels, deck
underside heights.
