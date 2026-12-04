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
- Keep the existing TanStack Start shell and use Canvas 2D for gameplay with framework-independent fixed-step simulation modules; browser replay and server verification must share identical rules.
- Use Lovable Cloud for authenticated persistence and server functions for run verification when the backend milestone begins; the deployed runtime cannot host Express or native SQLite.
- Keep cosmetic rendering and audio separate from deterministic integer simulation; visual randomness must never change official run results.
- Simulation lives in src/game (sim.ts, level.ts, input.ts, recorder.ts): pure TS, integer subpixels (1px=256), no React/DOM imports — so the server can replay the same files later.
- Renderer (src/game/render.ts) only reads sim state and per-step event flags; cosmetic randomness stays there.
- Input logs are one byte per fixed step, RLE-encoded; hashState() is the replay comparison key.
- Levels are composed with the segment Builder in src/game/level.ts (gap ≤4, dashGap ≤7, step ≤2, bombWall ≤4, spring ≤9 tiles) so every layout stays within movement limits; tune limits there, not per level.
- Speedrun = one sim + input log per world; the run total is the sum of per-world finish frames (timer pauses between worlds).
- World look lives in THEMES in src/game/render.ts keyed by Level.theme; sim never reads theme.
- Audio lives in src/game/audio.ts (WebAudio synth, one track per ThemeId + menu); GameCanvas maps sim event flags to sfx so audio never touches the sim.
- The old bomb button is now a mid-air double jump on the jump key (EV_BOMB still marks it); bombWall heights rely on C.bombV.
- Official runs require an authenticated profile, an active server-created run row, and a canvas MediaRecorder video; server submission replays all five input logs before marking the run pending.
- Approved results are public one-per-player; pending videos are private to their owner and reviewers, and moderator decisions go through the transactional review_speedrun RPC with audit history.
