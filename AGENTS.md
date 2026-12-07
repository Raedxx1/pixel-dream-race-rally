<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Game architecture
- MobileControls owns pointer IDs; TouchInputs feeds fixed-step bits only. Keep touch preferences local and out of replays to preserve verification.
- Render an edge-to-edge, aspect-aware viewport at display density with unsmoothed sprites; adapt camera, aim and video fitting without changing replay rules.
- Use CAMPAIGN_LEVELS for play and verification: the boss is a separate replay after world two. boss.ts owns combat/hash state; cinematics and rendering are untimed. Pause recording and simulation together during scenes.
- Cinematic dialogue uses an explicit line index advanced by click or fresh confirm presses; elapsed time animates visuals only, preventing reading speed from changing the replay clock.
- Finalize stage/run completion only after the boss outro clears; keep play active during the scene so controls, animation, and untimed recording remain consistent in both modes.
- Enemy visuals use pure pixel painters and browser-cached canvases; render state and facing from the simulation without external sprite downloads or changes to combat rules.
- Enemy attacks share ENEMY_COMBAT timings, punch geometry and locked aim from the integer simulation; terrain checks and active parries keep visible warnings faithful to collision. Bump GAME_VERSION when replay rules change and reject recording rows from older versions rather than reinterpreting them.
- Add cosmetic characters through the existing pure skin registry and pixel painters; shared eight-phase sprite caching and pose selection integrate previews and gameplay for every character, including the original, without changing simulation rules.
- Select player action poses through the read-only cosmetic PlayerAnimation tracker and reshape body parts in the shared painter; event-relative phases and pose-matched ghosts keep wall moves, slides and transitions consistent without touching replay rules.
- Keep the existing TanStack Start shell and use Canvas 2D for gameplay with framework-independent fixed-step simulation modules; browser replay and server verification must share identical rules.
- Use Lovable Cloud for authenticated persistence and server functions for run verification when the backend milestone begins; the deployed runtime cannot host Express or native SQLite.
- Keep cosmetic rendering and audio separate from deterministic integer simulation; visual randomness must never change official run results.
- Simulation lives in src/game (sim.ts, level.ts, input.ts, recorder.ts): pure TS, integer subpixels (1px=256), no React/DOM imports — so the server can replay the same files later.
- Renderer (src/game/render.ts) only reads sim state and per-step event flags; cosmetic randomness stays there.
- Input logs are one byte per fixed step, RLE-encoded; hashState() is the replay comparison key.
- Levels are composed with the segment Builder in src/game/level.ts (gap ≤4, dashGap ≤7, step ≤2, bombWall ≤4, spring ≤9 tiles) so every layout stays within movement limits; tune limits there, not per level.
- Build stage challenges with Builder relay/laser/saw segments and pure stageMechanics; fixed-step hazards use swept player collision, closed gates feed every collision path, and switch progress restores the checkpoint snapshot on death so suicide cannot skip a required route.
- Relay switches sit above low-entry, three-tile wall shafts; complete replay tests must observe wall-jump events so ordinary double jumps cannot substitute for the requested wall routes.
- Author compact worlds as distinct segment sequences rather than cumulative tier copies; validate authored encounters in place so safe checkpoint spacing cannot discard intended enemies.
- Ziplines use integer swept movement in shared simulation; combat seals track their own authored enemy group and checkpoint mask, never cumulative kills, so unrelated kills or respawn cannot bypass a seal.
- Build parkour as small floating landings above continuous spike beds, validate complete world input replays, and guard Builder capacity so longer challenges cannot silently lose their goals.
- Speedrun = one sim/input log per campaign entry including bosses; sum finish frames and pause between entries.
- World look lives in THEMES in src/game/render.ts keyed by Level.theme; sim never reads theme.
- World scenery palettes are CSS semantic painter tokens read lazily by the browser renderer; cached pointed arches and stage ornamentation never enter replay rules.
- StageAnimation tracks switch activation in renderer-owned history; visual dissolves open collision immediately and reset on replay restart, with stage colors sourced from CSS painter tokens.
- Audio lives in src/game/audio.ts (WebAudio synth, one track per ThemeId + menu); GameCanvas maps sim event flags to sfx so audio never touches the sim.
- StageAudio filters ambient platform/plume cues by player proximity and spaces platform cues; it reads stage timing without changing simulation or replay events to prevent distant cycles from flooding audio.
- Boss exit rewards use shared chest rules and follow the outro so both play modes and replay agree.
- The old bomb button is now a mid-air double jump on the jump key (EV_BOMB still marks it); bombWall heights rely on C.bombV.
- Official runs require an authenticated profile, a server-created run and canvas video; replay every campaign entry before marking pending.
- Approved results are public one-per-player; pending videos are private to their owner and reviewers, and moderator decisions go through the transactional review_speedrun RPC with audit history.

- Combat state stays in sim; painters only read it.
- Aerial scenery uses renderer-owned elapsed time shared by dialogue and combat; pause freezes it, and reduced motion keeps gentle drift without flashes. This prevents simulation pauses or scene changes from freezing or jumping the background.
- Keep aerial scenery positions fractional, building details locally anchored, and flags on the skyline loop with independent cloth waves; this avoids pixel-step judder and flickering details without altering replay rules.
- xdream_dark: src/game/dark.ts; spec+ledger in docs/dark-boss/. It is the last CAMPAIGN_LEVELS entry (appended after the list is declared so earlier entries keep their chest-seed index) and has no chest.
- Final-boss endings are cosmetic and device-local: the choice lives in bossCinematic scenes and progression.ts flags, never in sim, replay or run payloads; reward skins declare `requires` and stay out of BASE_SKINS.
