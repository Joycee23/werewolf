# MA SÓI — GAME SPECIFICATION
Version 3.0 — RULES SOURCE OF TRUTH FOR CODEX

## 1. PURPOSE

Build an in-person Werewolf game that requires:
- no physical role cards;
- no human Moderator;
- one phone per participant;
- all participants physically sit together;
- the application is the Moderator/Game Engine.

Host is an administrative room controller, NOT the game Moderator.

Version 3 / One Night is excluded. The former Version 1 + Version 2 are merged into one configurable classic/ultimate ruleset: Host chooses which roles are included.

The engine must be able to resolve the game without a person manually calling roles.

---

## 2. NON-NEGOTIABLE GLOBAL RULES

1. At least 1 Werewolf must be included. Neutral-only games are invalid.
2. Every living player performs exactly ONE Noise Task per Night.
3. Noise is never repeated between multiple ability steps.
4. Night abilities have NO time limit.
5. Voting is the only phase with a configurable time limit.
6. Everybody keeps eyes open during Night.
7. Nobody is "called awake"; each phone independently presents the player's current state.
8. Dead players immediately enter a grey, hard-locked state and MUST NOT receive subsequent game events/information.
9. Mandatory actions cannot be skipped. If a required action is incomplete, Night cannot finish.
10. Bodyguard may self-protect.
11. Bodyguard may NOT protect the same target on two consecutive Nights.
12. Host selects Bodyguard scope: Werewolf-only or All-role.
13. Host selects Death Reveal or No Reveal.
14. Host selects whether Witch knows Wolf victim.
15. Host selects Judgment or No Judgment.
16. Host selects both tie outcomes: normal-vote tie and Judgment tie, each All Live or All Die.
17. Host selects vote duration: 1/2/3/4/5 minutes or Unlimited.
18. Unlimited vote becomes permanently locked when submitted.
19. Timed vote can be locked/unlocked until deadline.
20. Timed vote that is not locked at deadline becomes Skip; the currently selected player is NOT automatically voted.
21. Idiot cannot Skip.
22. Host selects Multiple Winners or Exclusive Winner.
23. Host selects whether post-game History is shown.
24. Game History may be hidden from players but must still be retained internally.
25. Victory is checked at TWO mandatory points:
   A. immediately after Night resolution finishes;
   B. after Voting/Judgment/death resolution finishes.
26. Never check victory in the middle of a death chain.
27. Server is authoritative for hidden state, role assignment, randomness, votes, actions, death, effects, and victory.
28. No client may receive hidden information merely because the frontend intends to hide it.

---

## 3. HOST CONFIGURATION

Before starting:

### 3.1 Roles
- select included roles;
- select quantity of each role;
- validate singleton roles;
- configure Drunk Role Pool.

### 3.2 Death Reveal
- REVEAL
- NO_REVEAL

REVEAL: role is publicly shown when a player dies.
NO_REVEAL: role is not shown during the game.

NO_REVEAL does not prevent final post-game role reveal.

### 3.3 Bodyguard Protection Scope
- WEREWOLF_ONLY
- ALL_ROLES

WEREWOLF_ONLY blocks qualifying Wolf attacks.
ALL_ROLES blocks all kill effects marked protectable by the ruleset.

Voting execution is never blocked by Bodyguard.

### 3.4 Witch Victim Visibility
- KNOW_VICTIM
- DO_NOT_KNOW_VICTIM

### 3.5 Voting
- duration = 1/2/3/4/5 minutes/UNLIMITED;
- JUDGMENT_ENABLED / DISABLED;
- normal tie = ALL_LIVE / ALL_DIE;
- Judgment tie = ALL_LIVE / ALL_DIE.

### 3.6 Winner Mode
- MULTIPLE_WINNERS
- EXCLUSIVE_WINNER

### 3.7 History
- SHOW_HISTORY
- HIDE_HISTORY

---

## 4. FACTIONS

Primary factions:
- VILLAGE
- WEREWOLF
- NEUTRAL

A role may have:
- base_faction;
- current_faction.

Current faction matters for conversion roles.

Special partnership systems may create a relationship/winner state that is not simply one of the three base factions (e.g. Lovers).

---

## 5. PHASES

Authoritative phase sequence:

SETUP
→ ROLE_ASSIGNMENT
→ NIGHT
→ DAWN
→ VICTORY_CHECK_AFTER_NIGHT
→ if game continues → DAY
→ VOTING
→ if Judgment enabled → JUDGMENT
→ DEATH_RESOLUTION
→ VICTORY_CHECK_AFTER_VOTE
→ if game continues → NIGHT
→ repeat
→ GAME_END

Important:
- Night victory check occurs after ALL Night actions/effects/deaths/delayed effects due that Night are resolved.
- Vote victory check occurs after ALL vote/Judgment deaths and their death-trigger chains are resolved.
- A game may end immediately after either of these checks.
- Do NOT start another phase after GAME_END.

---

## 6. VICTORY CHECKS

### 6.1 Check A — Immediately after Night ends

Trigger:
- all mandatory Night actions complete;
- all Night dependencies resolved;
- all Night effects resolved;
- all Night Death Queue events resolved;
- all death-trigger chains caused by Night are resolved;
- scheduled Night effects due now are resolved.

Then:

`VictoryManager.check(AFTER_NIGHT)`

This check MUST happen before Day begins.

Examples:
- all Werewolves have been eliminated by Night effects → Village condition may be satisfied;
- Vampire killed all required opposing factions during Night → evaluate Vampire;
- Cult Leader has reached its living-cult condition → evaluate Cult Leader;
- exclusive Neutral condition reached → game can end before Day.

### 6.2 Check B — After Voting phase

If Judgment is disabled:
- Voting ends;
- determine vote deaths/ties;
- resolve all death exceptions and death chains;
- then `VictoryManager.check(AFTER_VOTE)`.

If Judgment is enabled:
- main vote identifies all highest-vote candidates;
- Judgment resolves every candidate;
- all resulting deaths/effects/death chains resolve;
- then `VictoryManager.check(AFTER_VOTE)`.

Never:
- check victory immediately after first candidate dies;
- check victory before Hunter/Cupid/Lover/etc. death effects;
- check victory before delayed death/effect processing required by the current resolution.

---

## 7. VICTORY MODEL

Every role has an explicit win condition.

### 7.1 Village
Core Village condition:
- no active Werewolves remain.

The engine must use the role/faction definitions rather than assuming every Village role has identical side conditions.

### 7.2 Werewolf
Core Werewolf parity condition:
- Werewolves are equal to or greater than the remaining opposing non-Werewolf players relevant to the chosen ruleset.

This must be evaluated using CURRENT faction/role states.

### 7.3 Neutral
No global Neutral win condition.
Each Neutral role declares its own condition.

### 7.4 Multiple Winners
All satisfied compatible winner conditions are returned.

### 7.5 Exclusive Winner
Winner resolution is exclusive.
If a Neutral achieves an exclusive victory condition:
- Neutral wins;
- Village loses;
- Werewolf loses.

A Neutral cannot "win separately" while Village/Werewolf also win in Exclusive mode.

If multiple exclusive winner conditions trigger simultaneously, the role specifications must define precedence/compatibility; the engine must not invent one.

---

## 8. NIGHT — GENERAL MODEL

All players remain awake and use their own phones.

No:
- eyes closed;
- wake-up calls;
- vibration;
- physical moderator.

Night is driven by:
- priority;
- dependency;
- event completion;
- concurrent execution where independent.

### 8.1 Night ability timeout
NONE.

A player can take 10 minutes. The game waits.

Only:
1. player completes the required action;
2. Host removes player.

### 8.2 Mandatory actions
If role/action is marked REQUIRED:
- player must complete it;
- no action is not completion;
- Night cannot end until complete.

UI must prominently warn:
"Required action incomplete. The game cannot continue until you complete it."

### 8.3 Waiting
If player is waiting for another action:
- show a real WAITING screen;
- explain dependency;
- do not show a blank/dead screen.

---

## 9. NIGHT PRIORITY

Fixed core rule:
- Werewolf attack is first.
- Witch dependent processing occurs after Wolf attack target is established.

Other abilities use priority + dependency graph.

Preferred:
- independent actions execute concurrently;
- dependent actions wait.

Example:
Werewolf attack, Bodyguard protection, Seer inspection may run concurrently if their exact information/dependency rules allow it.

Do not force Seer to solve Noise merely because Wolf acts first.

---

## 10. NOISE SYSTEM

Every living player:
- exactly 1 Noise Task per Night.

### Difficulty
| Level | Arithmetic result/range | Choices |
|---|---:|---:|
| 0–10 | 0–10 | 3 |
| 0–20 | 0–20 | 3 |
| 0–30 | 0–30 | 4 |

Question:
- exactly one operator;
- operator is + or -;
- no multiplication/division.

Wrong:
- no penalty;
- same answer choices remain;
- player retries.

Correct:
- Noise completes.

No:
- timeout;
- damage;
- lost ability;
- reveal.

### Defaults
- high-action roles → 0–10;
- low-action roles → 0–20;
- Villager → 0–30.

Noise scheduling may be:
- before ability;
- after ability;
- concurrent with waiting;
but NEVER twice for one player in one Night.

A role with no Night ability still performs Noise once and then waits.

---

## 11. DAY

Day begins only after:
- Night resolution;
- Victory Check A;
- game continues.

System publicly presents the results permitted by Death Reveal.

Day discussion is physical/social. The application does not need to moderate speech.

The app then starts Voting.

---

## 12. VOTING

### 12.1 Duration
Exactly:
- 1 minute;
- 2 minutes;
- 3 minutes;
- 4 minutes;
- 5 minutes;
- Unlimited.

No other phase has a Host-configurable timer.

### 12.2 Timed voting
Player:
1. selects target;
2. may LOCK;
3. may UNLOCK while time remains;
4. selects another target;
5. LOCKs again.

At deadline:
- locked → vote counts;
- unlocked → Skip.

Critical:
Selected != submitted.
If selected Alice but not locked when timer ends:
→ Alice receives ZERO vote from that player.
→ vote is Skip.

This rule must be shown prominently in the UI.

### 12.3 Unlimited
Player:
1. selects target;
2. presses VOTE;
3. vote becomes permanently locked.

No Unlock.
No change.

### 12.4 Vote weight
- normal player = 1;
- Mayor after public reveal = 2;
- Mayor before reveal = 1.

VoteManager, not client, calculates weight.

### 12.5 Idiot
Idiot:
- cannot Skip;
- must vote for a valid living player;
- cannot submit empty vote.

In timed mode:
- an alive Idiot cannot simply timeout into Skip;
- the voting phase cannot resolve with an unsubmitted Idiot vote unless Host removes the Idiot.

---

## 13. NORMAL VOTE — NO JUDGMENT

After Voting:
1. count valid votes;
2. find highest vote total;
3. if one highest → that player is executed;
4. if multiple highest → Host tie rule:
   - ALL_LIVE: all tied live;
   - ALL_DIE: all tied die.

Majority is NOT required.

The phrase "quá bán" is not an extra prerequisite in No-Judgment mode.

After execution/tie resolution:
- resolve all death effects/chains;
- run Victory Check B.

---

## 14. NORMAL VOTE — WITH JUDGMENT

After main vote:
1. find highest vote total;
2. ALL players tied for highest enter Judgment;
3. each candidate is independently judged.

Judgment vote:
- DEATH;
- LIFE.

Candidate:
- DEATH > LIFE → dies;
- LIFE > DEATH → lives;
- equal → Host Judgment Tie:
  - ALL_LIVE;
  - ALL_DIE.

No revote.

Multiple candidates are resolved independently.

Then:
- resolve all deaths and death chains;
- Victory Check B.

---

## 15. DEATH ENGINE

Every kill becomes a Death Event.

Example:
`DeathEvent(victim, source, phase, cause, priority, metadata)`

Central Death Queue:
1. collect kill/effect events;
2. evaluate protection;
3. evaluate immunity/exception;
4. create valid deaths;
5. mark death;
6. apply Death Reveal if applicable;
7. trigger death effects;
8. enqueue resulting deaths;
9. process until queue empty;
10. resolve delayed/scheduled effects that belong to current resolution;
11. only then run the appropriate Victory Check.

### Death is irreversible
ALIVE → DEAD/REMOVED.
No resurrection in current role pool.

### Death Reveal
REVEAL:
- role public.

NO_REVEAL:
- role remains hidden.

Cause/killer information is also private unless a role/ruleset explicitly makes it public.

---

## 16. DEAD PLAYER HARD ISOLATION

On death:
- grey screen;
- no gameplay controls;
- no Noise;
- no vote;
- no ability;
- no subsequent events.

Server must stop sending future game information.

Dead player must NOT see:
- later Night actions;
- later deaths;
- votes;
- Judgment;
- protection;
- Witch actions;
- conversions;
- role revelations after their death;
- later history.

Reconnect after death:
- only Dead Screen.

---

## 17. PROTECTION

Bodyguard:
- one living target per Night;
- self allowed;
- same target prohibited on two consecutive Nights.

Examples:
- N1 Alice, N2 Alice → invalid.
- N1 Alice, N2 Bob, N3 Alice → valid.

Protection scope:
### WEREWOLF_ONLY
blocks Wolf attack.

### ALL_ROLES
blocks all kill effects explicitly tagged as Bodyguard-blockable.

Voting/Judgment execution is never blockable.

---

## 18. ROLE CONVERSION / CURRENT FACTION

The engine distinguishes:
- role identity;
- current faction;
- passive/effective abilities.

When conversion happens:
1. resolve the conversion event;
2. update current faction atomically;
3. update applicable role behavior;
4. update information accessible to player;
5. only then run Victory Check if the phase's check point has been reached.

---

## 19. SPECIAL PARTNERSHIP

Lovers can create a special win condition.

If Cupid links two players from opposing factions:
- they abandon their previous faction for the purpose of the special Lovers team;
- create special third-side relationship/faction state;
- their only win condition is being the final two living players.

Death of one Lover:
- other Lover dies as a linked death effect.

This relationship must be represented explicitly, not as a normal faction conversion.

---

## 20. MAJOR ROLE-SPECIFIC RULES IN ENGINE

### Wolf attack
- first Night attack event;
- one normal target;
- Wolf Cub / Big Bad Wolf may modify number of targets;
- Vampire cannot be killed by Wolf attack;
- Cursed converts instead of dying;
- Tough Guy delays death;
- Bodyguard may block.

### Witch
- after Wolf target established;
- one Heal total;
- one Poison total;
- Host controls whether victim identity is visible;
- Heal cancels qualifying Wolf attack death;
- Poison creates a separate kill event.

### Hunter
- death-triggered kill;
- no extra Noise;
- resulting kill enters Death Queue;
- in No Reveal, Hunter's role is not publicly shown and the Hunter kill must not leak role identity.

### Mayor
- public self-reveal button;
- before reveal vote weight 1;
- after reveal vote weight 2;
- irreversible.

### Prince
- immune to normal voting execution;
- if normal vote/Judgment would execute Prince, Prince reveals and survives;
- the current Day ends immediately after the failed execution;
- do not create a death event;
- resolve Victory Check B because Voting/Judgment has concluded and the Day's execution attempt has resolved.
- exact interaction with a multi-candidate Judgment must follow the role rule: Prince cannot be executed.

### Idiot
- cannot Skip;
- must vote a living target.

### Drunk
- effective role is randomly selected from Host-configured Drunk Role Pool;
- reference pool includes 1 Werewolf, 1 Villager, and configured special roles;
- server selects exactly one entry;
- effective role behavior/faction/win condition/Noise are used;
- selection is persisted.

### Twin
- red prominent rule warning;
- no speech detection;
- players self-enforce any violation after game;
- exact role mechanics from the source role table are included in Roles document.

---

## 21. DISCONNECT / HOST REMOVE

Disconnect != death.

Player may reconnect.

Host has REMOVE:
- eliminates player;
- always No Reveal;
- cancels pending action;
- resolves dependencies;
- cannot leave Night stuck.

If removed player was required for another action:
- engine applies the explicit dependency fallback for that action;
- never invent a random result.

---

## 22. GAME HISTORY

Server always records internal event log.

Host chooses whether players see post-game history.

SHOW:
- post-game timeline is available according to visibility policy.

HIDE:
- no player-facing timeline.

At game end:
- full role map may be revealed to players regardless of in-game Death Reveal setting.

---

## 23. INFORMATION SECURITY

State classes:
- PUBLIC;
- PLAYER_PRIVATE;
- ROLE_GROUP;
- HOST_ADMIN;
- INTERNAL;
- POST_GAME.

Server never sends full role/faction map to ordinary clients.

Examples:
- Wolf identity list → Wolf group only;
- Seer result → Seer only;
- Witch victim → Witch only if Host allows;
- role assignment → owner only;
- Death Reveal → public if enabled;
- internal random result → internal;
- future events → never sent to dead clients.

---

## 24. RANDOMNESS

Server-side only:
- role assignment;
- Drunk selection;
- Noise generation;
- Noise distractors;
- any role-specific random effect.

Persist random result when it changes game state.

---

## 25. AUTHORITATIVE DATA MODEL

GameState:
- game_id;
- phase;
- round/night_number;
- settings;
- players;
- role_instances;
- current_factions;
- relationships;
- active_effects;
- scheduled_effects;
- pending_actions;
- completed_actions;
- noise_states;
- vote_state;
- judgment_state;
- death_queue;
- event_log;
- winner_state.

PlayerState:
- player_id;
- status;
- role_id;
- base_faction;
- current_faction;
- alive;
- noise_state;
- current_action;
- action history;
- vote state;
- information state.

RoleState:
- role_id;
- owner;
- uses_remaining;
- passive_state;
- conversion_state;
- delayed_effects;
- special relationship state.

---

## 26. RECOMMENDED MODULES

GameEngine
PhaseManager
RoleRegistry
RoleManager
AbilityManager
DependencyResolver
NoiseManager
VoteManager
JudgmentManager
DeathManager
EffectManager
RelationshipManager
VictoryManager
InformationManager
RandomManager
EventManager
PersistenceManager
ConnectionManager
HostAdminManager

Role-specific logic belongs primarily in Role/Ability/Effect definitions, not scattered `if role == ...` branches.

---

## 27. TRANSACTION MODEL

Every state-changing command:
REQUEST
→ VALIDATE
→ APPLY ATOMICALLY
→ PERSIST
→ EMIT EVENT
→ UPDATE AUTHORIZED CLIENTS

Invalid command:
- state unchanged;
- return explicit rejection;
- do not partially apply effects.

Concurrent requests must be serialized/transaction-safe.

---

## 28. HOST DASHBOARD

Host can see:
- current phase;
- round;
- timer only when Voting is timed;
- alive/dead/removed players;
- pending required actions;
- disconnected players;
- whether Night can progress;
- game configuration.

Host normally does NOT receive:
- hidden roles;
- private ability results;
- hidden faction data.

Do not create a debug/admin bypass in production UI.

---

## 29. ACCEPTANCE TESTS

### Global
- Neutral-only rejected.
- No-Werewolf rejected.
- One Noise/player/Night.
- Dead player receives no later events.
- Night has no timer.
- Voting supports exactly six duration choices.

### Voting
- unlimited vote locks permanently;
- timed vote can unlock;
- unlocked timeout = Skip;
- selected-but-unlocked target gets no vote;
- Idiot cannot Skip;
- Mayor reveal changes weight;
- highest-vote rule;
- normal tie;
- Judgment;
- Judgment multiple candidates;
- Judgment tie.

### Victory
- Check A runs exactly after Night resolution.
- Check A occurs before Day.
- Check B runs after Voting/Judgment and ALL resulting death chains.
- No victory check occurs inside a death chain.
- Game can end at Check A.
- Game can end at Check B.
- Multiple winners work.
- Exclusive Neutral winner suppresses other faction wins.

### Night
- Wolf attack priority;
- Witch after Wolf;
- Bodyguard self;
- Bodyguard same-target consecutive rejection;
- protection scope;
- Witch victim visibility;
- Tough Guy delayed death;
- Cursed conversion;
- Wolf Cub;
- Big Bad Wolf;
- Hunter;
- Lovers;
- Vampire;
- Cult.

### Noise
- 0–10 = 3;
- 0–20 = 3;
- 0–30 = 4;
- + or - only;
- one operator;
- wrong answer persists;
- correct completes;
- no second task.

### Recovery
- reconnect restores exact state;
- dead reconnect = Dead Screen;
- Host Remove never reveals role;
- removed dependency cannot deadlock game.
