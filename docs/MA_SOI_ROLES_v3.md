# MA SÓI — ROLE SPECIFICATION
Version 3.0 — ROLE/RULE SOURCE OF TRUTH

## 0. ROLE DATA CONTRACT

Every role must define:
- role_id
- name
- base faction
- current faction behavior
- strength
- win condition
- information granted
- Night priority
- dependencies
- Noise level
- active abilities
- passive abilities
- death triggers
- target restrictions
- protection interaction
- conversion interaction
- voting interaction
- usage limits
- special edge cases.

Strength is balancing metadata only. It does not automatically alter mechanics.

Noise:
- 0–10 = 3 choices;
- 0–20 = 3 choices;
- 0–30 = 4 choices.

Every living player gets exactly one Noise Task per Night.

---

# 1. ROLE CATALOGUE

The supported role pool from the original rules consists of:

1. Ma Sói / Werewolf
2. Sói Con / Wolf Cub
3. Sói Pháp Sư / Wolf Seer
4. Sói Trùm / Big Bad Wolf
5. Bán Sói / Cursed
6. Nhân Bản / Doppelganger
7. Thần Tình Yêu / Cupid
8. Tiên Tri / Seer
9. Bảo Vệ / Bodyguard
10. Phù Thủy / Witch
11. Thợ Săn / Hunter
12. Sinh Đôi / Twins
13. Tough Guy
14. Thằng Ngốc / Idiot
15. Hoàng Tử / Prince
16. Thị Trưởng / Mayor
17. Say Rượu / Drunk
18. Chán Đời / Tanner
19. Ma Cà Rồng / Vampire
20. Giáo Chủ / Cult Leader

One Night roles are NOT part of this catalogue.

---

# 2. MA SÓI / WEREWOLF

Faction: WEREWOLF
Strength: -6
Night priority: FIRST / Wolf group
Noise: 0–10 / 3 choices

## Ability
Each Night the Werewolf pack selects a victim.

All living Werewolves participate in the pack decision.

The engine produces one normal Wolf target unless a Wolf role modifies the number of targets.

## Information
Werewolves know their Werewolf teammates according to the selected role configuration.

Wolf group must not receive hidden information about non-Wolf roles unless a specific role grants it.

## Win
Core Wolf condition:
- Werewolf parity/equality against relevant opposing living players.

Victory is evaluated by VictoryManager, not inside the role.

## Interactions
- Bodyguard can block under selected scope.
- Witch Heal can cancel the Wolf attack death.
- Tough Guy survives current Night and dies following Night.
- Cursed converts instead of dying.
- Vampire cannot be killed by Wolf attack.
- Lovers may create special linked effects.

---

# 3. SÓI CON / WOLF CUB

Faction: WEREWOLF
Strength: -8
Night priority: Wolf group
Noise: 0–10 / 3 choices

## Normal behavior
Acts with Werewolf pack.

## Death-triggered pack effect
If Wolf Cub is killed, the Wolf pack gains the ability to attack TWO additional targets on the following Night.

The source rules also allow the pack to intentionally kill the Wolf Cub as a tactical sacrifice to activate this effect.

Implementation:
- `wolf_cub_dead = true` activates expanded Wolf attack count on the following Night;
- do not activate immediately in the same Night unless the exact sacrifice rule explicitly creates the extra attack that same Night.

The prior physical rules described intentional self-kill by the Wolf pack as activating two additional targets in the same Night. This special same-Night sacrifice variant must be represented as an explicit Wolf ability state rather than accidentally emerging from ordinary death logic.

## Win
Same as Werewolf.

## Important
Wolf Cub death must be resolved through Death Queue, but its pack bonus must be recorded as a scheduled/active Wolf effect.

---

# 4. SÓI PHÁP SƯ / WOLF SEER

Faction: WEREWOLF
Strength: -3
Night priority: after core Wolf action / role-specific Wolf priority
Noise: 0–10 / 3 choices

## Ability
Each Night searches for the Seer.

Select one living player.

Result:
- SEER;
- NOT_SEER.

If target is Seer, system returns positive result.

The original table specifies that the Wolf Seer finds the Seer; it does not grant general role inspection.

## Win
Same Werewolf condition.

## Information
Only Wolf Seer receives result.

---

# 5. SÓI TRÙM / BIG BAD WOLF

Faction: WEREWOLF
Strength: -9
Night priority: Wolf group
Noise: 0–10 / 3 choices

## Night 1
Big Bad Wolf is called separately/privately for identification by the system.

The other Werewolves do NOT learn which Wolf is Big Bad Wolf.

## Later Nights
Big Bad Wolf acts with Wolf pack.

## Passive
While Big Bad Wolf is alive:
- the Wolf pack gets ONE additional adjacent victim alongside the primary Wolf target.

Therefore:
- primary target = normal Wolf target;
- secondary target = a player sitting next to the primary target.

The engine needs an explicit seat/order mapping for "adjacent".

## Death
If Big Bad Wolf dies:
- additional-target passive stops from the following applicable Wolf attack.

## Win
Same Werewolf condition.

---

# 6. BÁN SÓI / CURSED

Faction at start: VILLAGE
Strength: -3
Night priority: 4 in original role table; in app use dependency-compatible priority
Noise: 0–20 / 3 choices

## Ability/passive
The role is initially a Village-side player.

When successfully attacked by a Werewolf:
- does NOT die;
- converts to WEREWOLF;
- conversion becomes effective from the following game state/Night according to the original rule.

The player must be privately informed of conversion.

## Blocked attack
If Wolf attack is blocked:
- no conversion.

## Non-Wolf death
Witch Poison, voting, Hunter, etc. kill Cursed normally unless an explicit future rule says otherwise.

## Win
Wins according to the faction currently occupied.

## Seer
Information timing must use the authoritative current-faction state. If exact published variant distinguishes role identity from faction, keep both fields.

---

# 7. NHÂN BẢN / DOPPELGANGER

Faction: special/initially independent
Strength: -4
Night priority: Night 1 early
Noise: 0–20 / 3 choices

## Night 1
Select one target.

The role records that target.

## When target dies
Doppelganger copies:
- target's role/function;
- target's faction/win condition.

### If target dies by Day vote
On the following Night:
- Doppelganger receives the new role information;
- then uses the copied role's future behavior.

### If target dies by Wolf attack at Night
The original rules allow immediate same-Night notification.
If the copied role's Night action occurs later, Doppelganger may perform that role's action immediately.

Example:
- target dies to Wolf;
- target role = Seer;
- Doppelganger is informed immediately;
- Doppelganger may perform Seer action in the same Night.

## Noise
Only one Noise Task for the Doppelganger that Night, regardless of copied role.

## Win
Wins with the copied role/faction.

## Important implementation
Do not mutate the original role record. Use:
- `base_role = Doppelganger`;
- `effective_role`;
- `effective_faction`.

---

# 8. THẦN TÌNH YÊU / CUPID

Faction: VILLAGE
Strength: -3
Night priority: Night 1
Noise: 0–20 / 3 choices

## Night 1
Cupid selects two players.

They become Lovers.

## Same-faction Lovers
They remain on their normal faction but are linked:
- if one dies, the other dies.

## Opposing-faction Lovers
If Cupid links two opposing factions, they abandon their previous faction for the purpose of the special Lovers team.

Examples:
- Village + Werewolf;
- Village + Vampire.

They become a special third-side Lovers team.

## Lovers win
Only if:
- the two Lovers are the final two living players.

## Lover death
If one Lover dies:
- the other receives a linked death event;
- linked death enters Death Queue;
- all resulting chains resolve before Victory Check.

## Information
Lovers know one another.

---

# 9. TIÊN TRI / SEER

Faction: VILLAGE
Strength: +7
Night priority: original table 8; app dependency-compatible
Noise: 0–20 / 3 choices

## Ability
Each Night inspect one living player.

Result must identify whether target is a hostile role relevant to the Seer rule.

Original rules specifically describe:
- detects Werewolf;
- in the Ultimate variant also detects Vampire.

Therefore default result:
- WEREWOLF;
- VAMPIRE;
- NEITHER.

Do not expose exact role unless a future variant explicitly enables it.

## Win
Village condition.

---

# 10. BẢO VỆ / BODYGUARD

Faction: VILLAGE
Strength: +3
Night priority: early / protection dependency
Noise: 0–20 / 3 choices

## Ability
Protect one living player each Night.

Self-protection:
- ALLOWED.

## Consecutive target rule
Cannot protect same target on two consecutive Nights.

## Host setting
### WEREWOLF_ONLY
Protection blocks Wolf attack only.

### ALL_ROLES
Protection blocks all kill effects explicitly marked protectable.

Voting/Judgment:
- NEVER blocked.

## Win
Village condition.

---

# 11. PHÙ THỦY / WITCH

Faction: VILLAGE
Strength: +4
Night priority: AFTER WOLF ATTACK
Noise: 0–20 / 3 choices

## Potions
- Heal: one use per game.
- Poison: one use per game.

## Victim visibility
Host selects:
- KNOW_VICTIM;
- DO_NOT_KNOW_VICTIM.

### Heal
Can cancel qualifying Wolf attack death on the victim.

No resurrection of an already finalized death.

### Poison
Select one valid living target.
Creates a separate role-originated kill.

Bodyguard:
- scope Werewolf-only → Poison not blocked;
- scope All-roles → Poison blocked if marked protectable.

## Important
Witch receives ONE Noise Task total for the Night.

---

# 12. THỢ SĂN / HUNTER

Faction: VILLAGE
Strength: +3
Night priority: none / death trigger
Noise: 0–20 / 3 choices

## Death ability
When Hunter dies:
- may select one living valid player;
- kills that player.

No extra Noise.

## No Reveal
If Death Reveal = NO_REVEAL:
- Hunter's role remains hidden;
- Hunter kill remains a special death event;
- do not expose "Hunter" through the public UI.

## Vampire interaction
If Vampire is in the game:
- when Hunter dies, the Vampire sitting nearest to Hunter also dies.

This is a special role interaction from the source rules and must be implemented.

The Vampire-linked death enters Death Queue.

---

# 13. SINH ĐÔI / TWINS

Faction: VILLAGE
Strength: +2 each
Night priority: Night 1
Noise: 0–20 / 3 choices

## Night 1
The two Twins identify each other.

## Public behavior rule
During the game, Twins must not:
- explicitly reveal Twin role;
- imply/indicate the Twin relationship.

The app displays this rule prominently in RED.

## Enforcement
No speech recognition.
No automatic detection.
Players self-enforce/punish violations after the game.

## Win
Village condition.

## Current limitation
No additional automatic punishment logic is implemented because the source rules explicitly make this a player-enforced social rule.

---

# 14. TOUGH GUY

Faction: VILLAGE
Strength: +3
Night ability: none
Noise: 0–20 / 3 choices

## Wolf attack
If successfully attacked by Wolf:
- survives that Night;
- becomes DOOMED;
- automatically dies on the following Night.

No manual action.

No second Noise for the delayed death.

## Blocked Wolf attack
If Bodyguard blocks:
- no DOOMED state.

## Other kills
Witch Poison:
- dies normally;
- no delayed death.

Voting/Judgment:
- dies normally unless another explicit effect applies.

---

# 15. THẰNG NGỐC / IDIOT

Faction: VILLAGE
Strength: +2
Night ability: none
Noise: 0–20 / 3 choices

## Voting
Cannot Skip.

Must vote for a valid living player.

No:
- Skip;
- Abstain;
- No Kill.

## Timed vote
Generic timeout→Skip does not apply to Idiot.

The phase cannot resolve while alive Idiot lacks a valid vote, unless Host removes the Idiot.

## Unlimited
Submit vote once → permanently locked.

## Win
Village condition.

---

# 16. HOÀNG TỬ / PRINCE

Faction: VILLAGE
Strength: +3
Night ability: none
Noise: 0–20 / 3 choices

## Voting immunity
Prince cannot be executed by Day voting.

If the vote/Judgment result would kill Prince:
- Prince survives;
- Prince reveals role where the chosen reveal rule permits public role revelation;
- execution is cancelled;
- Day ends immediately.

No DeathEvent is created.

## Important
Do not confuse:
- "vote result selected Prince"
with
- "Prince actually dies".

For victory:
- Vote phase has resolved;
- the Prince is alive;
- run Victory Check B after the day's execution attempt is fully resolved.

---

# 17. THỊ TRƯỞNG / MAYOR

Faction: VILLAGE
Strength: +2
Night ability: none
Noise: 0–20 / 3 choices

## Public reveal
Mayor has:
`REVEAL MY ROLE`

Mayor chooses when.

Before reveal:
- vote weight = 1.

After reveal:
- vote weight = 2.

Reveal:
- public;
- irreversible.

## Win
Village condition.

---

# 18. SAY RƯỢU / DRUNK

Initial role identity: Drunk
Base faction: VILLAGE
Strength: +4 / -2
Night behavior: effective-role dependent
Noise: inherited from effective role

## Role Pool
Host configures:
`Drunk Role Pool`

Reference/default:
- 1 Werewolf;
- 1 Villager;
- special roles configured by Host.

## Selection
The server randomly selects exactly ONE role from the pool.

Persist:
- selected role;
- effective faction;
- effective ability set;
- effective win condition.

## Gameplay
Drunk uses the effective role.

If effective role is:
- Werewolf → acts as Werewolf;
- Villager → acts as Villager;
- special role → acts as that role.

Do not run a second Noise because the Drunk role changed.

The Noise is exactly one per Night.

---

# 19. CHÁN ĐỜI / TANNER

Faction: NEUTRAL
Strength: +1
Night ability: none
Noise: 0–20 / 3 choices

## Win
Tanner wins ONLY if executed by Day voting.

Successful:
- No-Judgment vote execution;
- Judgment execution.

Not successful:
- Wolf kill;
- Witch Poison;
- Hunter;
- other non-vote death.

## Multiple Winners
Tanner can coexist with other winners if their conditions are compatible.

## Exclusive Winner
If Tanner's exclusive Neutral victory is achieved:
- Tanner wins;
- other factions lose.

---

# 20. MA CÀ RỒNG / VAMPIRE

Faction: NEUTRAL
Strength: 0
Night priority: after Wolf attack / source table priority
Noise: 0–20 / 3 choices

## Ability
Each Night:
- select one victim;
- victim is killed by Vampire;
- death is publicly announced at the appropriate Dawn/Twilight stage.

## Wolf immunity
Vampire cannot be killed by Werewolf attack.

This immunity is evaluated by DeathManager before creating final Wolf DeathEvent.

## Win
Source rule:
- Vampire wins by eliminating the Werewolf faction and Village faction.

If final state is:
- 1 Wolf + 1 Vampire;
then Vampire wins because Wolf cannot kill Vampire and Vampire can kill Wolf.

## Hunter interaction
When Hunter dies:
- nearest Vampire dies as special Hunter/Vampire interaction.

The "nearest" player is determined by seating order.

If multiple Vampires are equally near:
- this must be explicitly resolved by a deterministic seat-order rule; do not use client timing/randomness unless the ruleset defines it.

---

# 21. GIÁO CHỦ / CULT LEADER

Faction: NEUTRAL
Strength: -7
Night priority: after core attack dependencies
Noise: 0–20 / 3 choices

## Ability
Each Night:
- recruit one living target into the Cult.

The target:
- is NOT told they were recruited;
- keeps their Night ability;
- keeps their original role;
- keeps their original faction/win condition.

Cult membership is a hidden relationship/state.

## Win
Cult Leader wins when:
- every living player belongs to the Cult.

The Cult Leader is the only role that receives the Cult victory.

Cult members do NOT automatically become Cult faction and do NOT automatically share Cult Leader's win.

## Victory timing
Check after Night resolution and after Vote resolution.

---

# 22. ROLE INTERACTION MATRIX

## Wolf Attack × Bodyguard
Bodyguard protects target:
- Wolf-only → blocked;
- All-role → blocked.

## Wolf Attack × Witch Heal
Heal cancels qualifying Wolf death.

## Wolf Attack × Tough Guy
Successful → Tough Guy survives + DOOMED.
Blocked → no DOOMED.

## Wolf Attack × Cursed
Successful → convert.
Blocked → no conversion.

## Wolf Attack × Vampire
Vampire immune.

## Wolf Attack × Lovers
Normal death/linked death applies if Wolf attack successfully kills a Lover.

## Wolf Attack × Wolf Cub
Wolf Cub death may activate future/special expanded Wolf attacks.

## Wolf Attack × Big Bad Wolf
While alive, pack gets additional adjacent victim.

## Witch Poison × Bodyguard
Blocked only under All-role protection.

## Witch Poison × Tough Guy
Normal death; no DOOMED.

## Vote × Bodyguard
Never protected.

## Vote × Prince
Prince survives; no death event.

## Vote × Idiot
Idiot cannot Skip.

## Vote × Mayor
Revealed Mayor contributes 2 vote weight.

## Death × Hunter
Hunter death creates one additional kill.

## Death × Vampire
If Hunter dies and Vampire exists, nearest Vampire dies.

## Death × Lovers
If one Lover dies, the other dies.

## Death × Doppelganger
Doppelganger copies target after target's death.

## Death × Cult
Cult membership does not transfer automatically on death.

---

# 23. ROLE STRENGTH TABLE

| Role | Faction | Strength | Noise |
|---|---|---:|---|
| Werewolf | WEREWOLF | -6 | 0–10 |
| Wolf Cub | WEREWOLF | -8 | 0–10 |
| Wolf Seer | WEREWOLF | -3 | 0–10 |
| Big Bad Wolf | WEREWOLF | -9 | 0–10 |
| Cursed | VILLAGE→WEREWOLF | -3 | 0–20 |
| Doppelganger | special | -4 | 0–20 |
| Cupid | VILLAGE | -3 | 0–20 |
| Seer | VILLAGE | +7 | 0–20 |
| Bodyguard | VILLAGE | +3 | 0–20 |
| Witch | VILLAGE | +4 | 0–20 |
| Hunter | VILLAGE | +3 | 0–20 |
| Twins | VILLAGE | +2 each | 0–20 |
| Tough Guy | VILLAGE | +3 | 0–20 |
| Idiot | VILLAGE | +2 | 0–20 |
| Prince | VILLAGE | +3 | 0–20 |
| Mayor | VILLAGE | +2 | 0–20 |
| Drunk | VILLAGE/effective | +4/-2 | effective |
| Tanner | NEUTRAL | +1 | 0–20 |
| Vampire | NEUTRAL | 0 | 0–20 |
| Cult Leader | NEUTRAL | -7 | 0–20 |
| Villager | VILLAGE | +1 | 0–30 |

---

# 24. VICTORY CONDITION TABLE

| Role/Faction | Win |
|---|---|
| Village roles | All active Werewolves eliminated |
| Werewolves | Werewolf parity condition |
| Cursed | Current faction's win |
| Doppelganger | Current copied role/faction's win |
| Cupid | Depends on Lovers state |
| Lovers | Both are final two living players |
| Tanner | Executed by Day vote |
| Vampire | Werewolf and Village eliminated |
| Cult Leader | Every living player is in Cult |
| Drunk | Effective role's win |
| Twin | Village condition |
| Neutral roles | Their own explicit condition |

---

# 25. RULE-RESOLUTION PRINCIPLES

1. Role-specific effects do not bypass DeathManager.
2. Every kill enters Death Queue.
3. Death triggers can enqueue more deaths.
4. Delayed effects use scheduled effects.
5. Conversion updates current faction atomically.
6. Victory is evaluated only at the two global checkpoints.
7. No Victory Check happens inside a chain.
8. Public information is determined by InformationManager.
9. No Reveal means no role disclosure during the game.
10. End-game role reveal is separate from Death Reveal.
11. Noise is a player-level Night requirement, not an ability-level requirement.
12. A role with multiple actions still gets exactly one Noise Task.
13. Dead players never receive future events.
14. Host Remove never reveals the removed role.

---

# 26. IMPLEMENTATION-GATING RULE

A role cannot be marked `production=true` until:
- all fields above are defined;
- target rules are defined;
- dependencies are defined;
- protection interactions are defined;
- death interactions are defined;
- victory condition is defined;
- automated role tests exist;
- interaction tests exist.

No developer may fill a missing rule using a random Werewolf variant from memory.
