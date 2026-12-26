# NSUT: The Multiverse

Read `docs/TEAM_PLAN.md` before building anything, and use the terms in `GLOSSARY.md`.

- Mission owners change only `src/missions/<folder>/` and `public/assets/missions/<folder>/`. Everything else belongs to the core lead.
- To build a Mission, follow `docs/MAKING_A_MISSION.md` and copy the pattern in `src/missions/sample/`.
- Use Phaser 3, not Phaser 4.
- Never push to `main`. Work on a branch and open a pull request.
- Before opening a pull request, run `npm run check`.
- Do not add AI credit lines to commits, pull requests or files.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels are used. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
