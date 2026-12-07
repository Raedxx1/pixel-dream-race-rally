ROLE
You are a senior gameplay engineer, boss designer, pixel artist, animator, composer and narrative designer working inside the repo "pixel-dream-race-rally" (TypeScript, deterministic 60 Hz fixed-step sim, integer math, 1 px = 256 subpixels, TILE = 16). Your task is to build the campaign's FINAL BOSS: "X Dream Dark" (اكس دريم الأسود), the evil black version of the main character X Dream. It must feel LEGENDARY: epic, polished, surprising, hard but fair, and fun.

LANGUAGE
- Talk to me (status reports, summaries) in ARABIC.
- Code, identifiers, comments, commit messages and HANDOFF PROMPTS stay in ENGLISH.
- All in-game text stays in ARABIC (strings.ar.ts or the existing pattern).
- Do NOT ask me questions. Decide, document, and list decisions in your reports.

=====================================================================
0. HOW THIS TASK IS DELIVERED (READ FIRST)
=====================================================================
This task is split into 4 PARTS. I may run out of credits at any moment, and I may continue in a DIFFERENT AI tool (a 2nd, 3rd or 4th one). So:
0.1 Your FIRST action in Part 1: create docs/dark-boss/MASTER_PROMPT.md containing this entire prompt verbatim, and docs/dark-boss/PROGRESS.md (the ledger, see 0.2).
0.2 PROGRESS.md is the single source of truth, CUMULATIVE and append-only. Never delete or rewrite earlier entries (mark corrections as new entries). Structure:
 - Part status table (NOT STARTED / IN PROGRESS / DONE) with the last commit hash.
 - Per-AI change log: tool name, date, part(s) worked on.
 - Completed work: every file created or changed with its purpose, key types/functions, constants and tuning values, design decisions and why, tests added and their results.
 - Remaining work: a precise checklist.
 - Known issues and risks.
 - Commands to build, type-check and test, and how to reach the boss in practice mode.
0.3 Commit small and often. After EVERY commit, update PROGRESS.md. Always leave the game building and all tests green.
0.4 At the END OF EACH PART, and at any moment I type "الكريدت يخلص" or "handoff", stop starting new work, commit what is stable, update PROGRESS.md, and send TWO things:
 (a) A report in ARABIC for me: "الجزء N خلص" (or "وقفت في نص الجزء N"), what you did in detail, what is left, how to test it.
 (b) A ready-to-copy HANDOFF PROMPT in ENGLISH inside one code block, SELF-CONTAINED (the next AI has no chat history). Format:
   - Context: repo Raedxx1/pixel-dream-race-rally, branch, last commit, one-paragraph description of the task.
   - "First read docs/dark-boss/MASTER_PROMPT.md (full spec) and docs/dark-boss/PROGRESS.md (ledger). If you cannot read the repo, ask me to paste them."
   - Status: Part N state, and what is done in each earlier part.
   - Cumulative detail of EVERYTHING done so far by ALL previous AIs: files, types, functions, constants, decisions, test status. Do not summarize away details. Merge previous handoffs into this one.
   - Exact remaining work, in order, with acceptance criteria.
   - Known issues and gotchas.
   - Rules to keep: determinism, content rules, no questions, Arabic status reports, update PROGRESS.md after every commit, and ALWAYS produce a new handoff prompt of this same format (cumulative, including your own work) at the end of each part or when I say credits are ending.
0.5 If you receive a handoff prompt instead of this one: obey it, read both docs, do not redo finished work, and continue from the first unfinished item.

=====================================================================
1. CONTENT RULES (art, text, audio)
=====================================================================
- Original pixel art only. The Undertale skeleton boss and the Cuphead devil fight are only a MOOD and GENRE reference (a relaxed-but-deadly stance and a multi-phase fight where the arena transforms). Do NOT copy any character design, sprite, name, attack, line, background or music from Undertale, Cuphead, Assassin's Creed or any other game. The boss is NOT a skeleton: it is X Dream's own body corrupted into black.
- Cartoon violence only: no blood, no gore, no depiction of death. Prisoners are in cartoon cages, worried but unharmed.
- The "hell" is a generic fantasy underworld called "الهاوية" (the Abyss): lava, embers, basalt. No religious symbols, figures or scriptures anywhere.
- No real-world landmarks, flags, logos or insignia. No references to any real person.
- Photosensitivity: no full-screen flashing faster than 3 Hz, capped screen shake, respect any reduce-effects setting.

=====================================================================
2. WHAT EXISTS (read first; trust the code)
=====================================================================
- boss.ts (ground boss #1 "khashmrita": BossArena {left,right,floor}, BossState, createBoss/updateBoss/hashBoss, BOSS_RULES with playerHealth 3 and invulnerability 72, EV_BOSS_* events, damageBoss, absorbHit callback), bossArt.ts, bossRender.ts, bossScenery.ts, bossCinematic.ts (untimed dialogue scenes; generalized for solatri).
- air.ts, airBoss.ts, airArt.ts, airRender.ts, airScenery.ts: boss #2 "solatri" aerial fight. Reuse its patterns (phase checkpoints, tuning object, bot tests, pattern validators).
- sim.ts: step(), hashState(), createSim(level, loadout), pendingChest and chooseChest, shields, invuln, bossHits/bossBarrier, fall save, charge/ranged/finisher logic, the aerial branch, how updateBoss is called.
- cards.ts: cardStats(loadout), chestPickCount, rollOffer. run.ts: GAME_VERSION ("15"), SegmentPayload { picks, exitPick }, verifySegment, verifySpeedrun (replays CAMPAIGN_LEVELS in order, carrying the verified loadout).
- level.ts (KHASHMRITA_TRIAL, CAMPAIGN_LEVELS, PRACTICE_LEVELS), stageMechanics.ts (lasers, saws, gates, ziplines, and the one-way Platform primitive if it exists; if it does not, implement it as described in 4.3).
- input.ts: IN_LEFT/RIGHT/UP/DOWN, IN_JUMP, IN_DASH, IN_RANGED (Q), IN_ATTACK (E, tap melee, hold and release charged wave), aim bits, IN_MASK 4095. Do NOT add input bits.
- skins.ts, skinSprites.ts, playerAnimation.ts (the playable characters), audio.ts (the BossTrack music engine built for Solatri; extend it if something is missing), strings.ar.ts, progression.ts, controls.ts, touchControls.ts, render.ts.

=====================================================================
3. NON-NEGOTIABLE RULES
=====================================================================
- Determinism: integer math, no Math.random, no Date. Boss behavior comes from tables, frame counters, parity, and the current sim state. Everything new in the sim goes into hashState (stable field order, like hashBoss).
- Do not change platformer physics constants or existing worlds, cards, boss #1, or Solatri's fight (only the small integration edits listed in section 5).
- Hit-stop, slow-motion, screen shake, chromatic aberration, heat wobble, particles, afterimages and all cinematics are RENDERER-ONLY. Hit-stop and slow-mo are done by the client loop delaying or skipping step() calls and never recording skipped frames. The sim never knows.
- Untimed scenes (dialogue, transitions' cinematics, endings) never enter the input log or the replay clock, same as bossCinematic.ts.
- No unavoidable damage. Every attack telegraphs >= 18 frames (>= 30 for big ones). Every pattern has a verified no-hit solution.
- Mobile and keyboard/gamepad must all work. Cap particles on mobile.

=====================================================================
4. THE BOSS
=====================================================================
4.1 Identity
- Level id "xdream_dark", name "اكس دريم الأسود — البوس الأخير". Final boss, 3 phases, ground fight (the platformer controls: move, jump, dash, melee, charged wave, ranged shot), with the arena changing between phases.
- Until the reveal he is "مجهول" (Unknown): a tall figure in a long tattered hooded cloak (charcoal with purple trim), face fully hidden in the hood's darkness, name plate shows "؟؟؟ مجهول". His look is X Dream's silhouette (use X Dream's default sprite from skins.ts as the base shape), about 1.4x taller than the player.
- After the P2->P3 reveal: the cloak is torn away. Near-black body with purple rim light, X Dream's outfit shapes corrupted, glowing red-orange slit eyes (like the reference of a black pixel figure with orange and red eyes), a dark mist aura and afterimage trail. Name plate: "اكس دريم الأسود". In P3 the eyes burn like flames.
- Signature mood: the LAZY STANCE. Between attack cycles he stands relaxed, hands in pockets, head tilted, one eye flickering, taunting with short speech bubbles. This is also the player's reward window (see 4.4).

4.2 Tuning (one exported object DARK_TUNING; all numbers below are STARTING values)
- Boss HP total 420: P1 420->280, P2 280->140, P3 140->0. Player damage: melee 1, ranged shot 1, charged wave 6; x2 during Lazy Stance; x3 during the Black Sun stun. Target time for a competent player: P1 60-90 s, P2 70-100 s, P3 90-130 s (about 4-5 minutes total). Tune with a bot (see section 10).
- Player: 3 hearts (BOSS_RULES.playerHealth), shields absorb first (existing rules, 72 invuln frames). Cards from the verified loadout apply as in boss #1.
- Death: respawn at the START OF THE CURRENT PHASE (phase checkpoint): boss HP set to that phase's entry value, arena reset, attack cycle restarted, hearts and shields refilled, s.deaths++.

4.3 Engine: the "finale" framework (new files, suggested: dark.ts state and rules, darkAttacks.ts, darkArena.ts, darkArt.ts, darkRender.ts, darkScenery.ts, darkCinematic.ts)
- Add `finale?: FinaleArena` to Level (like boss? and aerial?). Reuse the platformer step (player physics and attacks) and call `updateFinale(...)` the same way updateBoss is called (events, lethal, absorbHit). Add `dark: DarkState | null` to SimState and include it in hashState.
- DarkState: phase (0-2), boss position/velocity/facing, hp, attack machine (attackId, stage, timer), cycleIndex, lazyTimer, hitFlash, invuln, projectiles (typed: dagger, paleDagger, orb, ember, meteor, shard, geyser, pillar, beam; max 64), echo clones, positionHistory ring buffer (player feet position for the last 240 frames), arena state (floor-segment bitmask, crumble timers, moving-platform clocks), tide state (P3), transition state, phaseFrame (frames since the phase started, used to drive platform motion so a phase checkpoint restarts it cleanly), reveal flags, flawless-phase flags.
- Attack scheduling is DATA-DRIVEN: each phase has an ordered cycle list; each attack has telegraph/active/recovery frames. Variants depend on parity or distance, never RNG.
- Floor segments: the arena floor is made of segments (bitmask). A removed segment becomes a pit (lethal below: spikes in the palace/dungeon, lava in the Abyss; Fall Save works). Implement by extending collisionLevel with an arenaMask the same way combat gates work.
- Platform primitive (reuse the one in stageMechanics.ts if present): one-way, top-surface only (land only when falling and the feet were above the top), no side or bottom collision (nobody can be crushed), position a pure function of phaseFrame (integer, ping-pong with `hold` frames at the ends), optional phase on/off, carries the rider by its displacement through the normal collision path, onGround true while riding. Crumble tiles: stable N frames after the first step, flicker 30 frames, gone M frames, then back (state in the hash).
- Transitions (P1->P2, P2->P3) work like pendingChest: when HP crosses the threshold the sim halts with `pendingTransition = n` (boss invulnerable, projectiles cleared). The client plays the untimed cinematic, then completes the transition; the sim swaps the arena and runs a fixed 45-frame landing (invulnerable, input ignored, counted in time). The verifier auto-completes transitions with no input and no picks.
- Echo clones: a clone at delay d draws and collides at positionHistory[now - d]. It fades in for 30 frames (outline only, harmless), then is solid (contact = a hit), lifetime 420 frames, at most 3.
- Reflect system: "pale" projectiles can be reflected by a melee hit or a charged wave and fly back at the boss for 4 damage.
- Practice mode: add the boss to PRACTICE_LEVELS with a phase selector (start at phase 1, 2 or 3 with the correct HP and arena) so I can test each phase directly. Practice runs are never official.

4.4 Vulnerability, rhythm and fairness
- LAZY STANCE: after the last attack of each cycle he vents/relaxes for 70 frames (P1), 60 (P2), 50 (P3). He stays still. Damage x2. A short taunt bubble plays.
- Flawless phase: if the player takes no heart damage during a phase, show a "طور بلا ضربة!" banner and a little bonus line from the boss (cosmetic).
- Bullet language: dark purple/red with a bright core = deadly; pale white-blue = reflectable; yellow outline = shootable and chain-refundable; cyan = the player's.
- Max 64 hostile projectiles. Telegraph rules from section 3.

=====================================================================
5. CAMPAIGN INTEGRATION (do this in PART 4 only)
=====================================================================
- Until Part 4 the boss exists only in PRACTICE_LEVELS, so the official speedrun never breaks.
- Part 4: CAMPAIGN_LEVELS becomes [w1, w2, khashmrita, w3, w4, w5, solatri, xdream_dark]. Update verifySpeedrun's count and its Arabic error message (the five worlds and the three boss fights). Bump GAME_VERSION once (tell me old records become invalid).
- Solatri changes: add "solatri" to the exit-chest logic with the premium chest (5 offered, pick 2, like khashmrita; check hasExitChest in sim.ts and chestPickCount in cards.ts); the pick goes into exitPick of segment 7. Replace Solatri's defeat-scene final "نهاية الحملة" card with a short teaser (the sky darkens and a distant dark silhouette watches) that leads into the final boss's intro scene. Move the "campaign complete" results screen to after the final boss and its ending.
- The final boss has NO chest. finished/finishFrame is set on the killing blow; the ending scenes play after it and are untimed.

=====================================================================
6. PHASES
=====================================================================
PHASE 1 - "مجهول" - THE PALACE (HP 420 -> 280)
Arena: a grand throne hall at night: tall columns, tattered banners, torches, a huge empty throne, a stained-glass window with a dark moon. The floor is 8 segments over a spike pit. Mood: eerie calm, slow, heartbeat music. The boss is veiled; the cloak sways, the hood is black.
Cycle: A1 -> A2 -> A3 -> A4 -> A5 -> Lazy Stance.
- A1 Shadow Step Slash: he vanishes (18 frames), a dark ripple marks the destination for 24 frames, he appears and slashes (box 48x30, 6 active frames), recovery 30. At <= 75% of the phase HP it becomes a double slash.
- A2 Veil Fan: the cloak flares (20-frame telegraph) and fires a 5-dagger fan aimed at the player (speed 2.4 px/frame). Four are deadly, one is PALE: reflect it for 4 damage.
- A3 Chain Pillars: 3 black pillars at marked x positions (40-frame markers). They rise in 12 frames, stay solid for 90 frames (cover and platforms), then shatter into 4 slow shards each.
- A4 Crow Swarm: 5 shadow ravens on sine paths, 1 HP each, a dive at frame 120. Killing one refunds the charged-wave cooldown (chain-style).
- A5 Throne Slam: a leap and slam with shockwaves in both directions (4.3 px/frame, 8 px tall). The segment under him FALLS (a pit for 360 frames, then re-forms). Plan around the missing floor.
Transition 1 (at 280 HP): short dialogue (6.1), cracks race across the floor, the ground shatters, they fall to the dungeon.

PHASE 2 - "الظل" - THE DUNGEON (HP 280 -> 140)
Arena: a deep dungeon with rows of cells in the background, chains, dripping water, torchlight; a wide pit in the middle (spikes below) with a left ledge and a right ledge. Platforms over the pit: A horizontal mover (period 360), B vertical lift (rise 5 tiles, period 300), C central crumble island (stable 120, flicker 30, gone 180). The boss HOVERS above the pit, drifting between heights; ranged shots and charged waves can always hit him, melee works when he comes low or you jump from a platform. Falling = death, so footing is part of the fight.
The veil is torn halfway (at 50% of the phase): rips reveal glowing eyes. He is still named "مجهول" with glitching letters.
Cycle: B1 -> B2 -> B3 -> B4 -> B5 -> B6 -> Lazy Stance (he lands on the central platform for B6).
- B1 Chain Whip: chains burst from the walls at 3 heights (30-frame telegraph), then sweep horizontally for 60 frames.
- B2 Orb Barrage: 8 orbs orbit him for 60 frames, then fire at the player one by one (14 frames apart, speed 2.0). Orbs can be shot (1 HP); a pop refunds the charged-wave cooldown.
- B3 Shadow Echo: 2 clones replaying YOUR path from 90 and 180 frames ago (4.3). Standing still or retracing a path is punished.
- B4 Cage Drop: 3 shadows mark the platforms (36 frames), then cages fall and become walls for 120 frames; a charged wave destroys them.
- B5 Shadow Dash: a dotted line shows the path (30 frames), he dashes across passing through platforms, leaving a flame line for 60 frames.
- B6 Nova: he lands on the center platform and releases a ring of 12 projectiles; it expands in 2 waves.
THE PRISONERS (renderer-only background): the cells hold every playable character from skins.ts plus Khashmrita and Solatri, as small animated sprites (2-frame idle). They react: worried when you take a hit, cheering when you hit the boss, shaking when the floor breaks. Cap the number of animated sprites for performance. Cartoon cages only.
Transition 2 (at 140 HP): the reveal scene (6.2). The veil is torn off by a shockwave, the NAME CARD slams in, the dungeon floor and chains shatter, and they fall into the Abyss.

PHASE 3 - "اكس دريم الأسود" - THE ABYSS (HP 140 -> 0, BERSERK)
Arena: floating basalt islands over lava, chains hanging into the dark, embers, a red sky split by cracks; the revealed boss with burning eyes. He goes berserk: speed x1.25, shorter cycles, faster telegraphs (still >= 18 frames). Heat wobble on the background layers.
THE TIDE (lava cycle, a function of phaseFrame): low (floor safe, 600 frames), rumble (warning 90 frames with glow and a HUD indicator), high (180 frames: only the 3 high platforms are safe), recede. The high platforms are always reachable from the floor in time.
Cycle: C1 -> C2 -> C3 -> C4 -> C5 -> C6 -> Lazy Stance.
- C1 Berserk Combo: 3 telegraphed dashes (red flash 20 frames each) and a slam.
- C2 Hellfire Pillars: a wave of eruptions marching across the floor with 2 safe gaps, combined with the moving platforms.
- C3 Echo Storm: 3 clones (delays 60/120/180).
- C4 Meteor Rain: 3 waves of marked impact circles (40-frame markers); meteors leave slow shards.
- C5 Void Beam: a warning line (40 frames), then a 20 px beam sweeping the arena for 90 frames (speed 2.2 px/frame) while the platforms shift.
- C6 Mirror Guard: for 120 frames he reflects RANGED shots back as hazards; the player must use melee and charged waves.
- C7 BLACK SUN (once, at <= 15% of the HP): the arena darkens and a huge black sun charges for 300 frames. 3 binding crystals appear; break all 3 (charged waves or ranged shots) to cancel it: he is stunned for 180 frames, taking x3 damage. If you fail, the sun releases expanding shock rings that can be dodged by jumping or dashing at the right moment (never unavoidable).
Defeat: hit-stop, slow-mo, light seams crack across his body, time freezes, then the ending scene (6.3).

=====================================================================
6.1 - 6.3 STORY SCENES (dialogue in Arabic, Saudi dialect; use the bossCinematic.ts system, extended with bossId "xdream_dark", the 'seen' skip logic and the player's name)
=====================================================================
6.0 INTRO scene (before the fight; the veiled figure sits on the throne with its back to the player; mist, heartbeat sound):
 1. مجهول: "وصلت أخيراً… كنت أنتظرك من زمان."
 2. {name}: "مين انت؟ وليش مغطّي وجهك؟"
 3. مجهول: "الأسئلة تجي بعدين… الحين خلّني أشوف وش تسوّي."
6.1 After PHASE 1 (very short):
 1. مجهول: "مو سيّئ… بس هذا لسا الإحماء."
 2. {name}: "إحماء؟ كل هالقصر انكسر عليك!"
 3. مجهول: "قصر؟ ههه… انزل معي، أبي أوريك وين صرت."
 Then the floor cracks and breaks; the fall (parallax rushing upward, debris, slow-mo, a landing in the dungeon).
6.2 After PHASE 2 (the REVEAL):
 1. {name}: "هالصوت… أنا أعرفه!"
 2. مجهول: "طبعاً تعرفه… لأني أنت. النسخة اللي دفنتها من خوفك."
 3. (the veil tears off; the NAME CARD slams in with shattering letters) اكس دريم الأسود: "اكس دريم الأسود… هذا اسمي الحين."
 4. اكس دريم الأسود: "وما راح تطلع من هنا بنفس الوجه!"
 Then the dungeon floor breaks again and they fall into the Abyss with fire rushing past.
6.3 ENDING after the defeat: he kneels, the dark body flickering.
 1. اكس دريم الأسود: "كفاية… خلاص… خسرت."
 2. اكس دريم الأسود: "بس قبل لا أختفي… ليش ما تصير شرير معي؟ ندمج ونحكم كل شي سوا."
 A choice with two buttons (keyboard, touch and gamepad): [ أندمج معك ] / [ أرفض ].
 GOOD ENDING (refuse):
  1. {name}: "لا… أنا ما أبي أحكم أحد. أبي أرجّع كل واحد لمكانه."
  2. اكس دريم الأسود: "حتى بعد كل اللي سويته؟… طيب. خذ النور اللي بقى مني."
  3. {name}: "ما راح أنساك. بس المرة الجاية كون صديق."
  Visuals: the dark body dissolves into golden light; the cells open and every prisoner runs out and celebrates; a sunrise over the Abyss turning into green land; credits with all characters dancing. Unlock a cosmetic skin "اكس دريم الذهبي" (with its plane).
 BAD ENDING (accept):
  1. {name}: "…يمكن عندك حق. الخوف هو اللي كان يحدّني."
  2. اكس دريم الأسود: "تعال… وانسَ كل شي خلفك."
  3. {name}: "من اليوم… الظل هو اللي يحكم."
  Visuals: the two shadows merge, the player's character turns black with glowing eyes, a dark crown and a throne, the prisoners watch silently (cartoon, not harmed), a final card "حكم الظل", then a tiny post-credit hint "…هل انتهت القصة؟". Unlock a cosmetic skin "اكس دريم الأسود" (with its plane).
- The choice is saved in progression (flags per ending), never in the sim or replay. Both endings finish the official run normally and lead to the results screen.

=====================================================================
7. ANIMATION BIBLE (make it LEGENDARY; renderer-only, follow the existing sprite pipeline)
=====================================================================
- Boss sprite sets: veiled (cloak sway 6 frames, 4 tatter stages 0-3), lazy stance (hands in pockets, bob, eye flicker, shrug), shadow-step vanish and appear, slash, cast (cloak flare), leap, slam, dash with afterimages, hover, chain/whip pose, orb orbit, dash pose, hurt (white flash plus a tatter), stagger, rage (eyes flame, aura), reveal (veil torn off), kneel, defeat (light seams).
- Cinematic toolkit: hit-stop, slow-mo, camera push-ins and shakes, letterbox bars, vignette, chromatic aberration at hits, heat wobble in the Abyss, embers, dust, debris, slow parallax, light shafts in the palace and dungeon.
- Required "wow" moments: (1) the throne-room entrance with the veiled figure and the heartbeat; (2) the floor-crack propagation and the fall in slow-mo with parallax, twice, each with a different feeling (dungeon: cold and dripping; Abyss: fire rushing); (3) the veil-tear reveal with the name card (letters shatter in, the screen holds for a beat); (4) the berserk transformation (eyes flame, aura roars); (5) the Black Sun charge (a growing black orb sucking particles); (6) the defeat with light seams and a frozen moment; (7) the two endings with distinct color grading (golden sunrise vs deep violet).
- Dramatic UI: boss HP bar with 3 phase marks, name plate (mystery glitch, then revealed), a heart/shield HUD, the "طور بلا ضربة!" banner, a Tide warning indicator in phase 3, speech bubbles with short taunts in Arabic during Lazy Stance.
- Palette: palace deep blue-violet with candle orange; dungeon cold teal-gray with torch orange; Abyss black-red with lava yellow. Match the existing pixel style (1 px dark outline, limited palette per sprite).

=====================================================================
8. MUSIC (original composition, reuse the BossTrack engine in audio.ts; the music mood is NEW, not a copy of Solatri's)
=====================================================================
- A recurring HOOK: a short descending "music-box lullaby" in D minor (root D = midi 50), that grows more menacing each phase. Starting hook (16th grid, semitones above root, [step, semitone, length]; refine by ear):
  Bar 1: [0,19,4] [4,15,4] [8,17,4] [12,14,4]
  Bar 2: [16,15,4] [20,12,4] [24,14,6] [30,7,2]
  Bar 3: [32,19,4] [36,15,4] [40,17,4] [44,20,4]
  Bar 4: [48,19,4] [52,17,4] [56,15,4] [60,14,2] [62,12,2]
  Chords: Dm | Bb | Gm | A (bass roots 0, -4, -7, -5).
- Tracks: "dark_intro" (ambient, 70 bpm, heartbeat kick, low drone, hook fragments on a music box); "dark_p1" (92 bpm, sparse: music box hook, low pad, soft heartbeat drums, eerie); "dark_p2" (124 bpm, chains and metal percussion from noise, pulsing bass, a 16th arp, the hook on a detuned square); "dark_p3" (168 bpm, full intensity: organ-like square chords, double-time kick, fast arp, the hook in octaves, a descending bass run); "dark_reveal" sting (a noise burst plus a low saw hit with a reverse riser); "dark_black_sun" (a rising tension loop with a low pulse); "dark_good" (the hook in D major, warm, 100 bpm); "dark_bad" (the hook slowed to 60 bpm, low, detuned, ominous).
- Phase switches happen on a bar boundary with a 2-bar riser. Duck the music about 30% during dialogue. Add stingers: phase change, reveal, floor-break crack, tide warning, orb pop, reflect, Black Sun charge, defeat.
- Each part adds the music for its own phase.

=====================================================================
9. DIFFICULTY (hard, fair, fun)
=====================================================================
- A good player should beat it in about 5-15 attempts overall. Phase checkpoints keep retries fun.
- Every phase teaches its signature (reflect in P1, platform footing and echo in P2, tide and mirror guard in P3), tests it, then combines it.
- No cheap deaths: platforms are always reachable, pits give a visible warning, every projectile is readable.

=====================================================================
10. VERIFICATION (tests)
=====================================================================
- Determinism: identical inputs give an identical hashState, including transitions and clones.
- A heuristic bot beats each phase in practice mode; report the time and hits taken and tune DARK_TUNING.
- Pattern and platform validator: a time-space search proves there is a no-hit path for each attack and that every moving platform and crumble tile can be used safely.
- Replay round-trip: record the bot, replay() gives the same final hash, and verifySpeedrun accepts an 8-segment payload (Part 4).
- Transitions auto-complete in the verifier with no input; a death in each phase restarts at that phase; falling into the pit and Fall Save work; shields and bossBarrier work.
- Cinematic and ending scenes never call step() or recorder.push(); both endings save their flag; the skin unlocks work.
- Performance: projectile cap, particle caps, the prisoners' sprite cap. All existing tests stay green.

=====================================================================
11. THE FOUR PARTS
=====================================================================
PART 1 - FOUNDATION AND PHASE 1
 - Section 0.1 files. The finale framework (4.3), DARK_TUNING, player damage rules, lazy stance, phase checkpoint, practice entry with a phase selector. Phase 1: the palace arena, the veiled boss art v1 (cloak, lazy stance, attack poses), A1-A5, floor segments and the fall pit, pale-dagger reflect, the HUD with the mystery name plate, the intro scene (6.0), "dark_intro" and "dark_p1" music, tests for all of it.
 - Done when: Phase 1 is fully playable from practice mode and beatable by the bot.
PART 2 - PHASE 2 AND THE FIRST FALL
 - Transition system (pendingTransition) wired through sim and verifier. The P1->P2 dialogue and the floor-break fall cinematic. The dungeon arena, moving platforms, the crumble island, the position history and echo clones, B1-B6, the veil tatter stages, the animated prisoners background, "dark_p2" music, tests.
 - Done when: P1 -> P2 plays end to end in practice mode and phase 2 is beatable by the bot.
PART 3 - PHASE 3 AND THE REVEAL
 - The P2->P3 reveal cinematic with the name card, the second fall, the Abyss arena and the tide, the revealed boss art, berserk, C1-C7 including the Black Sun, mirror guard, "dark_p3", "dark_reveal" and "dark_black_sun" music, the defeat cinematic, tests.
 - Done when: the whole fight, intro to defeat, is playable in practice mode.
PART 4 - ENDINGS, CAMPAIGN INTEGRATION AND POLISH
 - The ending scene with the choice and both endings, flags, skins and their planes, the ending music; campaign integration (section 5); Solatri's chest and teaser; full verification including an 8-segment speedrun; tuning with the bot; a performance pass; a final legendary-animation polish pass; the final report.
 - Done when: everything in section 12 is true.
If time runs short within a part: finish the playable gameplay first, then the cinematics, then the polish. Never leave the game broken.

=====================================================================
12. DEFINITION OF DONE
=====================================================================
The campaign ends with a legendary 3-phase final boss, both endings work, the official speedrun verifies 8 segments, all tests pass, and docs/dark-boss/PROGRESS.md is complete. My final report in ARABIC covers: what was built per part, tuning values and bot fight times, known risks, what I should playtest and tune, and a final handoff prompt if any work remains.