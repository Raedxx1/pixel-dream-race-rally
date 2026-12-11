# Solatri Aerial Boss Fight Roadmap

## App screen and controls
- [x] Fill the available mobile/desktop viewport and keep every touch control inside safe screen bounds
- [x] Prefer fullscreen installation and hide fullscreen controls in installed/native app displays
- [x] Verify mobile portrait, landscape and desktop gameplay, pause and app-display detection

## Installable game (PWA)
- [x] Add home-screen metadata and icons derived from the existing Dream painter; keep online services unchanged
- [x] Add an install action with browser-specific instructions and no offline cache
- [x] Verify metadata, install-prompt lifecycle, and mobile/desktop menu in the running app

## Practice card loadouts
- [ ] Let practice players choose any existing card, with normal stack limits, before any stage or boss
- [ ] Keep the selection out of official speedruns and verify the picker on desktop and mobile

## Camera comfort
- [x] Reduce direction-change sway, remove routine jump/dash shake and add a saved calm-camera option
- [x] Test camera motion rules and verify the setting in live play

## Login email troubleshooting
- [x] Inspect email setup, recent auth logs and affected known accounts without disabling confirmation
- [x] Add confirmation resend, safe repeated-signup feedback and actionable Arabic errors
- [x] Verify email actions in the running page with mocked auth responses and run focused tests
- [x] Check ngah2o25@gmail.com: already confirmed, not suppressed; no visible managed delivery events

- [x] Phase 1: Aerial engine (`src/game/air.ts`), `SimState.air`, `Level.aerial`, `SOLATRI_TRIAL` after `w4` in `CAMPAIGN_LEVELS` & `PRACTICE_LEVELS`, `GAME_VERSION` bump, `run.ts` 7 segments
- [x] Phase 2: Solatri boss state & attacks (`src/game/airBoss.ts`) — Phases 1/2/3, Overheat, Mega-Rocket, phase checkpoints, taunts, tuning
- [x] Phase 3: Pixel art & animation (`src/game/airArt.ts`) — Solatri poses/expressions, Thunder Rig + damage, 7 character planes + cockpit heads + animations
- [x] Phase 4: Scenery, renderer, HUD, controls, touch (`src/game/airScenery.ts`, `src/game/airRender.ts`, `render.ts`, `touchControls.ts`, `GameCanvas.tsx`)
- [x] Phase 5: Story scenes (`bossCinematic.ts` generalized for `khashmrita` | `solatri`, 6 intro lines + 4 defeat lines, portraits, staging)
- [x] Phase 6: Boss music & stingers (`audio.ts` 16th-note boss sequencer, `solatri_intro`/`p1`/`p2`/`p3`/`outro`, cached noise buffers, stingers)
- [x] Phase 7: Verification tests (`src/test/air.test.ts`, update existing campaign count tests, run full vitest suite & verify build)
- [x] Polish Solatri's silhouette, expressions, attack poses, damage states, and mechanical animation without changing simulation rules
- [x] Give all seven aircraft distinct silhouettes and reuse each character's real head art in the cockpit; complete banking, braking, recoil, dodge, spawn, crash, and victory motion
- [x] Inspect the intro, live fight, and defeat scene in the browser at desktop and mobile sizes
- [x] Update the stale game-version assertion and run the relevant regression tests
- [x] Add distinct animated pixel art for player gunfire and the charged rocket without changing collision or replay rules
- [x] Differentiate Solatri's slugs, shrapnel, homing missiles, rocket pods, bombs, mines, and Mega-Rocket; preserve shootable outlines
- [x] Verify projectile art in live combat and an isolated animation sheet, then run regression tests and inspect build logs
- [x] Separate player and boss projectile visual languages: cyan energy and twin plasma jets versus warm metallic military ordnance
- [x] Recheck the contrasting designs in live combat and run regression checks
- [x] Delay stage/run completion until the boss outro ends in practice and speedrun; verify dialogue and transition controls
- [x] Add Solatri's higher-tier five-card reward with two picks, preserve outro order, and verify replay and next-stage carryover
- [x] Fix Solatri background motion and verify continuous scrolling in dialogue, combat, and reduced-motion mode
- [x] Smooth Solatri scenery drift and make flags scroll with the skyline while waving; verify desktop and mobile
- [x] Fix distant stage sound spam in Neon Desert; test nearby cues and verify entry, pause, resume, and music in live play

## Final boss visuals (requested)
- [x] Bigger, more menacing boss with more detail in every phase
- [ ] Bigger arena maps (kept: sim geometry fixed for fair replays); [x] richer animated backgrounds with lights
- [x] Many boss animations: flying, idle, attacks; dark aura
- [ ] Replace every remaining geometric X Dream Dark attack with detailed animated art, in phase order, without changing collisions or replay rules
- [ ] Inspect an ordered sheet of every phase 1/2/3 attack and Black Sun, then run final-boss regression tests and check the build

## Card-system update
- [ ] Display actual card upgrades in percentages and expand the card pool
- [ ] Randomize each session safely for replay verification and scale rarity odds with difficulty
- [ ] Test card effects, reward probabilities, replay verification and the visible chest
