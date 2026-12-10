# Ma Sói Online — Architecture & Engine Contract

Author: Claude (design/review). Implementer: Codex.
Rule sources, in precedence order:
1. `docs/MA_SOI_ONLINE_RULESET_v3.1.md` — online defaults (wins where it differs).
2. `docs/MA_SOI_SPECIFICATION_v3.md` and `docs/MA_SOI_ROLES_v3.md` — everything v3.1 does not mention.
3. `docs/DECISIONS.md` — Claude's resolutions of gaps. If a rule is in none of these, STOP and leave a `// TODO(rules):` comment; never invent rules from other Werewolf variants.

The owner chose: **v3.1 behaviour is default; v3.0 behaviour for ties, vote change and night timers is a host option.**

---

## 1. Repository layout (npm workspaces, TypeScript strict, ESM)

```
werewolf/
  package.json            # workspaces: packages/*
  tsconfig.base.json
  vitest.workspace.ts
  docs/
  packages/
    shared/   @masoi/shared   types, protocol (client<->server messages), role catalogue metadata (names VI/EN, faction, strength, noise level), settings schema + defaults, preset role sets
    engine/   @masoi/engine   PURE deterministic rules engine. No I/O, no timers, no Date.now(), no Math.random(). 100% of game rules live here.
    server/   @masoi/server   Node.js WebSocket server: rooms, sessions, timers, persistence (SQLite), bots, information filtering transport, serves built web client
    client/   @masoi/client   Vite + TypeScript UI (Canvas/SVG self-drawn art). Built once, used by Electron AND as the browser/mobile version
    desktop/  @masoi/desktop  Electron shell that loads the built client; electron-builder config (.exe NSIS, .dmg)
```

Tooling: Node 22, TypeScript 5, Vitest, `ws`, `better-sqlite3`, Vite, Electron, electron-builder. No UI framework is required; plain TS + DOM + Canvas is preferred (small bundle, full control of art). Lint with `tsc --noEmit`.

## 2. Engine contract (`@masoi/engine`)

```ts
createGame(input: { gameId: string; seed: string; settings: GameSettings; seats: SeatInput[] /* ordered, locked */ ; now: number }): EngineResult
applyCommand(state: GameState, cmd: Command, ctx: { now: number }): EngineResult   // validate → apply atomically → events
tick(state: GameState, ctx: { now: number }): EngineResult                         // deadlines (vote/discussion/night timeouts)
viewFor(state: GameState, viewer: ViewerId /* playerId | 'HOST' */): PlayerView     // InformationManager — the ONLY thing the server sends
pendingDeadline(state): number | null                                              // so the server knows when to call tick()

type EngineResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: RejectCode; message: string }
```

Rules:
- `GameState` is plain JSON (serialisable, persisted as-is). Never mutate the input; return a new state (use structuredClone + mutate the clone).
- Randomness: seeded PRNG stored in state (`rng: { seed, counter }`), e.g. sfc32/mulberry32. Same inputs ⇒ same outputs. Tests rely on this.
- Invalid command ⇒ `{ ok:false }`, state untouched (spec §27).
- Every state change appends to `state.log` (internal event log, full detail, never sent to players except post-game if SHOW_HISTORY, filtered by visibility).
- Role logic lives in role definitions (`engine/src/roles/<role>.ts`) registered in a RoleRegistry; managers call hooks. Avoid `if (role === 'X')` scattered across managers; a hook table is fine.

### 2.1 Modules (files under `engine/src/`)
`state.ts` (types), `rng.ts`, `roles/registry.ts` + one file per role, `setup.ts` (validation, role assignment, Drunk pick), `noise.ts`, `night.ts` (task building, dependency resolution, night resolution), `death.ts` (Death Queue), `vote.ts` (discussion, voting, judgment, revote), `victory.ts`, `relationships.ts` (lovers, twins, cult, doppelganger link), `view.ts` (InformationManager), `host.ts` (remove player), `engine.ts` (public API, phase machine).

### 2.2 Phases
`NIGHT → (NIGHT_DEATH_TRIGGERS) → DAWN(VictoryCheck A) → DAY_DISCUSSION → VOTING → [REVOTE] → [JUDGMENT] → (DAY_DEATH_TRIGGERS) → VictoryCheck B → NIGHT … → GAME_END`

- Victory is checked ONLY at the two checkpoints, after the Death Queue is empty and all death-trigger prompts (Hunter shot) are answered.
- `DAWN` is not a waiting phase: the engine resolves the night, publishes the dawn report (who died; roles only if REVEAL) and moves to `DAY_DISCUSSION` (or `GAME_END`) in the same command.
- `NIGHT_DEATH_TRIGGERS` / `DAY_DEATH_TRIGGERS`: only exists while a dead Hunter has an unanswered shot prompt.

### 2.3 Player model
```
PlayerState { id, seat, name, isBot, status: 'ALIVE'|'DEAD'|'REMOVED', connected,
  baseRole, effectiveRole, baseFaction, currentFaction,
  roleState: { usesRemaining, flags… }, inCult, loverId, twinId, doomed, revealedMayor, … }
```
- `effectiveRole` differs from `baseRole` for Drunk (picked at setup) and Doppelganger (after copy). The player only ever sees `effectiveRole` (Drunk does not know it is Drunk — v3.1 §11).
- `currentFaction`: VILLAGE | WEREWOLF | NEUTRAL; Lovers from opposing factions get `team: 'LOVERS'` (relationship, not a faction change).

### 2.4 Night
At night start the engine builds, per living player, exactly one **Noise task** plus 0..n **ability steps** from the role definition (with `required`, `dependsOn`, `optional/skip`). Steps of independent roles are available concurrently; dependent steps show a WAITING screen with an explanation (`waitingFor: 'WOLF_TARGET' | …`).

Order/dependencies (v3.1 §13): Night-1 setup (Cupid, Doppelganger, Twins) → Bodyguard → Wolf pack → Wolf Seer → Witch (depends on wolf pack decision, and on Big Bad Wolf side choice / Wolf Cub extra targets) → Vampire → Cult Leader → Seer. Only the Witch (and BBW side choice) actually wait; everything else is concurrent. Resolution happens once all steps + all noise are complete:

1. Collect attacks: wolf targets (primary, BBW adjacent, Cub extras), witch poison, vampire kill, doomed Tough Guy (from previous night, unprotectable).
2. For each attack: Bodyguard protection (scope), witch heal (wolf attacks only), immunity (Vampire vs wolf), Cursed conversion (wolf attack ⇒ convert instead of death, takes effect from next night), Tough Guy (wolf attack ⇒ doomed, dies next night).
3. Enqueue DeathEvents → Death Queue (lover link, Hunter prompt, Hunter→nearest Vampire, Wolf Cub flag, Doppelganger copy).
4. Night info results delivered: Seer, Wolf Seer, conversion notice, Doppelganger copy notice, cult recruit (recruit is NOT told).
5. Victory Check A.

### 2.5 Death Queue
`DeathEvent { victim, cause: 'WOLF'|'POISON'|'VAMPIRE'|'HUNTER'|'LOVER'|'HUNTER_VAMPIRE'|'TOUGH_GUY'|'VOTE'|'JUDGMENT'|'REMOVED', source?, protectable }`.
Process FIFO until empty: skip already-dead, mark DEAD, record reveal per setting, fire death triggers (enqueue more), then (only after empty) the caller runs the checkpoint victory check. Death is irreversible.

### 2.6 Information (spec §23)
`viewFor` returns only: own role card (effectiveRole), own private results, role-group info (wolf teammates as a list of player ids — NOT their sub-roles, so Big Bad Wolf stays hidden; lovers see each other; twins see each other), public info (seats, alive/dead, dawn reports, revealed roles if REVEAL, revealed Mayor/Prince, votes when public), current task. DEAD/REMOVED viewer ⇒ `{ kind: 'DEAD_SCREEN' }` only (plus the Hunter shot prompt if they are a dead Hunter with a pending prompt). HOST viewer ⇒ admin dashboard data (phase, alive/dead/removed, who still has pending actions — without saying which action, disconnected, settings), never roles. After GAME_END: full role map + winners for everyone; history timeline only if SHOW_HISTORY.

### 2.7 Settings (`GameSettings`, defaults = v3.1)
```
ruleMode: 'V31' | 'V30'                               // default V31
deathReveal: 'REVEAL'|'NO_REVEAL'                     // REVEAL
bodyguardScope: 'WEREWOLF_ONLY'|'ALL_ROLES'           // WEREWOLF_ONLY
witchKnowsVictim: boolean                             // true
wolfCubMode: 'NEXT_NIGHT'|'SAME_NIGHT_SACRIFICE'      // NEXT_NIGHT
winnerMode: 'MULTIPLE'|'EXCLUSIVE'                    // MULTIPLE
showHistory: boolean                                  // true
discussionSeconds: number                             // 120
readyToVote: boolean                                  // true (>50% of living ⇒ voting)
votingSeconds: number                                 // V31 default 45 ; V30 one of 60..300 or null (unlimited)
judgment: boolean                                     // false (V30 option)
tieRule: 'ALL_LIVE'|'ALL_DIE'                         // V30 only
judgmentTieRule: 'ALL_LIVE'|'ALL_DIE'                 // V30 only
nightTimeoutSeconds: number | null                    // V31 default 90; V30 null (no night timer)
drunkPool: RoleId[]                                   // ['WEREWOLF','VILLAGER']
roles: Record<RoleId, number>
chatEnabled: boolean                                  // true
bots: { difficulty: 'BASIC' }
```
- **V31 voting**: select + VOTE ⇒ locked permanently. Timeout ⇒ Skip (abstain). Tie ⇒ one revote among tied candidates only; still tied ⇒ nobody dies. Judgment off.
- **V30 voting**: timed = lock/unlock until deadline, unlocked at deadline ⇒ Skip (selected ≠ submitted); unlimited = VOTE locks permanently; tie ⇒ tieRule; optional Judgment with judgmentTieRule.
- Both: Idiot can't skip, and voting can't close while a living Idiot has no valid vote (deadline is extended until they vote or host removes them). Mayor weight 2 after reveal. Prince immunity cancels the whole execution and ends the day. Highest total wins, no majority needed.
- **V31 night timeout**: when the night deadline passes, every unfinished item auto-resolves: noise ⇒ completed, optional step ⇒ skipped, wolf pack ⇒ plurality of wolf picks, tie or no picks ⇒ no bite, Hunter prompt ⇒ no shot. **V30**: no night timer; only host Remove unblocks.

## 3. Server (`@masoi/server`)
- HTTP + WebSocket on `PORT` (Render). Serves `packages/client/dist` statically so phones can play in a browser.
- Rooms: 6-char room code, host, lobby (join order = seat order; host can reorder; locked at start), settings, bots (host adds/removes), chat.
- Session: client gets `sessionToken` on join; reconnect with it restores the exact seat and view. Disconnect ≠ death. Host leaving ⇒ host passes to next living player by seat.
- Every client message is a command → room queue (serialised per room) → `engine.applyCommand` → persist → send each connected player `viewFor(state, them)` (+ host view to host). Never send `GameState`.
- Timers: after each change, schedule `tick` at `pendingDeadline`.
- Persistence: SQLite (`DATA_DIR/masoi.db`): rooms table (room json, engine state json, updated_at) + event log table. Load active rooms on boot.
- Bots: `BotManager` runs in-process; a bot only receives `viewFor(bot)` and sends normal commands through the same validation (v3.1 §12). BASIC: solve noise, pick legal random-weighted targets, wolves pick non-wolves, witch heals a victim with some probability, votes plausibly, readies after a short delay. Small artificial delays so they feel human.
- Chat: day chat among living players; wolf-pack chat at night (only wolves receive it); dead players can't chat or read new chat.

## 4. Client (`@masoi/client`)
Screens: Home (name, server URL, create/join by code), Lobby (seats with drag reorder for host, role picker with presets + balance score, settings, add bots, start), Table (campfire circle of seats, phase banner, role card, noise card, ability panel, waiting panel, vote panel with Lock/Unlock + red "Selected is not a vote" warning, judgment DEATH/LIFE, chat, mayor reveal button, twin red warning), Host dashboard, Dead screen (grey, no controls), Game end (role map, winners, history).
Art: all self-drawn (Canvas 2D + inline SVG): animated sky gradient, moon/sun arc, stars, drifting fog, fireflies, layered hills/houses with lit windows at night, ~2s day/night transition, 3D flip role card, an original SVG emblem per role. Vietnamese with full diacritics everywhere (bundled font e.g. "Be Vietnam Pro" via @fontsource). Target 60 fps; respect `prefers-reduced-motion`.

## 5. Desktop & release
Electron loads the built client (`file://`), server URL configurable in the Home screen (default from build env `MASOI_SERVER_URL`). electron-builder: Windows NSIS `.exe`, macOS `.dmg` (unsigned). GitHub Actions workflow builds both on tag/dispatch. `render.yaml` for the server (Node, persistent disk for SQLite).

## 6. Milestones
1. Scaffold + engine core + roles Werewolf, Villager, Seer, Bodyguard, Witch, Hunter, with tests.
2. Remaining 14 roles + interaction tests (each role gated by tests, ROLES §26).
3. Server + persistence + reconnect + bots + chat, with integration tests (ws clients).
4. Client + desktop app, playable end-to-end.
5. Packaging, CI, Render config, README (Vietnamese user guide).
