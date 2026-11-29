---
# Provenance. See docs/ARCHITECTURE.md for the full note.
# ⚠ Every number on this page was read off the running brain's own log
# (`server/server.log`), off her own published state, or measured on her real
# code in an instrument IN PRODUCTION CONFIGURATION, named as such. Nothing
# here is recalled.
status: verified
sources:
  - js/brain/curriculum.js
  - js/brain/curriculum/kindergarten.js
  - js/brain/cluster.js
  - server/brain-server.js
verified-scope: |
  OVERWRITTEN 2026-11-28 (night, ~20:15 Denver). This file is a SNAPSHOT of the present and is
  overwritten, never appended. The previous snapshot (every talk-to-her record, the six
  pre-K cell passes, the probe-starvation model, the donor/VRAM arithmetic) is in git:
  git log -p docs/NOW.md.
---

# NOW — 2026-11-28, night

## Where she is

| | |
|---|---|
| ⏸ **Being shut down by Gee to clear his GPU and restart the computer** | Last read before the stop: `ela/kindergarten` → `_gateElaKReal`, **+1,289 s in the gate**, heartbeat **#281**, **+3,169 s in the cell**. **0 `still PAUSED`** all boot, one donor (`…ra4x`, RTX 4070 Ti SUPER, 8/8 clusters) never departed, `GPU proxy ready: 17/17 FULL`. **4 saves this boot, every one `17 sections, 3677.5 MB`** — motor_to_sem persists. |
| ⛔ **The kindergarten ELA gate verdict was NOT reached — twice now** | Last boot she was stopped at +5,580 s in this gate; this boot at +1,289 s. **0 `GateVerdict` lines this boot.** The readiness probe — which carries the first live read of the letter fix — runs inside this gate and **has not printed**. The verdict is owed on the next boot. |
| 🧱 **What she boots onto** | Branch `feature/teach-on-every-card` at `40273a77` code (docs commits after it). **The stall fix below is NOT built.** |

## ⛔⛔⛔ The loop stalls — measured to their cause, approved, not yet built

The stalls rose all through the gate: watchdog **13 → 123**, `EventLoop BLOCKED` **49 → 331**.

Profiled live with the existing read-only `/admin/cpuprofile` route, two 120 s windows:

```
GC                     2.1 % of window 1 · 0-2 % of every long run   ← my first hypothesis, REFUTED
window 2 (in the gate) longest busy runs 7,259 · 6,994 · 6,282 · 6,232 · 5,815 ms
                       ALL: stepAwait → step → _propagateCrossRegions   82-90 % self
                       — a full cross-projection matmul on the CPU main thread,
                         with GPU proxy ready 17/17 live
window 1 (teach lanes) ≤ 2.5 s: sync JSON saveWeights 2,487 · speech scores 2,088 (real work)
                       · jpeg-js decode on the main thread 1,773 · CPU _propagateCrossRegions 1,735
boot                   104,560 · 70,715 · 78,120 ms, phase=idle — the 3.7 GB restore + upload, expected
```

**Why:** her language cortex is **1,328,482** neurons, and every "bio-scale" protection in `cluster.js` switches on only at `size > 2,000,000` — written for a **306,000,000**-neuron cortex and never re-priced when it was rebuilt smaller:

| `cluster.js` | Above 2M | At 1,328,482 |
|---|---|---|
| `_propagateCrossRegions` | a GPU-cache miss contributes zero this tick | **runs the full CPU matmul** — the measured 5.8–7.3 s blocks |
| `stepAwait` cache policy | keep the newest landed GPU currents | **clears the cache every tick**, guaranteeing those misses |
| `_propRoundFree` / `_propRoundTrack` | one GPU propagate round in flight | unbounded — donor backlog, consistent with probe misses |
| `stepAwait` CPU-step abort | abort when the GPU is not live | off |
| intra-synapse fallback in `step` · the CPU current-write skip · five raw `this.step()` refusals | same law | off |

⛔ **This is the governing fact `.claude/CLAUDE.md` already records for transition-surprise — a guard written as an absolute size inverts when the architecture gets smaller — a second time, at about a dozen sites at once.**

**Gee's call:** *"yeah lets wait till the gate passes and saves then fix it"* + *"dont forget to do all of that"*. **The fix:** one chokepoint that prices a CPU step in synapse counts (the per-nnz cost and 2,000 ms budget the transition-surprise guard already uses), called from every site — not a dozen edited constants. ⚠ **Success, measured after a Savestart:** a gate's `BLOCKED` lines under 2 s, and a profile window with `_propagateCrossRegions` near 0 %.

## ✅ Witnessed on this boot

| | |
|---|---|
| **The no-entry set crosses a restart** | `no-entry set restored — 454 word(s)` on the first boot after a save. |
| **The pre-cell vocab pass is fast** | **22 s**, against **76 s** and **156 s** on the two boots before: 6 of 16,648 owed, 3 taught (136 fires, 19 senses), **0 asked with no definition**, 3 deferred because the service did not answer (`whereof`, `thereto`, `whereon`). |
| **Fill-the-gap names itself** | `teachStageMax=fillgap:11w(2571ms)`; fill-the-gap blocks now carry `fillgap:<n>w` tags. A 2,048-sentence pass ran **28,110 gaps in 442.6 s** against **1,049.5 s** last boot — ⚠ not attributed to the yield fix (it removes no work, and the card's load differs between boots). ⚠ Even so, `fillgap:3w` blocked 5,229 ms — impossible from 3 gaps of her own arithmetic, and the CPU-step cause above is the measured explanation. |

## ⚠ Built in `40273a77`, still owed a live read

- **Her letters.** The readiness probe and the letter→motor diagnostic read `region / 26` blocks while letter naming carves `region / 40` (her 40-symbol inventory). Bucket `z` sat on her `,` and `'` cells and `t`/`u` on digits — exactly six gates of `a→z b→t c→u`. Fixed in both readouts and the transition-surprise injection. **Owed:** `matchesCue` beyond `a`/`e`, and `[LETTER→MOTOR DIAG] first 8` reading `a→a b→b c→c`. If it does not, her identity is not carved and the probe was not the whole story.
- **A chat picture request** — the guard used `this` inside the socket handler's arrow callback. **Owed:** an image, never *"no image engine is wired in this build"*.

## Still open

- `runner:figures` ~8 s a figure (a cost; recovers). In-flight-backlog probe starvation (3 `miss=1` windows this boot). Her speech relevance (question words absent from every answer).
- ⚠ A second `/26` is in her **teaching** — the sem→motor lesson's lateral inhibition (`numBuckets: 26`). Filed for a decision, not changed.
- ⛔ **Never open a browser page against her while she has a donor.** The page is a donor, and it leaves with her clusters.

## Next boot, in order

1. Boot with **Savestart** (never `start.bat` — that wipes). Confirm `17 sections queued`, `no-entry set restored`, `GPU proxy ready: 17/17`.
2. Build the stall fix above **only once the kindergarten ELA gate verdict lands and its 17-section save follows** — Gee's order. Then talk to her (plain WebSocket, include a picture request), docs, push, Savestart, profile a gate.
