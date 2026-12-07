# xdream_dark — Progress Ledger

## Part 1 — Phase 1 gameplay — DONE
- src/game/dark.ts: FinaleArena, DarkState, DARK_TUNING (phaseHp 420/280/140, builtPhases=1), cycle slash→fan→pillars→crows→slam→lazy, damageDark (x2 lazy), reflectDarkShot, killCrow, darkCollisionTiles, hashDark.
- sim.ts finale branch (clear ⇒ finished, no chest), phase-checkpoint respawn, hash.
- level.ts: XDREAM_DARK_TRIAL in PRACTICE_LEVELS only (official speedrun untouched).
- darkArt.ts / darkRender.ts / bossCinematic / audio / --dark-* tokens.
- Tests: src/test/dark.test.ts 10/10 (reflect test fixed: dagger now starts near the boss so it lands before he vanishes into slash), full suite 202/202, typecheck clean, browser check of the practice arena with no page errors.

## Next — Part 2
Per MASTER_PROMPT.md: phase 2 (raise builtPhases, new attacks), then Parts 3–4 (phase 3 + campaign integration, GAME_VERSION bump, verifySpeedrun 8 segments).

---

## Part status (updated 2026-12-07)
| Part | Status | Last commit |
| --- | --- | --- |
| 1 — Foundation and phase 1 | DONE | b66aebd |
| 2 — Phase 2 and the first fall | DONE | see `git log` ("Final boss part 2 …") |
| 3 — Phase 3 and the reveal | NOT STARTED | — |
| 4 — Endings, campaign integration, polish | NOT STARTED | — |

## Per-AI change log
- Earlier tool(s): Part 1 (see above).
- Lovable agent, 2026-12-07: Part 2 (all of it).

## Part 2 — completed work
### Sim (replay rules)
- `src/game/dark.ts`
  - `DARK_TUNING.builtPhases = 2`; new tuning: `landing 45`, `pitMask 0b11000011` (segments 2-5 are the dungeon pit, x 144..336), `platA {x146→190, y224, w40, period360, hold30}`, `platB {x292, y224→144 (5 tiles), w40, period300, hold30}`, `island {x224, y208, w48, stable120, flicker30, gone180}`, `hover {speed640, baseY104, ampX6, ampY16}`, `whip {telegraph30, sweep60, second45, len72, thick6, heights[2,40,80], end150}`, `orbs {count8, orbit60, gap14, speed512, radius22, life240, end190}`, `echo {telegraph24, delays[90,180], fade30, life420, max3, history240, end60}`, `cages {marker36, fall12, solid120, cols[7,15,22], end80}`, `dash {telegraph30, frames16, flame60, length240, recovery24, radius5}`, `nova {travel40, second30, count12, speed400, life220, end100}`.
  - `DARK_CYCLES[1] = whip → orbs → echo → cages → dash → nova → lazy` (B1-B6). Lazy stance 60 frames on the island, damage x2.
  - `DarkState` additions (all hashed): `landing`, `transition`, `flawlessMask`, `crumble`, `hist` (240-frame player position ring), `clones {delay, age}`, `cages {col, t}`, `dashX0/Y0/X1/Y1`, `flameT`.
  - Helpers: `darkMechanics(d, frame)` (one-way platforms fed to the sim's existing platform path, positions a pure function of `phaseFrame`), `darkPlatformBoxes`, `islandSolid`, `darkChains`, `clonePosition`, `cageBox`, `breakCages`, `dashPoints`. `killCrow` also pops orbs (charged-wave refund). `darkCollisionTiles` adds solid cages.
  - `damageDark`: crossing a phase threshold with a later built phase sets `d.transition` (shots, clones, cages cleared; boss intangible) instead of clearing.
- `src/game/sim.ts`: `SimState.pendingTransition` (-1 or the next phase; hashed after `hashDark`, only for finale levels so official hashes are unchanged); `step()` halts while it is set; `completeTransition(level, s)` swaps the arena, refills hearts, keeps shields, respawns the player 48 px above the spawn tile and starts the 45-frame landing (input forced to 0, boss intangible, frames counted). Charged waves break cages; shots pop orbs; phase-checkpoint respawn keeps `flawlessMask`; `lastSafe` is not updated while riding a platform in the finale (Fall Save never returns you to a platform that moved).
- `src/game/run.ts` (`verifySegment`) and `src/game/recorder.ts` (`replay`): auto-complete transitions with no input and no picks.
- `src/game/level.ts`: `XDREAM_DARK_P2` (id `xdream_dark_p2`, starts at phase 2 with HP 280) appended to `XDREAM_DARK_PRACTICE` — this is the practice phase selector. Campaign untouched.

### Scenes, rendering, audio (never in the replay)
- `src/game/bossCinematic.ts`: kind `"fall1"` (the three 6.1 lines, then a wordless fall slot), `FALL_SCENE_MS = 3400`, `lineStart`, `cinematicFalling`, `cinematicAutoDone`, `cinematicLineCount`. `"defeat"` for xdream_dark is now the end-of-phase-2 scene (first two lines of 6.2) until Part 3 builds the reveal.
- `src/components/game/GameCanvas.tsx`: a halted transition starts `fall1`; finishing or skipping it calls `completeTransition` and switches to `dark_p2`; practice at a later phase skips the intro.
- `src/game/darkRender.ts`: dungeon arena (brickwork, two rows of cells, torches, chains, drips), moving grate, chain lift, crumble island states, chain markers and links, orbs (yellow outline), embers, clones (outline while fading in), cages, dotted dash path and flame line, hovering boss with mist and dash afterimages, phase-2 taunts, glitching name plate, "طور بلا ضربة!" banner, fall cinematic (cracks, floor break, shaft with parallax, landing). `tatterStage(d)` 0-3. `darkPrisonerMood` (worried / cheer / shake). Prisoners: the 7 skins + Khashmrita + Solatri, capped at 10 sprites.
- `src/game/darkArt.ts`: `paintVeiled(..., tatter)` and poses `hover`, `dash`.
- `src/game/audio.ts`: `dark_p2` (124 bpm, square hook, arp, full drums), bar-aligned switch from `dark_p1`.
- `src/styles.css`: `--dark-dungeon/dungeonLow/brick/brickLight/brickShade/torch/metal/metalShade/flame/water/clone`.

### Design decisions
- Hearts are refilled at a transition (a death restarts the phase with full hearts anyway, so dying must never be the better choice).
- Boss hovers high (feet 88-120 px above the floor): diagonal ranged shots always reach; melee and the charged wave need the lift, a jump, or his low moments (dash end, nova, lazy).
- Orbiting orbs are harmless until fired; clone and dash hit cores are slightly smaller than the drawn shapes.
- Cages land one tile in from each ledge edge and on the island, so they block the way to the platforms without sealing the player against a wall.
- No new event bit: the client reads `pendingTransition`.

### Tests (src/test/dark.test.ts, 22 tests; src/test/darkBot.ts)
- Bot: phase 1 heuristic unchanged (~72 s). Phase 2 uses a rollout planner on copies of the real sim (64 candidates x 60 frames): beats phase 2 in ~29 s (1742 frames), 0 hits, 0 deaths, facing every attack at least twice. This doubles as the no-hit pattern validator.
- Covered: practice-only, transition halt + landing, verifier and replay round-trip of the whole P1→P2 fight, determinism, phase-2 death checkpoint and lethal pit, platform purity/speed/riding, crumble timeline, echo clones, orb refund, cages as tiles and breaking, telegraph minimums, projectile cap, untimed fall scene.
- Full suite: 214/214. Typecheck clean. Browser check: phase-2 practice runs live; every hazard and the fall scene were rendered and inspected.

## Remaining work
- Part 3: reveal cinematic (6.2) with the name card as `fall2`, Abyss arena + tide, revealed boss art, berserk, C1-C7 incl. Black Sun, mirror guard, `dark_p3` / `dark_reveal` / `dark_black_sun`, defeat cinematic, tests; `builtPhases = 3`; add `XDREAM_DARK_P3` to the practice list; `DARK_CYCLES[2]` is still a placeholder copy of phase 1.
- Part 4: as in MASTER_PROMPT section 11.

## Known issues and risks
- Phase 2 length: the frame-perfect bot needs ~29 s; a human is expected to need 60-90 s but this is an estimate, not playtested. Knobs: `hover.baseY`, `lazy[1]`, orb refund.
- The fall scene and live phase-2 play were checked visually in a browser, but the P1→P2 hand-over was not played by hand end to end (it is covered by the bot + verifier tests).
- Fall Save and shields in phase 2 use the shared paths; no dedicated phase-2 test yet.
- No dedicated stingers yet (existing "boom"/"airPhase" sfx are reused for the floor break and phase change); music ducking during dialogue uses the existing `setDuck`.
- MASTER_PROMPT says GAME_VERSION is "15" and that is what run.ts has (older notes said 11). Bump once in Part 4.

## Commands
- Tests: `bunx vitest run --maxWorkers=2` (dark.test.ts alone takes ~70 s because of the planner bot).
- Typecheck: `oj typecheck -b --noEmit`.
- Reach the boss: menu → تدريب → "اكس دريم الأسود — البوس الأخير" (whole fight) or "اكس دريم الأسود — الطور 2".

---

## Part status (updated 2026-12-07, after Part 3)
| Part | Status | Last commit |
| --- | --- | --- |
| 1 — Foundation and phase 1 | DONE | b66aebd |
| 2 — Phase 2 and the first fall | DONE | see `git log` ("Final boss part 2 …") |
| 3 — Phase 3 and the reveal | DONE | see `git log` ("Final boss part 3: bot, tests and ledger") |
| 4 — Endings, campaign integration, polish | NOT STARTED | — |

## Per-AI change log (continued)
- Earlier session (tool not recorded), 2026-12-07: Part 3 sim, art, rendering, scenes and audio. It arrived in this repo inside the import commit 4414ab8 without a ledger entry; the entry below was written from the code.
- Lovable agent, 2026-12-07: Part 3 test bot, phase-3 tests, the phase-2 test regression, browser play-test, this ledger entry and the handoff.

## Part 3 — completed work
### Sim (replay rules) — `src/game/dark.ts`
- `DARK_TUNING.builtPhases = 3`, `stunMult 3`. New tuning: `abyss {low [(104,192,w40),(336,192,w40)], high [(40,160,w48),(392,160,w48)], mid {x200→240, y144, w40, period420, hold40}, h8}`, `tide {low600, rumble90, high180, recede30, rise20, top44}`, `ground {speed1600}`, `combo {telegraph20, frames12, rep42, slamCrouch18, slamEnd56}`, `hellfire {marker24, active20, step6, height64, cols 2..27, end216}`, `storm {telegraph24, delays[60,120,180], end60}`, `meteor {marker40, impact6, radius16, waves[1,55,110], spread72, shardLife120, end176}`, `beam {warn40, sweep90, speed563, w20, end146}`, `mirror {frames120, end132}`, `blackSun {atHp63, charge300, stun180, rings[0,40,80], ringEnd140, at (240,92), crystals (96,128) (240,52) (384,128)}`.
- `DARK_CYCLES[2] = combo → hellfire → storm → meteor → beam → mirror → lazy` (C1-C6); C7 `blacksun` interrupts the cycle once when hp ≤ 63, followed by `stun` if all crystals break.
- `DarkState` additions (hashed): `crystals` (3 bits), `sunDone`. New shot kinds `meteor`, `geyser`, `beam`.
- Helpers: `darkTide(d)` (pure function of `phaseFrame`: low / rumble / high / recede and lava height), `darkAbyssBoxes`, `crystalBox`, `breakCrystal`, `darkMirror`, `mirrorShot`, `beamBox`, `geyserBox`, `damageMultiplier` (x2 lazy, x3 stun). `darkMechanics` serves the abyss platforms for phase 2 (index).
- Rules: lava above the feet burns and throws the player up; the two high islands and the drifting middle island stay above a full tide (44 px), the low steps do not. The boss is grounded and fast, and rises for meteors, the beam and the Black Sun. He is intangible while the Black Sun charges; only a player shot on an armed crystal counts. The mirror guard returns plain shots as daggers aimed at the player; melee and the charged wave still land. Storm reuses the echo clones (three delays).
- `src/game/sim.ts`: player shots call `breakCrystal` and the mirror check before normal damage. `src/game/level.ts`: `XDREAM_DARK_P3` (id `xdream_dark_p3`) appended to `XDREAM_DARK_PRACTICE`. Campaign untouched.

### Scenes, rendering, audio (never in the replay)
- `src/game/bossCinematic.ts`: kind `"fall2"` (four lines of 6.2 — the name is spoken on the third — then the wordless fall), `cinematicRevealed`, line counts `{intro 3, defeat 2, fall1 4, fall2 5}`. `"defeat"` is the kneeling scene (first two lines of 6.3); the choice and endings are Part 4.
- `src/components/game/GameCanvas.tsx`: `transitionScene(to)` picks `fall1` / `fall2`; music `dark_reveal` during the reveal, `dark_p3` in phase 3, `dark_black_sun` while the Black Sun charges.
- `src/game/darkRender.ts`, `darkArt.ts`, `audio.ts`, `styles.css`: Abyss arena, lava and tide label, revealed boss, phase-3 attacks, crystals and the Black Sun, the three new tracks.

### Tests (this session)
- `src/test/darkBot.ts`: `attackOverlay` (now exported) never presses the ranged button while `darkMirror` is up, and while the Black Sun charges it aims at `sunTarget` (the nearest armed crystal) instead of the boss, with a tighter miss tolerance (7 px). The planner score adds 600 per broken crystal, 600 for reaching the stun, and −3 per px of distance from the spot under the nearest crystal (a straight shot up reaches every crystal from the floor).
- `src/test/dark.test.ts`: 34 tests (12 new for phase 3): practice selector, P2→P3 halt and landing, bot clears phase 3 with 0 hits and 0 deaths facing C1-C7 plus Black Sun and stun with zero ranged presses during the mirror (≈21 s, 1249 frames) and passes `verifySegment`, whole three-phase fight replays to the same hash, bot overlay rules, mirror guard, tide purity and safe islands, Black Sun success and failure paths, phase-3 death checkpoint, telegraph minimums and projectile cap, hashing of the new state, untimed `fall2` scene.
- Regression fixed: "the bot beats phase 2 without a hit" assumed phase 2 was the last built phase. The phase-2 bot run now stops at the halted transition (`pendingTransition === 2`) and is checked by re-stepping its inputs.
- Full suite 226/226, typecheck clean. Browser: phase-3 practice opened and played for 21 s with keyboard input, no page or console errors; arena, boss, platforms, HUD and the tide label render.

## Remaining work (supersedes the list above)
- Part 3: nothing open in code. Not seen by hand in a browser: the high tide, the Black Sun, the reveal scene (they are covered by tests only).
- Part 4: as in MASTER_PROMPT section 11.

## Known issues and risks (added)
- Phase 3 is short for the bot: ≈21 s with no hit. A human will take longer, but 140 HP with the x3 stun window may be too little for a final phase. Knobs for Part 4 tuning: `phaseHp[2]`, `stunMult`, `blackSun.stun`, `lazy[2]`.
- In live play the combo dashes land on a player who stands still on the floor almost at once (three deaths in 21 s of clumsy keyboard play). Fair per the bot, but watch it during Part 4 tuning.
- In a very tall window the area under the arena shows the factory tile pattern (the level theme is still `factory`); not visible at normal landscape sizes.
- dark.test.ts now takes about 2 minutes.

---

## Part status (updated 2026-12-07, after Part 4)
| Part | Status | Last commit |
| --- | --- | --- |
| 1 — Foundation and phase 1 | DONE | b66aebd |
| 2 — Phase 2 and the first fall | DONE | see `git log` ("Final boss part 2 …") |
| 3 — Phase 3 and the reveal | DONE | 48d19f0 |
| 4 — Endings, campaign integration, polish | DONE except the items under "Remaining work" below | see `git log` ("Final boss part 4: endings and campaign integration") |

## Per-AI change log (continued)
- Lovable agent, 2026-12-07: Part 4 (endings, reward skins, campaign integration, tests, ledger).

## Part 4 — completed work
### Campaign integration (replay rules)
- `src/game/level.ts`: `CAMPAIGN_LEVELS.push(XDREAM_DARK_TRIAL)` after the list is declared. Order is `[w1, w2, khashmrita, w3, w4, solatri, w5, xdream_dark]`. `PRACTICE_LEVELS = [TEST_ROOM, ...CAMPAIGN_LEVELS, XDREAM_DARK_P2, XDREAM_DARK_P3]` (the whole fight is listed once).
- DECISION, differs from MASTER_PROMPT section 5: the spec lists `w5` before `solatri`. The code and four existing tests had `solatri` before `w5`, and chest offers are seeded by the campaign index, so the existing order was kept and the final boss appended. Moving w5 is a one-line change in level.ts plus those tests if wanted.
- `src/game/run.ts`: `GAME_VERSION = "16"` (version-15 recordings are rejected; approved results already on the leaderboard are not touched). `verifySpeedrun` count message: "السبيد رن يجب أن يحتوي المراحل الخمس والمواجهات الثلاث: أبوخشم وسولاتري واكس دريم الأسود". The server (`src/lib/runs.functions.ts`) reads `CAMPAIGN_LEVELS.length`, so it now expects 8 segments; no database change.
- Final boss: no chest; `finished`/`finishFrame` on the killing blow (unchanged from Part 1).
- Solatri: its premium chest (5 offered, pick 2) already existed in the code, and there was no "نهاية الحملة" card to remove. Added the teaser as a fifth defeat line (speaker "؟؟؟": a dark shadow watching from the far sky). Text only; the sky does not darken.

### Endings (never in the sim or the replay)
- `src/game/bossCinematic.ts`: kinds `"ending_good"` (3 lines + 1 card slot) and `"ending_bad"` (3 lines + 2 card slots); the xdream_dark `"defeat"` scene is now 2 lines + a choice slot. New: `cinematicChoice`, `skipToChoice` (a skipped defeat scene still stops at the choice), `endingScene(ending, name)`, `cinematicCard` (good: "طلع الفجر"; bad: "حكم الظل", then the hint "…هل انتهت القصة؟"). Line counts: `xdream_dark {intro 3, defeat 3, fall1 4, fall2 5, ending_good 4, ending_bad 5}`, `solatri {intro 6, defeat 5}`.
- `src/game/progression.ts`: `EndingId`, `EndingFlags`, `ENDING_FLAGS_KEY = "xdm-dark-endings-v1"` (localStorage), `parseEndingFlags`, `withEnding`, `serializeEndingFlags`, `endingUnlocked`.
- `src/game/skins.ts`: `paintDreamWith(palette)`; reward skins `gold` ("اكس دريم الذهبي", `requires: "good"`) and `shadow` ("اكس دريم الأسود", `requires: "bad"`); `BASE_SKINS` (the cast without rewards, used for prisoners and the credits). `src/game/airArt.ts`: plane themes, cockpit crops and emblem for both.
- `src/components/game/GameCanvas.tsx`: choice buttons [أرفض] / [أندمج معك] (mouse, touch, Tab/arrows + Enter, gamepad left/right + confirm; a confirm press alone never picks), `chooseEnding` saves the flag and starts the ending scene with `dark_good` / `dark_bad`; the results screen follows the ending. Locked reward skins show as "🔒 ؟؟؟" and cannot be chosen; a saved locked skin falls back to the default. Level-done title for the finale and the "next" label before it.
- `src/game/darkRender.ts`: `drawEnding` (good: golden wash, the kneeling body dissolving into light, sunrise over green land with the freed cast hopping; bad: violet wash, the two figures closing in, the hero as a black silhouette with burning eyes and a crown on a throne, the cast watching dimmed, then the hint card), `drawSceneLine`, `silhouette`, `drawCast`. `src/styles.css`: `--dark-dawn/dawnLight/grass/grassShade`.
- `src/game/audio.ts`: `dark_good` (hook in D major, 100 bpm, triangle), `dark_bad` (hook at 60 bpm, low, sawtooth over a drone).

### Tests
- `src/test/dark.test.ts`: 40 tests (6 new): eighth campaign entry verified at index 7 with no chest, 7 segments rejected and 8 accepted by the count check, the final fight verified with a carried card loadout, the choice slot and skip, both endings untimed and ending on their cards, flags and skin unlocks.
- Updated: campaign order in boss/air/levels/worldCompletion tests, GAME_VERSION in four tests, Solatri outro length.
- Full suite 238/238, typecheck clean.
- Browser: both reward skins show locked; practice lists the boss once plus phases 2 and 3; the defeat/choice background, both endings' lines and all three cards were drawn with the app's own painters on a test canvas and inspected.

### Bot fight times (no tuning values changed in Part 4)
- Phase 1 ≈ 72 s (heuristic, 2 hits), phase 2 ≈ 29 s (0 hits), phase 3 ≈ 21 s (0 hits); whole fight ≈ 2 min of sim time.

## Remaining work (supersedes earlier lists)
- Not covered by an automated test: a complete 8-segment `verifySpeedrun` acceptance (there are no bots for the five worlds whose inputs survive a carried card loadout). Each piece is tested separately.
- Not seen live: the choice buttons and ending flow after a real win, an official speedrun through all 8 entries, the high tide, the Black Sun, the reveal scene.
- Tuning by a human: phase 3 length (knobs `phaseHp[2]`, `stunMult`, `blackSun.stun`, `lazy[2]`), the combo dashes.
- Not done from section 7/8/11: hit-stop and slow-mo on the killing blow, dedicated stingers, a performance pass on a phone, Solatri's teaser visuals, the green-land transition animation and dancing credits beyond the single card.
- The 10-minute per-entry limit (`MAX_LEVEL_FRAMES`) also applies to the final boss; a run with many deaths there would be rejected.

---

## Polish pass after Part 4 (2026-12-07)
- Phase 3 tuning: phaseHp [460, 320, 180], phaseEnd [320, 180, 0] (phase 3 pool 140 -> 180), stunMult kept at 3, blackSun.atHp 63 -> 82; 220 HP or stunMult 2 made the bot take a hit. Telegraphs unchanged (all >= 18 frames). GAME_VERSION 16 -> 17; older recordings are rejected.
- Final blow: client-only hit-stop (150 ms hold) then 20% slow-mo for 750 ms in GameCanvas before the defeat scene; sim and recording stay paused together. Reduced motion skips it. New sfx "darkKill" with music duck.
- Floor-break transitions use the new "darkFloor" stinger instead of a plain boom.
- Solatri teaser (defeat line 5) darkens the sky with a violet-black wash.
- Speedrun: the finale entry gets MAX_FINALE_FRAMES = 72,000 (20 min); other entries keep 10 min. Test added in run.test.ts.
- Not done here: hand verification in a browser of the choice UI, both endings, high tide, Black Sun and reveal card.
