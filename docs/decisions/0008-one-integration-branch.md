# 0008 · One integration branch, concept code in place

Status: accepted · 2026-12-02 · supersedes [0004](0004-branching.md)

## Context

ADR 0004 kept the concept (Inspector, origami figures, identities, Threads) on its own branch,
`concept/inspector-identities`, so it could be replaced without touching the foundations, and asked
for concept code to live in separate folders (`src/components/instrument`, `src/labs`).

In practice the concept became the site. Every feature merged through `development` piece by
piece, the concept branch was retired, and the concept's code lives where its job puts it:
`src/components/inspector`, `src/lib/origami`, `src/components/sonobe`, `src/components/threads`.
The separate folders stayed empty. A rule that nothing follows is worse than no rule: it tells a
new reader something false about where code lives.

## Decision

- `development` is the only integration branch. Every pull request targets it, including
  Dependabot's version updates (`.github/dependabot.yml`). GitHub opens security updates against
  the default branch; they are moved to `development` by hand.
- `main` is what deploys (ADR 0005). It changes only through a release pull request from
  `development`.
- `main` stays the default branch: the daily scheduled deploy (ADR 0006) runs on the default branch,
  and its jobs refuse any ref other than `main`.
- Concept code is organized like any other code, by job (ENGINEERING.md, "Layers"). There is no
  `concept/*` branch and no concept folder.

## Consequences

- One path to production, `development → main`, which is easy to explain and to check.
- Replacing the concept is now a refactor across the codebase rather than swapping a branch.
  That is accepted: the layers and the one-place-per-decision rule keep each piece findable.
- The empty `src/components/instrument` folder is removed.
