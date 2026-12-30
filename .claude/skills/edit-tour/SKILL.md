---
name: edit-tour
description: "Change the guided tour of the 3D Eureka town: reorder, add or drop stops, change a stop's year, or fix a move between stops. Use whenever the user asks to rearrange the tour, move a stop, put a photograph in the tour, or smooth a transition."
---

# Edit the Eureka tour

An ordinary rearrangement takes about five minutes. Don't work out the camera again or write your own measuring scripts: the two scripts below measure every move in seconds.

1. Read “The guided tour” and “Change the tour” in [docs/eureka.md](../../../docs/eureka.md), from the task's worktree.
2. Reorder with `deno run --allow-read --allow-write --allow-env --allow-run scripts/tour.mjs order STOPS --write`. It chooses the years and crossings, and refuses to save a tour with an unmarked reversal, a misplaced `lookBackFrom` or a move it cannot fly.
3. Reword only the lines it lists under “Text to check”, in the voice of the other stops.
4. Run `tour.mjs diff`. A changed move should have nothing under “To look at”, or a reason you can give the user. Leave moves marked ✓ alone: their stops, years, cameras and crossing are as approved on main. A change to a scene, a survey or the flight code doesn't show there, so film the moves it touches. Keep a crossing's midpoint, rise, seconds and cruise unless the user asks.
5. Film only what changed: serve this worktree's site (see AGENTS.md), run `deno run --allow-all scripts/record-tour.mjs changed` and look at the sheet it makes. Never film the whole tour to check a few moves.
6. Finish as AGENTS.md says. Run `scripts/check.sh` once at the end, and review the diff yourself: a change to the order, years, crossings or connecting text needs no fresh reviewer.

Adding a new photograph (fitting its camera, building its scene) is research work, not a reorder. Say so before starting.
