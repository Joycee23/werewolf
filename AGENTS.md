# Instructions for coding agents (Codex)

You are the implementer. Claude is the architect/reviewer.

- Read `docs/ARCHITECTURE.md` and `docs/DECISIONS.md` first, then the rule files in `docs/`. Rule precedence: v3.1 ruleset > v3.0 spec/roles > DECISIONS.md. Never invent rules from other Werewolf variants; leave `// TODO(rules): …` instead.
- Do only the milestone you are asked for. Keep the existing public APIs stable unless the task says otherwise.
- TypeScript strict, ESM, Node 22. Run `npm install`, `npm run typecheck` and `npm test` before finishing; all must pass.
- The engine package must stay pure: no I/O, no Date.now(), no Math.random().
- Never send hidden information to clients except through `viewFor`.
- Do not use git push or any network deploy. Do not touch files outside this repository.
- All player-facing text is Vietnamese with full diacritics.
- Finish with a short summary: what you built, files, test count, and any TODO(rules) you left.
