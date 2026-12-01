# ADR-0059: Finish what the friction pass left (chunk 23)

- **Date:** 2026-12-01
- **Status:** Accepted (the owner's request and his three answers); the new wording waits for his reading
- **Owner decision:** Yes

## Context

Chunk 22 (ADR-0058, released as 0.11.1 on 2026-12-01) built 35 fixes and left ten findings, the unbuilt halves of
four more, four owner questions (OWNER_QUESTIONS group O) and one idea (IDEAS 6). The owner asked for the list, then:

> "Go ahead and spawn as many agents as you need using Fable 5.2 on high effort as the orchestrator/coordinator. Then
> you can spawn individual Claude Terminal Opus 5.5 high-effort agents, however many you need to get this all
> accomplished."

## Decision

1. Chunk 23 builds everything in BACKLOG B-234 (a) to (o), the guide's part of B-232 (a) that goes with it, and
   IDEAS 6 (a tank picker from the tank bar).
2. The owner's answers of 2026-12-01 to group O, each the option he picked:
   - **O1, "What next?":** "Dying young first": eggs being eaten and hungry fry join the first group ("something that
     won't wait"), above rare offers and shows. Unclaimed rewards stay in their group and show as one line with their
     count.
   - **O2, "Fits my tanks":** "Show the verdict on each card": the chip keeps its meaning (water and tank size); every
     shop card shows a small verdict tag (the offer page's verdict) so a High risk shows before the offer is opened.
   - **O3, a shared shop's pill on a phone:** "'Shared' and the count", for example "Shared · 2", if it fits the
     phone's top bar; the names stay in the dropdown.
   - **O4** (the words of chunk 22) stays open for his reading.
3. Unlike chunk 22, this chunk may change what a thing does where a finding needs it: the guide's waiting steps
   (their button, and ×3 while an animal starves) and the "A visitor!" step's objective (`src/data`). Such a change
   is kept as small as the finding needs, has a test, and is named in the commit. No balance, price or genetics
   change, no new dependency, no schema bump, no new save field unless a finding cannot be fixed without one (then
   optional and validated, as AGENTS.md says).
4. If anything under `src/sim`, `src/data` or `src/types` changes, the shared build hash changes: the release then
   deploys the shop server first, as 0.11.0 did.
5. Every line of text added or changed is in `docs/agent/design/CHUNK-23/WORDS.md` for the owner to read.
6. Built by Opus 5.5 builders at high effort in CNVS terminals, each in its own worktree, with Captain 1 (Fable 5.2)
   coordinating, merging and running the checks; the fresh reviewer stays Opus 5.5 at max effort. `main` is pushed
   and Render deployed only at the owner's go-ahead in the session.

## Consequences

- PLAN.md chunk 23 has the lanes and, when built, the checks and the review.
- OWNER_QUESTIONS group O: O1 to O3 answered here.
