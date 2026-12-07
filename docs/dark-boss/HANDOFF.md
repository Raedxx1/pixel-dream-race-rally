# تقرير التسليم — البوس الأخير xdream_dark (اكس دريم الأسود)

## الحالة العامة
- المستودع: Raedxx1/pixel-dream-race-rally (مشروع Lovable، TanStack Start + Canvas 2D).
- آخر commits: b66aebd (الجزء 1) و a8b72a0 (تنظيف ملاحظة).
- المواصفات الكاملة حرفياً: docs/dark-boss/MASTER_PROMPT.md — اقرأه أولاً، القسم 11 (الأجزاء الأربعة) والقسم 12 (تعريف الانتهاء).
- سجل التقدم: docs/dark-boss/PROGRESS.md — حدّثه بعد كل commit.

## ما قبل البوس الأخير (شغل سابق)
1. نظام البطاقات والصناديق (Roguelike) داخل السبيد رن الرسمي: src/game/cards.ts (14 بطاقة، تكديس حتى 2، rollOffer حتمي mulberry32)، دروع حتى 3 + invuln 72 فريم، صناديق نهاية المرحلة/الساحات/البوس، picks و exitPick في SegmentPayload، GAME_VERSION = 11.
2. إصلاح: البطاقات كانت تضيع عند الانتقال للمرحلة التالية في التدريب — src/game/progression.ts (nextLevelLoadout).
3. إصلاح: انهيار صندوق خشمريتا (5 اختر 2) — ChestOverlay يثبّت نسخة الحمولة عند الفتح، وزر الداش لا يرجع للمنيو في شاشة levelDone.
4. البوس الثاني سولاتري موجود في level.ts (SOLATRI_TRIAL) ضمن CAMPAIGN_LEVELS.

## الجزء 1 — منتهي ✅
- src/game/dark.ts: FinaleArena, DarkState, DARK_TUNING (phaseHp 420/280/140، builtPhases=1، lazy 70/60/50، 8 مقاطع أرضية segX0=48 segW=48، pit 360)، الدورة slash→fan→pillars→crows→slam→lazy، damageDark (ضعف في lazy)، reflectDarkShot (4 ضرر)، killCrow (يصفّر finisherCooldown)، darkCollisionTiles، hashDark. أحداث EV_DARK_REFLECT/FLOOR/CLEAR = 1<<28/29/30.
- sim.ts: s.dark، absorbBossHit، فرع finale (clear ⇒ finished بدون صندوق)، ريسباون عند بداية الطور، داخل hashState.
- level.ts: xdreamDark(startPhase)، XDREAM_DARK_TRIAL ضمن PRACTICE_LEVELS فقط.
- الرسم/الصوت: darkArt.ts، darkRender.ts، bossCinematic.ts (bossId "xdream_dark")، audio.ts (dark_intro, dark_p1)، رموز --dark-* في styles.css.
- الاختبارات: src/test/dark.test.ts 10/10، src/test/darkBot.ts (البوت يفوز بالطور 1 بحوالي 4325 فريم، ضربتين، 0 موت). المجموع 202/202، typecheck نظيف، فحص متصفح للحلبة بدون أخطاء.
- ملاحظة: «اختيار الطور» في التدريب (مذكور في مواصفات الجزء 1) غير مضاف كواجهة بعد — xdreamDark(startPhase) جاهزة، أضف XDREAM_DARK_PRACTICE للأطوار 2 و3 عند بنائها.

## الجزء 2 — منتهي ✅ (2026-12-07)
التفاصيل الكاملة (ملفات، ثوابت، قرارات، اختبارات) في PROGRESS.md قسم "Part 2 — completed work". الخلاصة:
- نظام الانتقال: `SimState.pendingTransition` + `completeTransition(level, s)` في sim.ts، والـ verifier و`replay` يكملونه بدون إدخال. هبوط ثابت 45 فريم.
- الطور 2 (الزنزانة): حفرة في الوسط (pitMask)، منصة أفقية A، مصعد B، جزيرة متفتتة C، البوس يحلّق. الدورة: whip → orbs → echo → cages → dash → nova → lazy.
- مشهد السقوط `fall1` في bossCinematic.ts و darkRender.ts، خلفية السجناء، مراحل تمزق العباءة، موسيقى `dark_p2`.
- اختيار الطور في التدريب: `XDREAM_DARK_P2` (id: xdream_dark_p2).
- البوت: الطور 1 ≈ 72 ث، الطور 2 ≈ 29 ث بدون أي ضربة. 214 اختبار ناجح.

## المتبقي
- الجزء 3: سينمائية الكشف وبطاقة الاسم، السقوط الثاني، حلبة الهاوية والمد (tide)، رسم البوس المكشوف، berserk، C1-C7 (منها الشمس السوداء)، mirror guard، موسيقى dark_p3/dark_reveal/dark_black_sun، سينمائية الهزيمة. builtPhases = 3.
- الجزء 4: النهاية مع الاختيار والنهايتين، flags والسكنات، دمج الحملة: CAMPAIGN_LEVELS = [w1, w2, khashmrita, w3, w4, w5, solatri, xdream_dark]، تحديث عدد verifySpeedrun ورسالته العربية، رفع GAME_VERSION مرة واحدة (السجلات القديمة تصير غير صالحة)، صندوق سولاتري والتشويقة، ضبط بالبوت، أداء، تلميع، التقرير النهائي بالعربي.

## قواعد لازم تُحترم
- المحاكاة حتمية: أعداد صحيحة فقط (1px = 256)، 60 خطوة/ث، بدون Math.random/Date في src/game للمحاكاة. كل حالة جديدة تدخل hashState.
- الرسم والصوت والسينمائيات في الـ renderer فقط ولا تغيّر الإعادة؛ أوقف التسجيل والمحاكاة معاً أثناء المشاهد. الحوار يتقدّم بمؤشر سطر صريح.
- البوس يبقى في PRACTICE_LEVELS فقط حتى الجزء 4.
- الاختبار: bunx vitest run --maxWorkers=2. الفحص: oj typecheck -b --noEmit.
- التقارير للمستخدم بالعربي، وتسليم تراكمي بنهاية كل جزء.

## برومبت جاهز للذكاء الاصطناعي التالي
> You are continuing the final boss "xdream_dark" in repo Raedxx1/pixel-dream-race-rally. First read docs/dark-boss/MASTER_PROMPT.md (full spec; sections 11 and 12 are the contract), docs/dark-boss/PROGRESS.md (cumulative ledger with every file, constant and decision) and docs/dark-boss/HANDOFF.md. Parts 1 and 2 are DONE and committed (214 tests pass, typecheck clean). Start Part 3 exactly as section 11 says. Reuse the Part 2 machinery: pendingTransition/completeTransition for P2→P3 (add a "fall2" cinematic kind for the reveal and name card, and turn the temporary "defeat" scene back into the real defeat), darkMechanics for platforms, the rollout planner in src/test/darkBot.ts (it already handles any phase >= 1). Replace the placeholder DARK_CYCLES[2], set builtPhases = 3, add XDREAM_DARK_P3 to XDREAM_DARK_PRACTICE. Keep the deterministic integer sim, put every new state in hashDark, keep the boss practice-only until Part 4, report to the user in Arabic, update PROGRESS.md after every commit and write a cumulative handoff at the end of the part.


---

## تحديث — الجزء 3 منتهي ✅ (2026-12-07)
هذا القسم يحدّث ما فوقه؛ قسم «المتبقي» والبرومبت القديم أعلاه صارا قديمين.
- الطور 3 (الهاوية) كامل في المحاكاة: جزر بازلت، مدّ الحمم (darkTide)، الدورة combo → hellfire → storm → meteor → beam → mirror → lazy، والشمس السوداء مرة واحدة عند hp ≤ 63 مع ثلاث بلورات؛ كسرها كلها يصعقه (ضرر ×3). builtPhases = 3 و XDREAM_DARK_P3 في قائمة التدريب.
- مشهد الكشف `fall2` (الاسم في السطر الثالث ثم السقوط)، ومشهد الهزيمة الراكع `defeat`، وموسيقى dark_reveal / dark_p3 / dark_black_sun.
- البوت: ما يطلق رصاص عادي أثناء المرآة، ويصوّب على البلورات أثناء الشمس السوداء. يفوز بالطور 3 بدون أي ضربة في ≈21 ث.
- الاختبارات: dark.test.ts 34 اختبار، المجموع 226/226، typecheck نظيف. فحص متصفح للطور 3 بدون أخطاء.
- التفاصيل الكاملة في PROGRESS.md قسم "Part 3 — completed work".

## المتبقي الآن
- الجزء 4 فقط: النهاية مع الاختيار والنهايتين، flags والسكنات، دمج الحملة (CAMPAIGN_LEVELS ينتهي بـ xdream_dark، عدد verifySpeedrun 8)، رفع GAME_VERSION مرة واحدة، صندوق سولاتري والتشويقة، ضبط بالبوت (الطور 3 قصير: ≈21 ث للبوت)، أداء، تلميع، التقرير النهائي.
- لم يُشاهد باليد في المتصفح: المد العالي، الشمس السوداء، مشهد الكشف.

## برومبت جاهز للذكاء الاصطناعي التالي (الجزء 4)
```
You are continuing the final boss "xdream_dark" (اكس دريم الأسود) in repo Raedxx1/pixel-dream-race-rally, branch main, last commit "Final boss part 3: bot, tests and ledger". The game is a TypeScript platformer with a deterministic 60 Hz integer simulation (1 px = 256 subpixels) in src/game, a Canvas 2D renderer, and replay verification that shares the same files.

First read docs/dark-boss/MASTER_PROMPT.md (full spec; sections 11 and 12 are the contract), docs/dark-boss/PROGRESS.md (cumulative ledger: every file, constant, decision and test) and docs/dark-boss/HANDOFF.md. If you cannot read the repo, ask me to paste them.

Status: Parts 1, 2 and 3 are DONE and committed. 226 tests pass (bunx vitest run --maxWorkers=2; dark.test.ts takes about 2 minutes), typecheck clean (oj typecheck -b --noEmit). Part 4 is NOT STARTED.

Done so far, by all previous AIs:
- Part 1: src/game/dark.ts (FinaleArena, DarkState, DARK_TUNING, phaseHp 420/280/140, updateFinale, damageDark, reflectDarkShot, killCrow, darkCollisionTiles, hashDark; events EV_DARK_REFLECT/FLOOR/CLEAR = 1<<28/29/30). Phase 1 cycle slash, fan, pillars, crows, slam, lazy (x2 damage). sim.ts finale branch, phase-checkpoint respawn. level.ts xdreamDark(startPhase), XDREAM_DARK_TRIAL. darkArt.ts, darkRender.ts, bossCinematic.ts (bossId "xdream_dark"), audio dark_intro/dark_p1.
- Part 2: SimState.pendingTransition + completeTransition(level, s); verifySegment and replay complete transitions with no input; 45-frame landing. Dungeon arena (pitMask 0b11000011, platform A, lift B, crumble island), hovering boss, cycle whip, orbs, echo, cages, dash, nova, lazy. Cinematic "fall1", music dark_p2, XDREAM_DARK_P2.
- Part 3: builtPhases = 3. Abyss arena (two low steps, two high islands, one drifting island), darkTide (low 600, rumble 90, high 180, recede 30, top 44 px), grounded boss, cycle combo, hellfire, storm, meteor, beam, mirror, lazy. Black Sun once at hp <= 63: 300-frame charge, boss intangible, three crystals at (96,128) (240,52) (384,128); breaking all three gives a 180-frame stun at x3 damage, failing gives three shock rings. Mirror guard returns plain shots as daggers; melee and the charged wave still land. New hashed state: crystals, sunDone. Cinematic "fall2" (reveal, name on the third line, then the fall), "defeat" is the kneeling scene only. Music dark_reveal, dark_p3, dark_black_sun. XDREAM_DARK_P3 (id xdream_dark_p3) in XDREAM_DARK_PRACTICE.
- Tests: src/test/dark.test.ts (34), src/test/darkBot.ts. The bot uses a heuristic in phase 1 and a rollout planner on copies of the real sim from phase 2 on; attackOverlay holds ranged shots during the mirror and aims at sunTarget (nearest armed crystal) during the Black Sun. Bot times: phase 1 about 72 s, phase 2 about 29 s, phase 3 about 21 s, phases 2 and 3 with zero hits.

Do Part 4 exactly as MASTER_PROMPT section 11 says: the ending with the choice and both endings, flags and skins, campaign integration (CAMPAIGN_LEVELS ends with xdream_dark, verifySpeedrun expects 8 segments and its Arabic message is updated), bump GAME_VERSION once (it is "15" in run.ts) and reject older recordings, Solatri's chest and the teaser, tuning with the bot (phase 3 is short: consider phaseHp[2], stunMult, blackSun.stun, lazy[2]), performance, polish, and the final report in Arabic. Also look by hand at the high tide, the Black Sun and the reveal scene in a browser; they were only covered by tests.

Rules: integer-only deterministic sim, no Math.random or Date in sim code, every new state in hashDark/hashState; rendering, audio and cinematics never change the replay; pause recording and simulation together during scenes; dialogue advances by an explicit line index. Report to the user in Arabic, keep code and commits in English, do not ask questions, update PROGRESS.md (append-only) after every commit and write a cumulative handoff at the end.
```


---

## تحديث — الجزء 4 (2026-12-07)
هذا القسم يحدّث كل ما فوقه.
- البوس الأخير صار المدخل الثامن في الحملة: [w1, w2, khashmrita, w3, w4, solatri, w5, xdream_dark]، بدون صندوق. GAME_VERSION = "16".
- قرار مخالف للمواصفات: بقي ترتيب solatri قبل w5 كما في الكود (المواصفات تذكر w5 قبل solatri) لأن عروض الصناديق مربوطة برقم المرحلة.
- النهاية: مشهد الهزيمة ينتهي باختيار [أرفض] / [أندمج معك]، ثم نهاية طيبة أو نهاية الظل، وكل نهاية تحفظ علمها على الجهاز وتفتح شخصيتها (الذهبي / الأسود) مع طيارتها.
- سولاتري: سطر تشويقي خامس في مشهد هزيمته (نص فقط).
- الاختبارات 238/238، typecheck نظيف. التفاصيل والمتبقي في PROGRESS.md قسم "Part 4 — completed work" و "Remaining work".

## برومبت جاهز للذكاء الاصطناعي التالي (تلميع بعد الجزء 4)
```
You are polishing the final boss "xdream_dark" (اكس دريم الأسود) in repo Raedxx1/pixel-dream-race-rally, branch main, last commit "Final boss part 4: endings and campaign integration". TypeScript platformer with a deterministic 60 Hz integer simulation (1 px = 256 subpixels) in src/game, a Canvas 2D renderer, and replay verification that shares the same files.

First read docs/dark-boss/MASTER_PROMPT.md (full spec), docs/dark-boss/PROGRESS.md (cumulative ledger: every file, constant, decision and test) and docs/dark-boss/HANDOFF.md. If you cannot read the repo, ask me to paste them.

Status: Parts 1-4 are committed. 238 tests pass (bunx vitest run --maxWorkers=2; dark.test.ts takes about 2 minutes), typecheck clean (oj typecheck -b --noEmit).

Done so far, by all previous AIs:
- Part 1: src/game/dark.ts (FinaleArena, DarkState, DARK_TUNING, phaseHp 420/280/140, updateFinale, damageDark, reflectDarkShot, killCrow, darkCollisionTiles, hashDark; events EV_DARK_REFLECT/FLOOR/CLEAR = 1<<28/29/30). Phase 1 cycle slash, fan, pillars, crows, slam, lazy (x2 damage). sim.ts finale branch, phase-checkpoint respawn. level.ts xdreamDark(startPhase). darkArt.ts, darkRender.ts, bossCinematic.ts (bossId "xdream_dark"), audio dark_intro/dark_p1.
- Part 2: SimState.pendingTransition + completeTransition(level, s); verifySegment and replay complete transitions with no input; 45-frame landing. Dungeon arena, hovering boss, cycle whip, orbs, echo, cages, dash, nova, lazy. Cinematic "fall1", music dark_p2, XDREAM_DARK_P2.
- Part 3: builtPhases = 3. Abyss arena, darkTide (low 600, rumble 90, high 180, recede 30, top 44 px), cycle combo, hellfire, storm, meteor, beam, mirror, lazy. Black Sun once at hp <= 63 (300-frame charge, three crystals, 180-frame stun at x3 damage, or three shock rings). Mirror guard returns plain shots. Hashed: crystals, sunDone. Cinematic "fall2", music dark_reveal/dark_p3/dark_black_sun, XDREAM_DARK_P3.
- Part 4: CAMPAIGN_LEVELS = [w1, w2, khashmrita, w3, w4, solatri, w5, xdream_dark] (existing order kept on purpose; the spec lists w5 before solatri), GAME_VERSION "16", verifySpeedrun expects 8 entries, no chest for the final boss. bossCinematic: "defeat" = 2 lines + choice slot (cinematicChoice, skipToChoice), "ending_good" (3 lines + card), "ending_bad" (3 lines + 2 cards), cinematicCard, endingScene. progression.ts: ending flags in localStorage key xdm-dark-endings-v1. skins.ts: reward skins gold (requires good) and shadow (requires bad), BASE_SKINS; planes in airArt.ts. GameCanvas: choice buttons, chooseEnding, locked skins. darkRender drawEnding. audio dark_good/dark_bad. Solatri defeat has a fifth teaser line.
- Tests: src/test/dark.test.ts (40), src/test/darkBot.ts (heuristic in phase 1, rollout planner from phase 2; holds ranged shots during the mirror, aims at crystals during the Black Sun). Bot times: phase 1 about 72 s, phase 2 about 29 s, phase 3 about 21 s.

Remaining work, in order, each with its acceptance check:
1. Play the whole fight to a win in a browser and confirm the choice buttons, both endings, the skin unlocks and the results screen. Fix anything that differs from MASTER_PROMPT 6.3.
2. Play an official 8-entry speedrun signed in and confirm the server accepts it; add an automated 8-segment verifySpeedrun test if world bots can be built.
3. Tune phase 3 with human play (phaseHp[2], stunMult, blackSun.stun, lazy[2], combo); keep every telegraph >= 18 frames and the bot's no-hit proof green. Any rule change needs another GAME_VERSION bump.
4. Polish from MASTER_PROMPT sections 7 and 8: hit-stop and slow-mo on the killing blow (client loop only), stingers, Solatri teaser visuals, a longer good-ending credits scene, a phone performance pass.
5. Decide whether the final boss needs a longer limit than MAX_LEVEL_FRAMES (10 minutes per entry).

Rules: integer-only deterministic sim, no Math.random or Date in sim code, every new state in hashDark/hashState; rendering, audio, cinematics and endings never change the replay; pause recording and simulation together during scenes; dialogue advances by an explicit line index. Report to the user in Arabic, keep code and commits in English, do not ask questions, update PROGRESS.md (append-only) after every commit and write a cumulative handoff at the end.
```

---

## تحديث — تلميع بعد الجزء 4 (2026-12-07)
- الطور 3 أطول (صحة 180 بدل 140، الشمس السوداء عند 82). GAME_VERSION = "17".
- تجميد وتبطيء بصري للضربة الأخيرة، مؤثر صوتي لتكسّر الأرض، إظلام السماء في تشويقة سولاتري، ومهلة 20 دقيقة للبوس الأخير في السبيد رن.
- المتبقي: فحص يدوي في المتصفح للاختيار والنهايتين والمد العالي والشمس السوداء ومشهد الكشف.
