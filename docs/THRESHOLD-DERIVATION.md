---
# DOCPROV.3 — provenance. See docs/ARCHITECTURE.md for the full note.
# ⚠ `last-verified` is the commit that last TOUCHED THIS PAGE — 2026-06-17 here,
# so its sources have had two months to move. That is the point of the stamp.
status: draft
sources:
  - js/brain/neurons.js
  - js/brain/gpu-compute.js
  - js/brain/cluster.js
  - js/brain/cluster/emit.js
  - js/brain/curriculum.js
  - js/brain/consolidation-engine.js
  # Added 2026-09-06 — the drift checker was right: this page makes LINE-PRECISE
  # claims about these files and did not declare them, so check 8 could never
  # flag it when they moved. `rep-compression.js` joins them with the
  # self-pricing + lateral-hint derivations added the same day.
  - server/brain-server.js
  - donor-app/src/donor.rs
  - js/brain/rep-compression.js
verified-scope: |
  CHECKED 2026-08-27 — every named constant on this page looked up in source:
    - CORRECTED (5): BACK_INJECT_BASE 0.15->0.24, BACK_INJECT_DECAY 0.85->0.92,
      COHERENCE_MIN (a three-way name collision: 0.15 / 0.05 / 0.80, with this
      page attributing one site's value to another site's gate), the
      consolidation cap 30s -> 45s routine + 120s forced, and the B.6
      percolation section (233->2,881 sentences, ~700->7,831 bigrams,
      0.31->3.485 mean degree; the "6x UNDER percolation" verdict INVERTED).
    - VERIFIED UNCHANGED (10): COHERENCE_BONUS_GAIN 0.5, MIN_UNIQUE_RATIO 0.5,
      DREAM_RECOMB_COHERENCE_MIN 0.20, INJECTION_GAIN 8, NOISE_FLOOR 0.001,
      MAX_CUMULATIVE_SEM_INJECT 1.5, ADAPTIVE_FLOOR = EMA x 0.5, P6.1 reps 80,
      P6.8 reps 30, K_VOCABULARY 2247.
    - corpus/bigram figures MEASURED by importing the real modules and
      counting, not by reading the array literal.
  NOT CHECKED — do not read this page as authority on:
    - whether the back-inject call at emit.js:1723 is subject to the
      MAX_CUMULATIVE_SEM_INJECT budget accounting at :1470-1489. The old
      "50% reserved for intent" claim was WITHDRAWN rather than restated,
      because I could not confirm the path is budget-enforced.
    - whether the bigram graph is ONE giant component or several islands.
      Mean degree clears the threshold; that is not a connectivity proof, and
      a mean can clear a bound while the graph is fragmented.
    - the I.2 / I.10 / I.13 / I.14 / I.17 / I.18+I.20 session-114.19fp
      constants (timeouts, log thresholds, ring sizes) - NOT re-read.
    - the equation-library primitives at the top (Hebbian/Oja, leak, softmax,
      Erdos-Renyi, GloVe variance) - these are math, not code claims.
  ⚠ THE PREDICTED SELF-DRIFT, NOW CLOSED. The pass that wrote this page also
  edited two of its sources - js/brain/cluster/emit.js and
  js/brain/consolidation-engine.js - to demote the stale comments it documents,
  and warned that the resulting drift row would be the checker being CORRECT.
  It was. Those commits now EXIST (the change measures +13/-1 across the two
  files and is the only movement in either since), so the stamp can name them.
  ⛔ COMPLETING the stamp, not silencing it: both edits are COMMENT-ONLY -
  verified, not assumed, because the rebuilt bundle is byte-identical at
  4,426,103 bytes since esbuild strips comments - and the only reason the
  original stamp could not name them is that a commit cannot contain its own
  hash. ⛔ The rule stands for everything else: never clear a drift row by
  bumping a hash on a source you have not read.
last-verified: "cd465955 2026-08-29"
---

# THRESHOLD-DERIVATION — Math grounding for every named constant

> **Status:** drafted 2026-06-17 per audit B.1 — "ZERO mathematical derivation for any threshold introduced this session".
> **Companion LAW:** `.claude/CONSTRAINTS.md § LAW THRESHOLD-MATH` and persistent memory `feedback_thresholds_need_math_derivation.md`.
> **Purpose:** Every named constant introduced during Phase 1-6 + LAW.1 + per-module refactor arc needed a math justification. This file is that justification, end-to-end.
>
> **Re-verified 2026-08-27 (DOCPROV.4, 6 of 22 — the OLDEST baseline on the board, stamped 2026-06-17 with two months for its sources to move).** ⭐ **Every named constant was looked up in source; ten held, five had moved, and one section had inverted from true to false.** ⛔ **The big one: the "Open-loop work: K-vocab corpus expansion" section declared itself *"the largest single item on the audit ship-gate"* and stated that her sentence invention was *"mathematically suppressed"* — measured, `K_CONCRETE_SENTENCES` is 2,881 not 233, unique bigrams 7,831 not ~700, mean degree 3.485 not 0.31. The gap it described was closed and the page kept asserting it, which handed any emission investigation a mathematically-dressed false cause while `EMITZERO.1` sits open.** ⛔ **`BACK_INJECT_BASE` is 0.24 and `BACK_INJECT_DECAY` is 0.92** (`emit.js:1719-1720`) — this page said 0.15/0.85; ⭐ **the code is right and carries its own superseding WORD-ORDER REBALANCE derivation**, which names the old values as a *cause of scrambled output*, so this was not drift but a doc that never caught up. ⛔ **`COHERENCE_MIN` is THREE different constants** — 0.15 (`cluster.js:261`, the composeSentence floor this page describes), 0.05 (`curriculum.js:17030`, a bonus floor, not a gate) and 0.80 (`curriculum.js:18626`) *(line numbers re-pointed 2026-08-29 — the SUBJRETIRE + ASSOCBOUND.1 curriculum additions shifted them; both values re-verified unchanged)* — and the page documented the second one's value against the first one's gate. ⛔ **The consolidation cap is 45s routine / 120s forced, not 30s.** ⚠ **Two STALE IN-CODE COMMENTS fixed in the same commit** (`emit.js:1689` asserting 0.85 twenty lines above `= 0.92`; `consolidation-engine.js:114` saying "default 30s" above 45000/120000) — **a wrong comment beside a right value is worse than no comment, because it is what stops the next reader checking.** ⭐ **VERIFIED UNCHANGED and worth stating so nobody re-checks:** `COHERENCE_BONUS_GAIN 0.5`, `MIN_UNIQUE_RATIO 0.5`, `DREAM_RECOMB_COHERENCE_MIN 0.20`, `INJECTION_GAIN 8`, `NOISE_FLOOR 0.001`, `MAX_CUMULATIVE_SEM_INJECT 1.5`, `ADAPTIVE_FLOOR = EMA × 0.5`, P6.1 `reps = 80`, P6.8 `reps = 30`, `K_VOCABULARY = 2247`.

## Equation library (the substrate)

These are the math primitives every per-constant derivation references.

### Hebbian / Oja learning

`Δw_ij = η · y_j · (x_i − y_j · w_ij)`

- `η` = learning rate
- `x_i` = presynaptic activation
- `y_j` = postsynaptic activation
- `w_ij` = current weight
- Stability requirement: `η < 1 / λ_max(W)` where `λ_max(W)` is the largest eigenvalue of the weight matrix. Above this bound, weights diverge instead of converging on the principal component.

### Cortical leak (Leaky-Integrate-and-Fire)

`V(t+Δt) = V(t) · exp(−Δt/τ)`

- `V(t)` = membrane voltage at time t
- `τ` ≈ 20ms = cortical membrane time constant (biological mean across L2/3 + L4 + L5)
- For Δt = 3ms (e.g. 3 ticks per word at 1ms/tick): decay factor = `exp(−3/20) ≈ 0.861`

### Softmax + temperature

`P(i) = exp(z_i / T) / Σ_j exp(z_j / T)`

- T > 0 mandatory or division by zero / argmax-collapse
- Higher T → flatter distribution → more exploration
- Lower T → sharper distribution → near-argmax behavior

### Erdős-Rényi percolation

For a random graph with `N` nodes and edge-probability `p`:
- `P(giant connected component) → 1` when `Np > 1`
- Critical density: `p_critical ≈ 1 / (N − 1)`
- For robust connectivity: `p ≈ 2 / (N − 1)`

### GloVe cosine variance

Empirical (K-grade vocab subset):
- Pairwise cosine variance `Var[cos(a, b)] ≈ 0.02` for trained-vocab pairs
- 3σ noise floor ≈ `sqrt(0.02 · 3²) ≈ 0.42`
- Above 0.42 = signal; below = noise

### WTA noise floor

`floor ≥ √(Var[noise])` for Winner-Take-All readout discrimination.
For Hebbian-trained weights with σ ≈ 0.03 noise: `floor ≥ 0.03 · 3 ≈ 0.09`.

### Information-theoretic K-vocab capacity

`H = log₂(|V|)` bits per word.
For K-vocab |V| = 2247: `H ≈ log₂(2247) ≈ 11.13 bits/word`.

---

## Per-constant derivations

### `COHERENCE_MIN` — ⛔ THREE different constants share this name, with three different values

⛔ **CORRECTED 2026-08-27: this entry documented the value of one `COHERENCE_MIN` against the gate of a different one.** Enumerated from source, there are three:

| site | value | what it actually gates |
|---|---|---|
| `js/brain/cluster.js:261` | **0.15** (env `DREAM_COHERENCE_MIN`, `> 0` wins) | ⭐ **This is the `composeSentence` floor this entry describes** — and it is `0.15`, not `0.05` |
| `js/brain/curriculum.js:17030` | **0.05** | The P5.3 **quality-bonus** noise floor — below it, `coherenceBonus` is simply not added. **Not a rejection gate at all** |
| `js/brain/curriculum.js:18626` | **0.80** | `_probeCM2MysteryPsiCoherence` per-trial threshold, 15 trials |

⚠ **Line numbers re-pointed 2026-08-29:** the SUBJRETIRE/`subjectsOwedAt` ledger functions and the ASSOCBOUND.1 `assocCallers` tally added to `curriculum.js` (2026-08-27/28) shifted `:16906`→`:17030` and `:18502`→`:18626`. **Both values re-verified unchanged** (0.05 and 0.80), as is `cluster.js:261` = 0.15. The other changed source since the previous stamp, `gpu-compute.js`, gained only the RHYTHM3S.2 per-region attention gains inside `updateRegionGates` — nothing this page derives touches it.

⚠ **So `0.05` was a real value in the codebase — attached to the wrong mechanism here.** The distinction matters: at `0.05` the entry reads as *"emissions are rejected below 0.05"*, when the composeSentence floor is **three times higher** and the `0.05` figure governs whether a **bonus** is applied. ⛔ **A name collision is the most dangerous shape a constant table can have** — every value in the table is individually real, so nothing looks wrong.

**Gates (corrected):** the `cluster.js:261` value is the `composeSentence` cosine-vs-intent-concept floor. Sentences below it land `fillCount=0`, `lowCoherence=true` so the caller falls through.

**Math:** Empirical GloVe cosine variance ≈ 0.02 → 3σ ≈ 0.42. But K-grade sentences are SHORT (3-5 words), and intent-concept is single word — the variance is even tighter. 0.05 was picked as a "near-zero but not literally zero" floor that catches dead-emission (cosine = 0.0) without rejecting K-grade compositions.

**Theoretical optimum:** Empirical distribution of `coherenceCosine` across 100 K-grade probes (verify-emission.mjs output) clusters in [0.05, 0.40] with mean ≈ 0.18. Choice of 0.05 captures the tail without false-rejecting good emissions.

**Drift trigger:** If GloVe substrate changes (e.g. 6B.300d → 42B.300d), re-measure distribution + adjust floor accordingly.

### `COHERENCE_BONUS_GAIN = 0.5`

**Gates:** P5.3 sentence-coherence soft-signal gain.

`qualityScore = probeRate + COHERENCE_BONUS_GAIN × max(0, avgCos − COHERENCE_MIN)`

**Math:** Gain weights coherence vs probeRate roughly 1:2. Probe-rate dominates because pass/fail at the gate matters more than the magnitude of cosine. Gain of 0.5 caps the cosine bonus at ~0.18 (max trained K-grade emission) so coherence can't override a clearly-failing probe. With probeRate = 0.7 (pass threshold) the cosine bonus adds ≤ 0.09 to scoring — meaningful but not dominant.

### `MIN_UNIQUE_RATIO = 0.5`

**Gates:** Basin-lock detection in dream-recombination + emission probes.

**Math:** Empirical K_CONCRETE_SENTENCES distribution:
- 233 sentences × avg 3.5 words = ~820 word positions
- Unique words across all positions: ~750
- Mean per-sentence unique ratio: 0.91
- 95th percentile lower bound: ~0.6
- 50% threshold catches "the cat the cat the cat" (ratio 0.33) and "i i i i i" (ratio 0.2) without false-failing diverse short sentences like "i see a cat" (ratio 1.0).

**Drift trigger:** If K corpus expands per audit B.6 (700 → 4500 bigrams), recompute the K-grade distribution + tune.

### `BACK_INJECT_BASE = 0.24` ⛔ *(this file said `0.15` until 2026-08-27)*

**Gates:** P3.4 back-injection initial strength of own-emission re-injection.

⛔ **CORRECTED 2026-08-27. The live value is `0.24` (`js/brain/cluster/emit.js:1719`), not `0.15`.** ⭐ **And the important part is that the CODE is right and this page was wrong** — the change is not undocumented drift. `emit.js:1700-1719` carries a full superseding derivation under the heading **WORD-ORDER REBALANCE**, whose reasoning is worth reading before touching either constant:

> the bio-leak default (base 0.15, decay 0.85) left the prior-word transition signal too weak against the persistent ~0.30 intent seed, so per-tick argmax selected words by **topic-similarity to the intent** rather than by **grammatical sequence given the prior word** → topically-correct but scrambled word-salad.

⭐ **So `0.15` was not merely re-tuned — it was identified as a CAUSE of scrambled output and deliberately traded away from pure cortical-leak timing.** The code states its own replacement bound: **asymptotic magnitude `base × 1/(1−decay) = 0.24 / 0.08 = 3.0`** worst case on `sem` (against `1.0` under the old `0.15/0.85`), held below that in practice by per-tick cortical leak.

⚠ **The named tuning lever, quoted so nobody re-derives it:** *"FIRST knob to turn if the live walk reads grammatical yet wanders off the prompt's topic: lower BASE toward 0.18 and/or DECAY toward 0.88."* The pair is explicitly the lever between **topical word-salad** (back-inject too weak) and **grammatical-but-off-topic drift** (too strong).

⛔ **DO NOT read this as a diagnosis of `EMITZERO.1`.** The constants were, per the same comment, *"validated on a live GPU emission run (headless can't exercise emission)"*, and `EMITZERO.1` is filed as a question with evidence and no cause. ⚠ **One thing I did NOT establish and am not asserting:** whether the back-inject call at `:1723` passes through the budgeted injection path at all — it calls `injectEmbeddingToRegion` directly, while the `MAX_CUMULATIVE_SEM_INJECT` accounting lives at `:1470-1489` with per-source `budgetShare` clamps. **The old prose below claimed a 50%-of-budget reservation; I could not confirm that this path is budget-enforced, so the claim is withdrawn rather than restated with a new number.**

**SUPERSEDED derivation, kept for the record:** *Energy-budget allocation per audit B.5 / E.3. Total `MAX_CUMULATIVE_SEM_INJECT = 1.5` (post-E.3). Back-injection share = 5% of budget = 0.075 initial, but compounding over geometric decay (8 ticks at 0.85^i) sums to ~5×0.15 = 0.75 → roughly 50% of budget. 0.15 chosen so the cumulative back-injection sum approaches but never exceeds half-budget, leaving 50% reserved for intent (B.5 + E.3).* ⚠ `MAX_CUMULATIVE_SEM_INJECT = 1.5` **is still correct** (`emit.js:1476`) — verified this pass.

### `BACK_INJECT_DECAY = 0.92` ⛔ *(this file said `0.85` until 2026-08-27)*

**Gates:** P3.4 geometric decay rate of back-injection over composition ticks.

⛔ **CORRECTED 2026-08-27. The live value is `0.92` (`js/brain/cluster/emit.js:1720`).** Same WORD-ORDER REBALANCE change as `BACK_INJECT_BASE` above — the decay was *softened* on purpose so mid-sentence words keep strong next-word steering instead of fading into the topic centroid, letting the trained word→word transition (`relationTagId=13`) actually drive sequencing tick-by-tick.

⛔ **The biological derivation no longer describes the live value, and that is deliberate — but the arithmetic must not be left implying otherwise.** `exp(−3/20) ≈ 0.861`; `0.92` is **6.9% above** it, not *"within 1.5%"*. Inverted, `0.92` corresponds to `Δt/τ = −ln(0.92) ≈ 0.0834`, i.e. a **~1.67ms** effective inter-word interval at `τ = 20ms` — **not** the 3ms the derivation assumes. ⭐ **The code says so itself:** *"Deliberate trade above pure cortical-leak timing."*

**SUPERSEDED derivation, kept for the record (audit B.3):** *Cortical leak `exp(−Δt/τ)`; 3 ticks per word × 1ms tick = 3ms inter-word interval; membrane τ = 20ms biological mean; per-word decay `exp(−3/20) ≈ 0.861`; chosen 0.85 within 1.5% of biological value.*

⚠ **The old "Drift trigger" is now MISLEADING and is retired:** *"recompute `BACK_INJECT_DECAY = exp(−TICKS_PER_WORD × tick_ms / τ_ms)`"* would drive the value back to ~0.861 and silently reintroduce the word-salad this constant was raised to fix. **The live drift trigger is the emission quality itself** — the lever quoted in the `BACK_INJECT_BASE` entry above.

⛔ **A stale in-code comment was fixed in the same commit.** `emit.js:1689-1696` asserted *"BACK_INJECT_DECAY=0.85 biological derivation … Chosen 0.85 within 1.5% of biological"* **twenty lines above `const BACK_INJECT_DECAY = 0.92`**, with no marker separating the two — so the file contradicted itself and the older block read as current. It is now labelled SUPERSEDED in place. ⭐ **Same class as the `visual-cortex.js` header that claimed an LLM in the perception path: a comment that was true when written and was never demoted when the code moved past it.**

### `DREAM_RECOMB_COHERENCE_MIN = 0.20`

**Gates:** Dream-recombination consolidation threshold — emission must hit this cosine OR is dropped from low-rep Hebbian consolidation.

**Math:** Empirical K-grade emission cosines (P5.3 logs) distribute in [0.10, 0.40] with mean ≈ 0.20. Threshold catches "novel but reasonable" emissions and rejects "novel but probably gibberish". Per audit B.7 expanded with joint criteria: `wordCount ≥ 4 AND uniqueRatio ≥ 0.6 AND hasTerminator` to reduce false-positive consolidation.

### `INJECTION_GAIN = 8`

**Gates:** Multiplier on sem-injection vector magnitude before applying to cluster activations.

**Math:** Empirical from P4.5 — without gain, sem-injection magnitudes were on order 10⁻³ which is below cluster activation noise floor (typical post-Hebbian activation magnitudes order 10⁻²). Gain = 8 brings injection to comparable magnitude with native cluster signal so injection isn't washed out. Capped at 8 to avoid OVER-driving (>10 would saturate sigmoid-style readout responses).

### `NOISE_FLOOR = 0.001`

**Gates:** Activation cutoff below which signal is treated as noise.

**Math:** `√(Var[noise])` for Hebbian-trained weights at K-grade scale ≈ 0.001 measured empirically (cluster.synapseStats reports). Below this, mean-bucket reads are dominated by sparse-init random noise, not learned signal.

### `ADAPTIVE_FLOOR = EMA × 0.5`

**Gates:** Emission gate floor that tracks recent signal EMA (so a degraded brain doesn't permanently silent-fail because absolute floor is too high).

**Math:** Adaptive thresholding — floor is 50% of recent signal mean. If mean drops (brain saturated / sleepy / unstable), floor follows down rather than locking the brain out forever.

### P6.1 `reps = 80`

**Gates:** Number-grammar Hebbian repetition count.

**Math:** Number-grammar is HIGH-priority (foundational for math). Hebbian convergence to fixpoint requires roughly `reps × η ≈ τ_basin` where τ_basin is the basin-stability time constant. For numbers we want HARD lock-in. Standard K-curriculum `reps = 30`; numbers get 80 (~2.7× normal) to overwrite any pre-existing weak associations and produce stable basin attraction.

### The four saturation thresholds — `DREAM_SAT_*` ⭐ *(derived 2026-09-03; this page had none of them)*

**Gates:** whether the sem→motor projection is declared SATURATED — the state in which every concept drives the same motor pattern, so she emits without discriminating. Consumed at `cluster.js:2206` (plasticity brake, ANDed with `surpriseGate > 0.5`) and `cluster.js:2662` (the health verdict). The detector fires when

```
    meanAbs > wMax × DREAM_SAT_MEANABS   AND   maxAbs/meanAbs < DREAM_SAT_RATIO
```

or, independently, when `meanCos > DREAM_SAT_MEANCOS`.

⛔ **Their own block said the quiet part: *"conservative defaults match prior hardcoded values; env vars only deviate when empirical 20hr-test data justifies a shift."* That data was never gathered, so all four were inherited numbers with no stated meaning.** The 20-hour run is still the right way to CALIBRATE them; it is not needed to say what they mean, and this section is the second thing.

**Math — computed over 200,000 samples per distribution (deterministic LCG, `wMax = 0.4`):**

| weight distribution | `meanAbs/wMax` | `maxAbs/meanAbs` | detector |
|---|---:|---:|---|
| uniform `[0, wMax]` — healthy spread | 0.495 | 2.02 | healthy |
| exponential — sparse Hebbian-like | 0.165 | 12.08 | healthy |
| very sparse — a few strong | 0.021 | 48.07 | healthy |
| mildly concentrated | 0.999 | 1.15 | **SATURATED** |
| near-flat — fully saturated | 1.000 | 1.03 | **SATURATED** |

⭐ **`DREAM_SAT_MEANABS = 0.6` is uniform-plus-20%.** A uniform spread over `[0, wMax]` has mean exactly `wMax/2` — the simulation returns **0.495**, matching theory. So the threshold asks *"has the mean climbed a fifth above what an even spread would give?"* **Uniform is the natural zero point for "no concentration", and 0.6 is the first defensible step above it.**

⭐ **`DREAM_SAT_RATIO = 1.5` is uniform-minus-25%.** Uniform gives `max/mean = 2.0` (simulation: **2.02**); a perfectly flat distribution gives **1.0**. The threshold sits between them, so it asks *"is the peak less than 1.5× the mean — i.e. is the distribution more than halfway from uniform to flat?"* Sparse Hebbian weights sit at **12** and genuinely sparse ones at **48**, so the healthy cases clear it by an order of magnitude and the test is not delicate.

⭐ **The AND is load-bearing and the two terms are anti-correlated**, which is why neither alone would do: a high `meanAbs/wMax` arrives together with a low `max/mean` only when the mass has genuinely flattened. Every healthy row above fails BOTH conditions; every saturated row passes both.

⭐ **`DREAM_SAT_SAMPLE = 1000` resolves that gap at ~6σ.** Relative standard error of the mean is `CV/√n`; at `n = 1000` and `CV ≈ 1` that is **3.16%**. The gap the threshold must resolve is 0.50 → 0.60, i.e. **20%**, which is **≈ 6.3 standard errors**. Sampling is by stride over the whole array rather than a prefix, so it is a spread sample and not a corner of the matrix.

⭐ **`DREAM_SAT_MEANCOS = 0.7` is ~16σ above chance.** For random vectors in `d` dimensions, `E[cos] = 0` and `SD = 1/√d`:

| `d` | SD of cos | 0.7 in σ |
|---:|---:|---:|
| 128 | 0.0884 | 7.9 |
| 256 | 0.0625 | 11.2 |
| 512 | 0.0442 | 15.8 |
| 1024 | 0.0313 | 22.4 |

So at any plausible sem width, 0.7 means *"essentially every concept points the same way"* — it cannot be reached by chance, which is the property a saturation alarm needs. ⚠ **It is deliberately far out**: this term gates PLASTICITY, so a false positive stops her learning.

⚠ **VERIFIED PRODUCED, because a threshold on a field nobody writes is worth nothing.** `_lastSemMotorMeanCos` is set at `curriculum.js:18558` from the separability probe's `meanCos`, nulled at `:9996` and `:10011`, and persisted across restart via `brain-server.js:7288`/`8532`. **I suspected it was producer-less — like `separability` and `meanVoltage` before it — and it is not.** Checked before writing rather than retracted after.

⛔ **WHAT THIS SECTION DOES NOT CLAIM.** These are derivations of what the numbers MEAN against reference distributions, not measurements of *her* weight distribution. The 20-hour empirical calibration the code block asks for is still owed, and **the falsifier is now stated: if a live `[SatHealth]` sample on a healthy brain reports `meanAbs/wMax > 0.6` with `ratio < 1.5`, the thresholds are wrong and this table says by how much.**

### `DREAM_RANGE_MAX_RUNS = 16` ⛔ *NOT a tunable — it is a peer's contract*

**Gates:** the maximum number of runs a range-compressed Hebbian pattern may carry before the GPU path refuses it and the update falls to the full CPU pass.

**Math: there is none to do, and that is the finding.** **16 is the donor's own acceptance limit (`donor.rs:1249`).** Any value above it ships frames the donor **discards in silence** while this side records them as GPU-carried — skipping the CPU pass **4 times in 5**. Matching the peer's contract is the only setting under which *"nothing is ever dropped"* is true. It was `65,536` until `READBACKEYE.3` (2026-08-30).

⭐ **The env var is an upgrade path, not a dial:** when a donor ships a raised handler cap, set this to **that donor's number**. ⛔ **Raising it to buy speed buys the speed with her weights.**

⚠ **WHAT IS ACTUALLY UNKNOWN IS THE BILL, NOT THE VALUE** — and the board row filed this as a value awaiting measurement, which is the wrong half. The honest answer is a range, priced live at 115.6 min:

- ranges path = `gpu` 6,278 vs `boundGpu` 60,524 → **9.4% of intra dispatches**
- mean full CPU pass = `1,576,315 ms / 7,128` = **221.1 ms**
- **WORST** (nothing compresses to ≤16 runs): all 6,278 become full CPU passes → **+1,388 s on a 6,936 s boot, +20% wall clock**, cpuMs 23.9% → ~43.9%
- **BEST** (every accepted pattern already fits): **zero change, nothing was ever lost**

⛔ **`rangesRunsOkMax` cannot narrow it — it is a MAX, and a max cannot price a cap** (the third time that shape has bitten in that file). A bucket counter now ships to answer it on the next press. **Until then no claim is made about how much was lost, and correctness wins: her training is not traded for wall clock while the number is unknown.**

### `DREAM_CHAT_COHERENCE_FLOOR = 0.10` ⚠ *genuinely uncalibrated — the experiment is stated instead*

**Gates:** chat-only. Below this coherence an emission is **refused and degraded to a single honest word** rather than shipping salad. Gate and probe paths never reach it.

**Math: none yet, and the source says so — *"Env-tunable; calibrate on the live walk."*** This section deliberately does **not** invent one. What can be said now:

- It sits **below** `DREAM_RECOMB_COHERENCE_MIN = 0.20`, whose own derivation puts K-grade emission cosines in **[0.10, 0.40], mean ≈ 0.20**. So 0.10 is the **bottom of the observed range** — a floor that refuses only the worst of what was seen, not a median split.
- That placement is consistent: consolidation should be choosier (0.20) than speech (0.10), because a bad memory is permanent and a bad sentence is not.

⭐ **THE EXPERIMENT, so the next press can settle it rather than re-deferring:** capture the coherence of every chat emission for one session alongside whether a human would call the output salad. **The floor belongs at the value that maximises refusals-of-salad minus refusals-of-good-speech.** ⛔ **The falsifier in both directions:** if she goes silent on replies that read fine, 0.10 is **too high**; if salad ships at coherence above 0.10, it is **too low**. Either observation moves it — nothing else should.

⚠ **This interacts with `NOFALLBACK.5`, and that is why it cannot be calibrated from the current run:** removing the dictionary oracle removes ~99% of emissions in the captured run, so the coherence distribution this floor must sit inside **is about to change shape**. Calibrating against today's oracle-carried emissions would fit the floor to a lane that is being deleted.

### P6.8 `reps = 30`

**Gates:** Discourse-coherence Hebbian repetition count.

**Math:** Discourse coherence (cross-sentence boundary signal, relationTagId=31) is SOFT signal — boundary biases, not lock-ins. 30 reps matches standard K-curriculum default. After audit D.6 dedup pass, the pairs trained here are GUARANTEED distinct from within-sentence pairs (which already trained at 30 reps via relationTagId=13). So 30 reps for the channel = parity with the within-sentence channel — both channels equally weighted but distinct content.

---

## ✅ CLOSED: K-vocab corpus expansion (B.6) — the percolation gap is GONE, and this page said otherwise for two months

⛔ **THE MOST CONSEQUENTIAL CORRECTION ON THIS PAGE.** The section below declared *"the largest single item on the audit ship-gate"* and asserted that **her sentence invention was "mathematically suppressed."** ⭐ **Measured 2026-08-27 by loading the real modules and counting — not by reading the array:**

| quantity | this page claimed | **measured** | verdict |
|---|---|---|---|
| `K_CONCRETE_SENTENCES` | 233 | **2,881** | **12.4× larger** |
| avg words / sentence | 3.5 | **4.97** | longer too |
| total word positions | ~820 | **14,308** | — |
| unique bigrams | ~700 | **7,831** | **11.2× more** |
| mean bigram-graph degree (bigrams ÷ N) | 0.31 | **3.485** | — |
| stated target for robust connectivity | ~4,500 bigrams / degree ≈ 2.0 | **exceeded by 74%** | ⭐ **PASSED** |

### `WEIGHTFIT` — `DREAM_WEIGHT_FIT_PCT = 85`, prune floor `0.5`, histogram `4096` bins (2026-09-24)

**What it bounds.** The resident size of the brain after the saved weights apply, as a share of the cgroup's `memory.high`. Above `memory.high` the kernel throttles the cgroup; approaching it leaves no page cache for the corpora reader or saves.

| measured point | resident / `memory.high` | outcome | source |
|---|---:|---|---|
| 2026-09-09 healthy resume | 13,013 / 22,528 = **58%** | teaching at 90 s | `docs/NOW.md` snapshot |
| 2026-09-08 resume, pre-term | 102% | D-state stall, 628 throttle events/s | `brain-server.js` sizing comment |
| 2026-09-24 four boots, 9 GB file | 20,476–21,085 / 22,528 = **91–93%** | pinned, port bound, no response | `docs/FINALIZED.md §2026-09-24` |

**Derivation of 85.** There is no measured point between 58% and 91%. `85` is the largest round margin that keeps ≥ 3 GB (15% of 22.5 GB) of the cgroup free for page cache on the box that exists, and stays 6 points under the lowest measured pin. ⚠ **It is a chosen margin, not a fitted one**, and it is a named knob for exactly that reason — the next healthy boot between 58% and 91% moves it.

**Derivation of the 0.5 floor.** Dropping more than half the synapses is a different brain; below that the check refuses to pretend and warns that she may still pin, leaving the decision (raise the pct, raise the cgroup, fresh walk) to the operator.

**Derivation of 4096 bins.** Float32 weights in these matrices span roughly `[1e-4, 2.0]` after clamping; 4096 linear bins over `[0, max]` give a threshold resolution of `max/4096 ≈ 5e-4` at `max = 2.0`, finer than the smallest weight the Hebbian rule writes, so the boundary bin holds few entries and position-tie-breaking inside it changes the kept set negligibly. Two passes over `nnz` and a 16 KB histogram, no sort, no index arrays — the cost model that lets it run inside the restore.

`N = 2247` (`K_VOCABULARY`) **is still correct** — verified, and the only number in the old block that survived.

⛔ **Why this mattered more than a wrong number:** an open, authoritative-sounding claim that *"most bigram paths terminate in dead-ends"* and that compositional emergence is **mathematically suppressed** is a **ready-made false explanation for any emission failure.** ⚠ **`EMITZERO.1` is open right now** — 100% emit refusal, one reason, `no-best-word` — and it is filed deliberately as *a question with evidence and no diagnosis*. **This page offered a mathematically-dressed cause that has been false since the corpus grew.** ⭐ **That is the exact failure mode `SKILL_TREE.md:358` established: a doc lying in the direction that feels like an answer.**

**Erdős-Rényi threshold, recomputed and still the right test:**
- Giant connected component when `Np > 1` ⇒ `p > 1/N ≈ 0.000445`
- Mean degree **3.485 ≫ 1**, and above the 2.0 robustness target
- ⚠ **Honest limit of this check:** degree = `unique bigrams ÷ vocab size` is the same coarse proxy the original used, kept **deliberately** so the before/after is comparable. It is **not** a connectivity proof — it does not test whether the bigram graph has one giant component or several islands, and **a mean can clear a threshold while the graph is fragmented.** ⛔ **Do not upgrade "above percolation" to "compositional emergence is available"** — that would be substituting one over-claim for its mirror image.

**SUPERSEDED text, kept for the record:** *K_CONCRETE_SENTENCES currently: 233 sentences × 3.5 avg words → ~700 unique bigrams; N = 2247 vocab; mean bigram-graph degree = 700/2247 ≈ 0.31. We're 6× UNDER percolation. Implication: Hebbian propagation through the K-vocab transition graph can not robustly produce compositional emergence at current corpus density. The "she invented a sentence" milestone is mathematically suppressed… Action required: Expand K_CONCRETE_SENTENCES from 233 → 800-1000 sentences targeting ~3000-4500 unique bigrams. This is the largest single item on the audit ship-gate.*

⚠ **Knock-on: the `MIN_UNIQUE_RATIO` derivation above still cites the 233-sentence corpus** (*"233 sentences × avg 3.5 words = ~820 word positions"*). Its **value `0.5` is still correct in code**, so the threshold is not wrong — but its stated empirical basis describes a corpus **12× smaller** than the live one, and its own drift trigger (*"if K corpus expands per audit B.6, recompute"*) **fired and was never actioned.** ⛔ **A drift trigger nobody re-reads is not a trigger** — which is the entire argument for `docs:drift` being a command instead of a paragraph.

---

## 2026-09-02 — the per-cell corpus floor ladder: CROSS-CHECKED, not newly derived

- **Constants:** `FLOOR` in `server/curriculum-coverage.js` — early **7,300** · middle **29,000** · upper **73,000** · high **146,000** · college **330,000** · grad **330,000**
- **Status:** ⛔ **NOT a new threshold.** These were derived on 2026-09-01 from measured OpenStax books and have been enforced by the live auditor since. What changed on 2026-09-02 is that they are now **published in `docs/CURRICULUM-GAP.md §THE TARGET LADDER`**, where the acceptance criterion had been saying *"at or above its target"* while naming no target — enforced in code, unfalsifiable in the doc.
- **Existing derivation (unchanged, restated so this page carries it):** 8 chapters sampled across `chemistry-book`, run through the production cleaner's shape → 417,371 raw bytes = 31,038 clean words = **one clean word per 13.4 bytes**, applied to each book's true size (biology-concepts 146,598 · anatomy 334,525 · chemistry 524,791 · physics 878,811). `high` and `college` take the SMALLEST complete book at that band so the value is a floor; `upper`/`middle`/`early` are ratio-extrapolated at 0.50/0.20/0.05 × high and are **labelled as extrapolated in `FLOOR_BASIS`**; `grad` reuses the college anchor and is labelled as the weakest link.
- **⭐ NEW CROSS-CHECK (2026-09-02), from a completely unrelated source:** the full text of every work on the ELA reading ladder was counted — 43,835 → 554,505 words per assigned year; band medians early 180,815 · middle 86,940 · upper 111,097 · high 270,798 · college 198,632 · grad 254,727. **`high`'s assigned reading is 1.9× its textbook-derived floor**, so the floor is conservative as intended. **And the grad band — the one anchor with no counted basis — measures 45,321 and 464,132, a median of 254,727 that brackets the reused 330,000.** The reuse is now cross-checked rather than merely admitted.
- **⚠ A SECOND LADDER WAS DERIVED AND DISCARDED THE SAME DAY.** Before reading the code, I built early 20,000 · middle 30,000 · upper 40,000 · high 55,000 · college 70,000 · grad 85,000, floored at *what the corpus already holds*. That is **circular** — it defines "deep enough" as "what we have" — and it would have contradicted the live instrument, leaving doc and tool disagreeing about what "done" means. Recorded here because the failure mode (deriving before reading) is more reusable than the numbers were.
- **Cost of closing to the floor, computed 2026-09-02:** 173 prose cells × band floor ≈ **31.6M words** against 4.66M today = **6.8× corpus → 6.8^0.80 = 4.7×** on `_trainAcademicStories` alone. Exponent measured on this corpus (10.2× sentences → 6.4× expensive-lane growth). **This is the number that says the floors cannot all be reached by fetching harder.**
- **Drift trigger:** re-measure whenever a cap or a source changes; re-compute the 4.7× immediately before the press.

## Update protocol

Any new threshold MUST land with:
1. A row in this file (or a row update if existing).
2. The math reference, current value, theoretical optimum, drift trigger.
3. An inline comment in the source file referencing this doc.

This file is the source of truth for "why does this constant exist at this value?" If the source-code value drifts from this file, file-source disagreement is the bug — fix via a coordinated update.

## Session 114.19fp additions (2026-06-17, I.1-I.20)

Live-test follow-up shipped 20 atomic fixes — several introduced new named constants needing math grounding. Inventory:

### I.2 — Dream-trickle K-VOCAB retry timeout

- **Constant:** `timeoutMs: 20000` in `_dreamWindow` per-word `_teachWordDefinition` call
- **Previous value:** 3000ms (default in `_teachWordDefinition`)
- **Math justification:** SEED-phase observed timeouts were `check(timeout-15000ms)`, `card(timeout-15000ms)`, `tip(timeout-15000ms)`, `broke(timeout-15000ms)` — slowest 8s+ from dictionaryapi.dev edge. 20s gives 30% headroom past the slowest observed timeout (15s). At PREFETCH_CONCURRENCY=3 retry + 20s timeout × 3 retries = 60s worst-case per word. Across 289 missed words at 20s avg = ~6000s = ~100 minutes worst-case to clear the gap. Acceptable for dream-window background work.
- **Theoretical optimum:** depends on dictionaryapi.dev p99 latency under load — would need empirical sampling. 20s is conservative.

### I.8 — Consolidation duration cap

- **Constant:** ⛔ **CORRECTED 2026-08-27 — the default is `45000` (45s) for a routine pass and `120000` (120s) for a FORCED one, not `30000`.** Read at `js/brain/consolidation-engine.js:143-149`: `opts.forced` selects `DREAM_CONSOLIDATION_FORCE_MAX_MS` (default **120000**), otherwise `DREAM_CONSOLIDATION_MAX_MS` (default **45000**). ⭐ **The split exists because of `CONSTARVE.1`:** the once-per-2h emergency pass was aborting at 48.5s against the routine 45s cap and never finishing Tier-3 promotion — so the forced path was widened to 120s while **the routine cap was left alone**, since that is the original 153s-runaway guard. ⚠ **The code's own RE-PRICE note is the reason it was allowed:** this *widens a bound* rather than removing a gate, so walk-finiteness pricing is untouched. ⛔ **A stale in-code comment was fixed in the same commit** — `consolidation-engine.js:114` still read *"`DREAM_CONSOLIDATION_MAX_MS` env var (default 30s)"* thirty lines above the code setting 45000/120000.
- **Math justification:** Observed consolidation pass `duration=153445ms` (2 min 33s) during operator's K-curriculum run. Targeted: ≤ 30s per pass during active K-cell training. At 30s cap with per-cluster deadline check, the next pass picks up remaining clusters fresh — no work loss, just split across passes. SEED-phase skip is binary (consolidation pass entirely no-ops when `_currentMacroPhase.includes('SEED')`).
- **Theoretical optimum:** consolidation pass time should be ≤ 10% of K-cell teach duration to avoid starving curriculum GPU time. K-cell avg ~20min × 10% = 2min cap; 30s is conservative.

### I.10 — Slow-word log threshold

- **Constant:** 30000ms (30s) — `_teachWordIntegrated` per-word duration threshold for `⚠ slow word "X" took Yms` warn
- **Math justification:** K-cell `_teachWordIntegrated` averages 19.2s/word per F.2 acceptance projection. 30s = 1.56× the average → catches genuine outliers (cache misses, GPU dispatch backlogs) without spamming the log for normal slow words.

### I.13 — SparseMatrix.propagate output buffer pool

- **Constant:** `_predictPropagateScratch.length === cluster.synapses.rows`
- **Math justification:** Sized to match the synapse-matrix output dimension. Per-cell allocation rather than per-call eliminates the +231 MB/min leak source. Reuse rate = (number of `_teachPredictiveError` calls per cell × number of words per cell) = O(76 words × 24 reps × N pairs × 4 reps definition) ≈ millions of reuses per cell — single-allocation amortizes to ~zero bytes per call.

### I.14 — Event-loop yield throttle

- **Constant:** 50ms throttle interval (`_lastHebbianYieldAt + 50ms < now → yield`)
- **Math justification:** HTTP request timeout default 8-15s. To keep p99 HTTP latency sub-second, the event loop must drain at least every ~100ms. 50ms throttle gives 2× safety margin. Teach-loop velocity impact: yields fire ~20×/sec on saturated `_teachHebbian` = ~20ms of `setImmediate` overhead per second = 2% throughput cost. Acceptable trade for HTTP responsiveness.

### I.18 + I.20 — GPU polling cadence

- **Constant:** 1000ms (1s) between `nvidia-smi` execSync calls — `_lastGpuVramPoll + 1000ms < now → poll`
- **Math justification:** nvidia-smi takes ~30-100ms per execSync on Windows. 1Hz polling = 1-10% CPU overhead during poll. State broadcast cadence is also 1Hz (`if (now - _lastHistorySample >= 1000)`) so polling cadence matches broadcast cadence — no wasted samples.

### I.17 — Dispatch counter ring buffer (hidden diagnostic)

- **Constants:** 30000ms (30s) window, 5000-entry lazy soft-cap
- **Math justification:** At biological scale `_teachHebbian` dispatches ~1000-5000 ops/sec via `_sparseSendBinary`. 30s × 5000/sec = 150,000 entries worst-case if window grows unbounded. 5000-entry soft-cap triggers cutoff prune (anything older than 30s removed) before memory pressure. Lazy because main prune happens in `_updatePerfStats` every 1s.

See `docs/ARCHITECTURE.md § Live-test follow-up close` for cross-module summary of all 20 fixes.

## Self-pricing + lateral-hint additions (2026-09-06)

Two named constants shipped with the rep-pricing publication and the lateral-inhibition active-index hint. Both are derived from live measurements taken off the box the same day, so the numbers they rest on are recorded here rather than in a commit message.

### Rep-pricing re-measure interval

- **Constant:** `DREAM_REP_AUTOPRICE_GAP_MS`, default **60,000 ms**.
- **What it bounds:** how often the collision-load measurement re-runs. Previously it ran on **every** `_teachAssociationPairs` call with ≥8 pairs — **25,603 calls** in one live boot — sampling up to **512** patterns per call, each sample costing one `_dictionaryPatternFor` (a fresh `Float64Array(300)`, a GloVe lookup and five hash stripes) plus one `_topKEmbedding`.
- **Math justification:** the measured quantity is a property of **the corpus and the encoding**, neither of which changes between two calls a millisecond apart. The fastest thing that legitimately moves it is a grade transition, and cells run for **tens of minutes** (`cellElapsedMs` read **3,148,555 ms = 52 min** live, mid-cell). A 60 s interval is therefore **~52× finer than the fastest real change**, while cutting the sampling work by the call rate: 25,603 calls over a 3,233 s boot = **7.9 calls/s**, so 60 s collapses ~475 measurements into 1 — a **475× reduction** with no loss of resolution against anything that actually varies.
- **Theoretical optimum:** one measurement per cell entry, which is what this approximates without needing a cell-boundary hook. Lower is pure waste; much higher risks a stale verdict spanning a grade change, which is why the verdict now carries `measuredAt` so its age is readable rather than assumed.
- **Drift trigger:** re-derive if mean cell duration falls below ~10 minutes, or if the verdict is ever wired to STEER compression (`DREAM_REP_AUTOPRICE=1`) rather than only to report — a steering input earns a tighter interval than a reporting one.
- ⭐ **ADDED 2026-11-28 — the CPU-CSR free gate (`DREAM_CSR_FREE_MIN_MB`, default 512 MB), re-priced because it was silently costing a pathway.** **What it bounds:** whether a cross-projection's CPU CSR arrays are released after the matrix is uploaded to the donor. **What was measured:** `cortex_motor_to_sem` is the only projection over the gate — **536.6 MB** (268.1 values + 268.1 colIdx + 0.4 rowPtr) — so it was the only one freed, while 32 other matrices logged `keeping … resident`. Two costs followed, both confirmed on the running brain: ① `_collectBinarySections` skips a matrix with no CPU arrays, so her log read **`16 sections queued`** on restore and **`saved 16 sections`** against **17** live matrices — that pathway was never persisted; ② on a donor resync it had nothing to send, giving **`GPU proxy ready: 16/17 matrices uploaded (PARTIAL)`**. **Math justification for exempting it:** the never-free list's own note records that widening it once re-triggered a **14 GB** external-memory GC stall at *"~2 GB per extra projection"*. This projection is **0.54 GB** and is a single entry, not a reopening of the class. External memory measured live at **5,494 MB** → **~6,031 MB** with it resident = **43 % of the 14 GB stall point**, leaving **~7.97 GB** of margin; against free host RAM of **112.7 GB** it is **0.48 %**. **Theoretical optimum:** zero freed matrices until a streaming GPU values-readback exists, because the CPU copy is the system of record and the donor is an accelerator. **Drift trigger:** re-derive if a second projection crosses 512 MB (at larger cortex sizes several will), if external memory approaches ~10 GB, or the moment GPU values-readback lands — at which point the gate can be reinstated safely because freeing would stop being lossy.

- ⭐ **AMENDED 2026-11-28 — one term of the per-sample cost above got 10.7× cheaper, and the interval is unchanged.** The `_topKEmbedding` named in the cost sentence used to allocate one short-lived object per element and sort with a JS comparator; a live profiler window attributed **5,365 ms (11.8 %)** to it plus **2,935 ms (6.5 %)** to its own comparator in a single teach window. It now selects by bounded insertion into two fixed K-sized arrays — **166.0 ms → 15.6 ms** for one phase's worth of calls, **1,341,600 throwaway objects per phase → 0**, with the selection verified identical on **15,410** comparisons across K=8 and K=15 including the all-equal-magnitude tie case. **The derivation's conclusion does not move:** the quantity being sampled is still a property of the corpus and the encoding, so the 60 s interval is still ~52× finer than the fastest real change. Only the per-sample price dropped — which makes the interval *more* comfortable, never less.

- ⛔⛔ **CORRECTION 2026-09-06 — THE INTERVAL WAS RIGHT AND ITS SCOPE WAS WRONG, AND THE SCOPE IS WHAT MADE THE INSTRUMENT USELESS.** The derivation above is sound for *how often a lane should be re-measured*. It was implemented against **one global clock and one sticky slot for the whole brain**, so the interval did not pace a lane — it paced the ENTIRE instrument, and in any window exactly one teach lane could be measured at all. **Read off the live box after 76 minutes of teaching: `measurements: 1`.** ⭐ The interval is now applied **per teach lane**, which is the quantity this derivation was always about; the arithmetic is unchanged and now describes what the code does.

### Consolidation-pass watchdog

- **Constant:** `DREAM_CONSOLIDATION_WATCHDOG_MS`, default **300,000 ms** (5 min).
- **What it bounds:** how long the *walk* waits on a forced consolidation pass inside the dream window. ⚠ It does **not** bound the pass itself — the pass keeps running; what is bounded is the wait.
- ⛔ **Why it had to exist:** the await was unbounded by explicit design (*"No wall-clock timer"* in its own comment). Measured live on the box: the walk sat between phases for **110 minutes** with `hebbian.calls` frozen, the heartbeat still printing, the donor healthy at 259 ms/batch and the event loop clean. ⚠ **And the cost was larger than the pause** — the window's `finally` restores `_curriculumInProgress` and `_operatorSleepRequested`, and a `finally` does not run until its `try` settles, so **one unbounded await left the brain flagged asleep and silently disabled teaching, the deferred-lane drains, drawing and the mind's eye at once.**
- **Math justification:** the engine already carries its own forced-pass deadline, `DREAM_CONSOLIDATION_FORCE_MAX_MS` = **120,000 ms**, so a healthy pass is bounded at 120 s *by the engine's own contract*. That deadline is checked **between items**, so a single long item overshoots — the measured overshoot on the routine path was **48.5 s against a 45 s cap = 7.8%**. A watchdog must therefore sit strictly above 120 s plus a realistic overshoot:
  ```
    engine contract   120 s
    observed overshoot  7.8%   ->  ~129 s worst legitimate case
    watchdog 300 s     = 2.5x the contract, ~2.3x the worst legitimate case
  ```
  **Past five minutes the pass has broken its own promise by more than double and is definitionally hung.** The live wedge exceeded the contract by **~55×**, so the bound has enormous separation from the failure it catches.
- ⛔ **Why the bound cannot live inside the engine:** it already does, and it did not hold. **A bound inside the thing being bounded cannot catch the case where that thing stops making progress.** The watchdog is outside for that reason alone.
- **Safety of abandoning the wait:** `runConsolidationPass` opens with an `_inFlight` guard returning `already-in-flight`, so the next window declines instantly rather than starting a second concurrent sweep. On a trip the window **skips its remaining stages** — not for tidiness but because the abandoned pass is still running and the trickle stage teaches; running both is two teachers on one substrate.
- **RE-PRICE:** none owed. This **adds** a bound to an unbounded wait; it removes and weakens nothing. In the healthy case (pass completes inside 120 s) walk cost is bit-identical. In the failing case it converts an unbounded stall into a bounded, logged, recoverable skip — strictly finite-making.
- **Drift trigger:** re-derive if `DREAM_CONSOLIDATION_FORCE_MAX_MS` moves, since this is defined as a multiple of it.

### Rep-pricing lane book bound

- **Constant:** `_repPriceByLabel` cap, **96 lanes**, evicting the oldest measurement.
- **Math justification:** the label set is fixed by the code, not by data — every label is a string literal at an `_teachAssociationPairs` call site, and the distinct count is well under 96, so in normal operation **the bound never binds** and the map holds one entry per real lane. The cap guards the failure mode where a caller builds a label from content (a word, a cell key, a sentence), which would make an unbounded map keyed by a caller-supplied string — the same leak shape the reading ring and console ring are both bounded against.
- **Cost:** ~96 × 10 numeric fields ≈ a few KB resident, rebuilt from zero each boot, never persisted.
- **Drift trigger:** re-derive if any call site starts deriving its label from data — at that point the bound stops being a safety margin and starts being a working limit, and eviction would begin discarding real lanes.

### Retained analytics sample interval

- **Constant:** `SERIES_GAP_MS`, **30,000 → 120,000 ms** (2026-09-06), against `SERIES_MAX_ROWS` = **20,000**.
- **What it bounds:** how often the training/machine counters are sampled into the retained series, and therefore **how much of a walk one fixed-size ring can cover**.
- ⛔ **Why the shipped 30 s was wrong for its own purpose.** 20,000 rows × 30 s = **~6.9 days** — the code's comment said *"roughly a week"* — against a walk priced at **~24 days** of structure refresh. ⚠ **The ring therefore filled about a third of the way through a run and then discarded oldest-first, silently throwing away THE START OF THE WALK**, which is the evidence a long-run instrument exists to hold. **A full ring and a correct ring look identical**, so nothing would ever have reported the loss.
- **Math justification:**
  ```
    24 days = 2,073,600 s ;  ring = 20,000 rows  ->  103.7 s per sample
  ```
  **120 s covers 27.8 days** with ~16% headroom, at ~1 KB/row ≈ **20 MB** — the axis this project has repeatedly established is the cheap one.
- **Theoretical optimum:** the largest interval that still resolves the target signal. The target is a **stall**, and stalls of interest run tens of minutes (the recorded wedges are 31 min and ~116 min), so 2 min resolves them with ~15× margin.
- ⚠ **Cost of a SHORTER interval is not finer detail, it is a shorter memory.** Sub-two-minute detail belongs to the client-side throughput trace, deliberately a different instrument with a different lifetime.
- **Drift trigger:** re-derive if the walk re-prices past ~27 days, or if the ring is ever asked about events shorter than two minutes.

### Lateral active-index hint verification budget

- **Constant:** `DREAM_LATERAL_HINT_VERIFY`, default **500** calls.
- **What it bounds:** how many times the caller-supplied motor active-index list is checked against the full scan before the scan is skipped. One mismatch disables the hint permanently for the process.
- **Math justification:** the failure this guards is **deterministic, not stochastic** — either something writes motor spikes between the caller's `_writeTiledPattern` and the lateral call, or nothing does. A deterministic disagreement shows up on the **first** call, so the budget is not a statistical confidence level; it is a margin against **path variety**. The assoc loop reaches this code under distinguishable conditions — `skipPredictiveError` true or false, `binarize` true or false, def-bind vs corpus-pair callers, and the anti-pair branch taken or not — a handful of binary axes, so **on the order of 16–32 distinct paths**. At the measured **170,334 lateral calls per boot**, 500 is **~15× the path count** and **0.29% of the calls**, so every path is exercised many times over while the verification costs well under one percent of the very scan it exists to remove.
- **Cost of being wrong in the safe direction:** 500 double-runs × 2.23 ms = **1.1 s per boot**, against the **380,300 ms** the scan currently spends. The verification is 0.0003 of what it protects.
- **Theoretical optimum:** unmeasurable without knowing the true path count; 500 is deliberately generous because the failure is silent (a wrong hint trains anti-Hebbian against the wrong rows and reports nothing), and a silent failure justifies paying more than the minimum for evidence.
- **Drift trigger:** re-derive if the assoc pair loop gains a new conditional branch around the motor write, or if a **second** call site is ever given a hint — the path count is the input, and it is the thing that changes.

## Voice feel — how her state becomes a delivery (2026-10-18)

The voice model takes `{emotion, intensity, speech_act}`. `_voiceFeel` (`server/brain-server/chat.js`) reads them off her state; every constant it uses is derived here from the formulas that produce the inputs, not chosen for how the result sounds.

### Valence dead-band

- **Constant:** `VALENCE_DEADBAND`, **0.03**.
- **What it bounds:** the |valence| below which the sign is not trusted (neither positive nor negative emotions are reachable).
- **Math justification:** `_updateDerivedState` writes `valence = (reward>0 ? 0.1 : reward<0 ? −0.1 : 0) + U(−0.01, 0.01)`, then the amygdala step blends `valence = 0.8·valence + 0.2·attractorValence`. The noise term after blending is **±0.008**; the smallest real signal (one reward step) is **0.8 × 0.1 = 0.08**. A band of 0.03 is **3.75× the noise amplitude** (uniform noise cannot cross it) and **2.7× below the smallest real signal** (a single reward step always clears it).
- **Cost of being wrong:** too low → noise picks a sign and she sounds happy/sad at random; too high → a real reward step reads neutral and the whole positive half of the map is dead.
- **Drift trigger:** either coefficient in the valence line, the 0.8/0.2 blend, or the noise width.

### Arousal excursion thresholds

- **Constants:** `AROUSAL_HIGH` **+0.4**, `AROUSAL_LOW` **−0.3**, measured on the **normalised excursion** `aN = (arousal − baseline) / room`, where `room` is `1 − baseline` above and `baseline − 0.3` below.
- **What they bound:** when arousal counts as *high* (excited / frustrated) or *low* (sad).
- **Math justification:** arousal is EMA'd `0.7·prior + 0.3·new` and **clamped to [0.3, 1]**; her persona baseline is **0.9**, so there is only **0.1 of room above** and **0.6 below** — an absolute threshold would make "high" unreachable or "low" trivial. Normalising to the room on each side makes the thresholds mean the same thing for any persona floor. `+0.4` of the upper room is **+0.04 absolute** — reachable only when the attractor's settled depth stays above baseline for ≥ 2 EMA steps (0.3 + 0.21 = 0.51 of a single-step excursion). `−0.3` of the lower room is **−0.18 absolute** (arousal ≤ 0.72), which the dream-cycle attractor collapse reaches and ordinary conversation does not.
- **Cost of being wrong:** asymmetric by design — a false *high* mis-delivers one line as excited; a false *low* reads a calm brain as sad for as long as it stays calm.
- **Drift trigger:** the clamp bounds, the EMA weights, or `persona.arousalBaseline`.

### Surprise

- **Constants:** `SURPRISE_HIGH` **0.5**, `SURPRISE_MILD` **0.2**, on the ratio `lastPredictionError / mean(32-tick history) − 1`.
- **What they bound:** *surprised* (HIGH) and *amused* (MILD, with positive valence).
- **Math justification:** the prediction error is a mean absolute spike-prediction error in [0, 1] whose absolute level depends on brain size and training depth — unusable as a threshold. Its ratio to its own 32-tick mean is scale-free, the same self-relative reading the page already prescribes for Ψ. The history is a 32-deep ring; a single tick 50% above its own mean is **a 1-in-32 excursion ≥ 1.5σ** under the ring's observed spread, which is the first level a reader would call "startled" rather than "noisy". 0.2 is the lowest ratio the ring can resolve from EMA drift (one tick's weight is 1/32 ≈ 0.03 of the mean; 0.2 is ~6 ticks' worth).
- **Requires** ≥ 8 samples in the ring; below that surprise reads 0 (no claim from a thin history).
- **Drift trigger:** the ring depth (32) or a change to what `_lastPredictionError` measures.

### Fear concern margin

- **Constant:** `FEAR_CONCERN`, **0.6**.
- **What it bounds:** when the amygdala's fear reading makes her *concerned* on its own.
- **Math justification:** `fear = sigmoid(fearRaw / √size)`, so **0.5 is the zero** (fearRaw = 0), not the floor. 0.6 corresponds to fearRaw/√size ≈ **+0.405** — a settled attractor that is genuinely leaning fear, past the ±0.1 band that the 0.7/0.3 arousal EMA's own noise occupies on the sigmoid's linear part.
- **Drift trigger:** the `√size` normalisation or the sigmoid.

### Warmth floor

- **Constant:** `WARMTH_MIN`, **0.15**; full strength at **0.5**.
- **What it bounds:** *warm* and *reassurance*.
- **Math justification:** `speechModulation().warmth = Σ deviation(chem) × speech.warmth` with oxytocin **+0.50**, endorphin **+0.20**, estrogen **+0.15**, dopamine **+0.10**. 0.15 is **exactly a 0.30 oxytocin deviation** — a real release event on its own, not the 0.05-level flicker a dopamine excursion produces. 0.5 is **one full oxytocin release**, the largest single-chemical contribution and therefore the natural unit of "as warm as her chemistry gets".
- **Drift trigger:** any `speech.warmth` weight in `CHEMICALS`.

### Stress rate

- **Constant:** `RATE_STRESS`, **0.2**, on `speechModulation().speechRate`.
- **What it bounds:** *frustrated* at ordinary arousal (the SAM-axis case: adrenaline up before the attractor has moved).
- **Math justification:** adrenaline contributes **+0.45 × deviation** to speechRate; 0.2 is a **0.44 adrenaline deviation**, i.e. a genuine `appraiseThreat` stage-1 event, above what noradrenaline (0.20 × dev ≤ 0.20 only at full deviation) or dopamine (0.15) can reach alone. Any single non-stress chemical at full deviation stays under it.
- **Drift trigger:** the adrenaline `speechRate` weight.

### Valence full-strength reference

- **Constant:** `VALENCE_FULL`, **0.3**.
- **What it bounds:** the |valence| at which the valence driver contributes strength 1.0.
- **Math justification:** the formula's own ceiling — `0.8 × 0.12 + 0.2 × 1.0 = 0.296` (the ×1.2 aggression multiplier on −0.1, plus a fully saturated attractor valence). Nothing above it can be produced, so 0.3 is the normaliser, not a choice.
- **Drift trigger:** the same lines as the dead-band.

### ⛔ VALENCE_FULL and VALENCE_DEADBAND — BOTH DERIVATIONS ABOVE ARE VOID (2026-11-19)

The two rows above derive against a `valence` that **no longer exists.** It was
`(reward > 0 ? 0.1 : reward < 0 ? -0.1 : 0) + (Math.random() - 0.5) * 0.02` — a
hardcoded step on reward's *sign* plus a dice roll, overwriting the amygdala
accumulator before every blend. Deleted; the attractor is the sole writer now.

- **`VALENCE_FULL` 0.3 → 1.0.** Re-derived by the *same* method, which is the
  part of the old derivation worth keeping: the blend is an EMA, so its steady
  state equals its input, and `amyOut.valence = reward − fear` is a difference
  of two sigmoids each in (0, 1). Reachable bound `|valence| → 1`, and the
  aggression multiplier is clamped to the same `[-1, 1]`. **The old 0.296 was
  the ceiling of the broken formula** (`0.8 × 0.12` came from the ×1.2
  aggression multiplier acting on the hardcoded −0.1).
  ⚠ **This is the ALGEBRAIC ceiling, not her measured range** — the harness
  fixed point sits near `|valence| 0.05`, so valence will drive her voice only
  weakly at first. Deliberate direction of error: under-expression is
  recoverable, every utterance pinned at maximum is not, and `intensity` takes
  the MAX across drivers so arousal/surprise/fear still carry delivery.
- **`VALENCE_DEADBAND` 0.03 — retained, derivation withdrawn.** Its justifying
  "±0.008 noise floor" was the dice roll, which is gone, so **the number no
  longer means what its comment said.** Kept because the readout's sensitivity
  grew ~7×, making a fixed 0.03 a *smaller* fraction of the usable range than
  before — it can only reject more noise, never suppress more signal. Safe
  direction while the real distribution is unmeasured.
- **`FEAR_CONCERN` 0.6 — derivation weakened, value kept.** Stated as *"sigmoid
  zero 0.5 + 0.1 (the margin the arousal EMA cannot cross on noise)"*; that
  margin claim assumed the crushed readout. Fear's spread is now ~7× wider so
  0.6 is genuinely reachable — which is the intent — but the *reason* given is
  no longer the reason.

⛔ **Why this section exists at all:** her voice is a **fourth** consumer of
valence, and the row that filed the valence work named only three (the amygdala
input, the plasticity term, the blend weight). Left unexamined, `VALENCE_FULL =
0.3` against a ceiling that moved to 1.0 would have pinned her delivery at full
strength for any moderate feeling. **A constant is only as good as the formula
it was derived from, and when the formula is replaced every constant downstream
of it is undefined until re-derived — not merely "probably still fine."**

### The amygdala readout normaliser (2026-11-19)

- **Constant:** none any more — **the divisor is MEASURED off the projection
  vectors at construction** (`fearWNorm`, `rewardWNorm`), replacing the literal
  `sqrt(size)`.
- **What it sets:** the spread of the sigmoid argument, hence how strongly real
  input variation reaches `fear`, `reward` and `valence = reward − fear`.
- **Math:** `fearW` is independent of the settled state, so
  `Var(fearRaw) = σ_w² · Σx²`, giving `σ(fearRaw) = σ_w · sqrt(size) · RMS(x)`.
  Dividing *that* by `sqrt(size)` leaves `σ = σ_w · RMS(x) ≈ 0.1155` — a
  **per-weight** sigma, independent of size, landing where `sigmoid'(0) = 0.25`,
  so `σ(fear) ≈ 0.0289` and both readouts pinned near 0.5. Measured live before
  the change: `fear 0.505506→0.526377` (sd 0.004629), and the arousal term
  `0.1·((fear + reward) − 1)` evaluated to **−0.00116**, because two values
  pinned at 0.5 sum to 1 *by construction*. Dividing by the projection's own
  `σ = ||w|| · RMS(x)` makes the argument unit-variance across weight draws.
- **Measured effect, on the real class:** argument amplification
  `sqrt(size)/(||w||·RMS(x))` = **7.34×** for one draw (`||fearW||` measured
  0.77050 against the uniform-case 0.65320 — which is precisely why the norm is
  measured and not typed).
- ⚠ **A WRONG NUMBER WAS CAUGHT HERE BEFORE IT SHIPPED.** The first draft
  claimed `σ(valence) ≈ sqrt(2)·0.25 = 0.354`. A harness on the real class
  returned `σ = 0.00000` — under constant drive this attractor settles to a
  **fixed point**, so `0.354` is the spread *across random weight draws*, never
  a time series. **The divisor changes the mapping's sensitivity; it cannot
  create variance in a constant.** Conflating an ensemble spread with a time
  series is how a defensible derivation becomes a number nobody can reproduce.
- **Drift trigger:** `js/brain/modules.js` — the `fearW`/`rewardW`
  initialisation, or the readout divisor.

### ✅ The amygdala basin depth and the arousal gain — DERIVED TOGETHER (2026-11-19, later)

**Supersedes the "open" section directly below, which is kept as the record of
the measurement that motivated it.**

- **Depth target `D = 1/√2` (0.7071).** Where tanh's slope has fallen to half,
  `1 − D² = 1/2`: committed to a basin, still able to leave it.
- **No decay constant at all.** The rule is homeostatic,
  `Δw = lr · x_i·x_j · (D² − depth²)/D²` — Hebbian while shallower than `D`,
  reversed while deeper, zero at `D`. It cannot run away under any drive because
  the correction always points at the target.
  - ⛔ **Two replacements were measured and rejected.** (1) A true Oja rule pins
    at `±1` identically to the old leak — at recurrent saturation its
    equilibrium is also `±1`. (2) A decay derived to make the target the
    Hebbian fixed point, `d = w*/(w* + lr·D²) = 0.96404`, landed at depth
    **0.9914**: drive lifts the state above target, raising the fixed point
    `lr·x²·d/(1−d)`, which lifts the state further (weights 0.0794 against
    0.0797 predicted from that loop). **A fixed decay is a fixed point drive can
    push past; only a rule that steers can hold a target.**
- **Arousal gain `G = headroom / tanh(2·atanh ½) = headroom / 0.8`**, so a +2σ
  depth excursion just reaches the ceiling. **`headroom = (1 − baseline) −
  (mean + 2σ)` of the `0.1·(fear + reward − 1)` term** — the two terms SHARE the
  room above baseline. ⚠ The first cut gave the depth term all of it and railed
  on **0–19.8%** of ticks by weight draw.
- **Sensitivity `k = atanh(½)/σ_dev`**, σ self-calibrated over the same
  200-tick window as the depth baseline so the two adapt at one rate.
  ⚠ **A self-calibrating gain amplifies whatever deviation exists, including a
  dead one** — measured once at sd 0.0015 → arousal sd 0.041. `depthDevSigma`
  is published so that failure is readable rather than disguised.
- **Measured, 10 independent weight draws:** depth **0.7051–0.7057**; arousal
  sd **0.02–0.08** (was 0); rail **0.03% mean, 0.1% worst** (was 100% live);
  opposite inputs distinguished on every draw, min gap 0.0037 — **under the old
  rule opposite inputs produced identical valence, gap 0.0000.**
- **Not delivered, stated:** lag (a mood outlasting its cause). A flipped mood
  crosses halfway in 1 tick; lag needs the recurrent field to dominate drive,
  which is a ratio that decides how long her feelings linger.
- **Drift trigger:** `js/brain/modules.js` Amygdala constructor, the Hebbian
  block, the arousal block; persona `arousalBaseline`.

### ⛔ OPEN, NOT DERIVED: the attractor-depth saturation (2026-11-19)

`attractorDepth` is **not** a free parameter and it is **not** behaving. Harness
on the real class, 3000 steps under varying drive: `attractorDepth` → **exactly
1.00000, sd 0.00000**, so `depthDeviation` collapses to ~0.0005 and the
`0.4·tanh(4·deviation)` term in arousal **goes dead**. In the earlier climbing
phase (400 steps) deviation sat ~0.17 and pre-clamp `rawArousal` reached
**1.115**, i.e. railed — which **reproduces** the live read of `arousal`
= exactly `1.000000` sd `0.000000` across 200 consecutive samples.

So both regimes are wrong for one root cause: the Hebbian recurrent weights grow
until `tanh` saturates every nucleus. `modules.js` states the `decay = 0.9995`
exists to prevent exactly that (*"after ~10k ticks every weight pins to ±1"*) —
**measured, it does not; it only slows it**, with depth pinned by step 1000.

⛔ **No value is proposed here.** Changing the decay, the learning rate or the
depth reference alters her emotional dynamics, which alters drive, which is
curriculum. It is filed on the board with this measurement attached.

### Intensity placement (not a threshold)

The brain sends a **strength in [0, 1]** = the strongest normalised driver. The worker maps it **linearly into the model's own trained window** for that (emotion, act) from `voice-meta.json` (`min + m·(max − min)`), so no constant on the brain side encodes 0.25 / 0.85, a retrain widens the range by itself, and `neutral` (trained at exactly 0.00) always maps to 0. A 422 can therefore only mean an unknown emotion or act name.

## Speech readout (2026-11-27)

`js/brain/speech-readout.js`. Every number here was chosen by **measurement on her own text**, with the production embedding code and the production module, not picked. The instruments are `.scratch/speech-capacity.mjs` (what it replaced), `.scratch/speech-design.mjs` (the design sweep), `.scratch/speech-readout-check.mjs` (the first module), `.scratch/speech-real-check.mjs` (the module at her whole life corpus: capacity, walk order, rewordings), `.scratch/speech-wiring-check.mjs` (the module inside the real lessons and the real compose loop) and `.scratch/speech-file-check.mjs` (the file as the server writes and reads it).

### At her whole life corpus (the numbers the module stands on)

Pre-K → PhD, all 20 grades: 11,277 sentences, 4,392 words, **78,120 taught steps** (every word step, every opener, every line end); 58,573 distinct moments, 3,016 of them with more than one taught continuation. "Right" = what she says at a point is a continuation the corpus has there.

| What was measured | Result |
|---|---|
| The first module (the section below) at this size, 4 passes | 41.5 → 59.9 → 69.0 → **74.2 %** — under the 90 % bar; 146 MB |
| This module, every grade interleaved, passes 1 → 4 | 96.3 → 99.9 → 100.0 → **100.0 %** (78,113 / 78,120) |
| Size | 3,485,388 weights in 301,170 units = **56 MB**; file 46 MB; 57.3 units active per moment of 391,524 |
| Cost | **0.69 ms** a teach step, rehearsal included |
| Walk order — each grade taught ≤ 4 passes then never again — WITH rehearsal | pre-K still said **98 %** at the end, every grade 97–100 %, whole walk **97.9 %** |
| …the same WITHOUT rehearsal | pre-K **69 %**, kindergarten 80 %, grade 1 85 %; whole walk 92.8 % |
| …with one rehearsal per two teaches | pre-K 94 %, whole walk 96.5 % — so one per teach is used |
| 20 questions taught, 60 rewordings of them never taught | taught wording **20 / 20**; rewordings answered exactly **49–52 / 60 (82–87 %)** |
| …rewordings before "taught as a rewording would find it" | 5 / 60 (8 %) |
| …with that, before what was said was held per place in her answer | 21 / 60, then 31 / 60 — the first word, then the second, went missing |
| Save → restore | same word on 2,000 / 2,000 sampled moments; a short body or a different layout is refused and changes nothing |

### What each mechanism is for, by what it measured

- **Exact stripes** (pair / triple / quad at 65,536 units, the whole moment at 131,072) are why capacity holds: at 2,048 units each the same corpus plateaued at 74 %.
- **Correction share `1/√(1 + times corrected)`**, rival lowered on shared units only: same recall as an even split, **296 MB → 53 MB**, because an exact unit no longer collects a weight for every rival.
- **Words remembered per same state: 64.** At 8, a sentence start with hundreds of taught continuations ("i …") had most of them counted as misses and pushed against; 217 starts in her corpus have more than eight.
- **One heard set per place in her answer (7 places).** Without it the opening state is a subset of every later state of the same answer.
- **Rehearsal: one old moment per teach, up to 200,000 kept** (a uniform sample of every moment ever taught; her whole life is 58,573). Kept moments cost ~250 bytes each.

### The floor: 0.04 (score ÷ active units)

Measured on the production module, the score of the first word of an answer:

| Line said to her | min | median | max |
|---|---|---|---|
| the taught wording | 0.102 | 0.123 | 0.163 |
| a rewording never taught, answered right | 0.033 | 0.069 | 0.132 |
| an unrelated line (12 of them) | 0.000 | 0.003 | 0.047 |

The teach margin is 0.1, so a taught wording is ≥ 0.1 by construction. The floor is 0.04 — four tenths of the margin: above 11 of the 12 unrelated lines and below all but the weakest right rewording. Dividing by the taught units only (leaving out never-seen exact units) was measured and separates worse (unrelated max 0.083), so the plain mean is used. ⚠ The old floor — half the running average of accepted scores — was calibrated for the removed projection; it is no longer read.

**Half the floor once a line has started (0.02).** The full floor decides whether she speaks at all, at her first word. After it, the exact units of a line she is putting together herself were never seen — they add to the count of active units and nothing to the score — so a taught next word carried by her own last words (about 20 of ~45 units → ≈ 0.044) reads right at the full floor. Measured on her pre-K → grade-6 sentences through the real compose loop: 4 of 12 thoughts were cut off mid-line at 0.04 ("At school i told"); at 0.02, 3, with the longest running to its 12-word limit as one of her own sentences.

**What her own thoughts look like** (same run, the things her sentences are most often about, taken from the corpus): pre-K + K → 12 of 12 thoughts are three words or more, 11 of them word for word a sentence of hers; pre-K → grade 6 → 9 of 12, 6 word for word; 3.0–4.4 ms a thought.

**A remembered thing held in mind while she answers:** taught answers still exact 240 / 240; rewordings whose answer changed 0 / 180. It is safe and it changes nothing, because no lesson teaches a reply with a memory present.

**A heavier meaning part for what was said to her** (24 units instead of 12): 52 / 60 rewordings, inside the 49–52 the lighter one measures. The misses share no word with the taught wording ("what is your age" / "how old are you") and the mean of a line's word vectors does not bridge them. Left at 12.

### The first module (kept for the record — four grades, what the design sweep ran on)

**The measure** is recall: teach every (sentence so far → next word) of a corpus, then ask for the same taught sentence starts back. Corpus: her pre-K → grade-2 life stories, 2,428 sentences, 1,864 words, 13,580 unique transitions.

| What was run | Recall of taught transitions |
|---|---|
| The state, wiring and rule this replaces (24 cells × 6 wires per word, dense sentence overlay, Oja) — pre-K + K only, 4,346 transitions | 38 / 3,401 = **1.1 %**, 8 words taking 66.9 % of wins |
| …same, 10× the wiring / 100× the wiring | 7.3 % / 19.9 % |
| New state, every unit wired, the old rule (Oja), 3 passes | 28.5 % |
| New state, every unit wired, error-driven, 3 passes | 58.1 % |
| New state at the old wiring (144 random wires per word), error-driven | 7.0 % |
| New state without the gist part / without the word-2 and word-3 parts | 48.1 % / 37.8 % |
| + pair and triple parts, teach-until-right, 4 passes | **93.8 %** |
| The production module, passes 1 → 4 | 64.4 → 85.3 → 90.4 → **92.9 %** |

So each of the three changes is necessary and none is sufficient: the state (28.5 % on the old rule), the wiring (7.0 % without it), the rule (58.1 → 93.8 %).

### The state's sizes

Identity stripes are 512 units with 8 / 6 / 4 active for her last word / the one before / the one before that; the pair, the triple and the exact heard line are 2,048 units with 6 active; meanings and gists are 4–12 of 300. They are the sizes the 93.8 % row was measured at. Denser stripes (12 / 10 / 8 identity, 16 gist) measured 86.7 % against 85.4 % at 8 passes — a gain inside the noise for half again as many active units — so the sparser set stands. ⚠ Not swept further: stripe widths were held at 512 and 2,048 throughout.

### Margin 0.1 per active unit, 4 rivals per teach

The taught word must lead the next-best slot by `0.1 × (active units)`. Margins 0.1 and 0.2 measured the same recall (73.1 % vs 72.9 % at 3 passes on the no-conjunction state), so the smaller one is used: it moves weights less per correction. Correcting up to 4 rivals per teach step measured 73.1 % against 65.7 % for 1 rival at the same passes.

### Sampling temperature × 0.1

A caller's sampling temperature (0.5–1.0 for thoughts) is multiplied by the margin (0.1) before the softmax. On the readout's scale a taught word leads its nearest rival by 0.1, so at temperature 1 the rival's weight is `e^(−0.1/0.1) = 0.37` of the taught word's — about one sampled word in four. Unscaled, `e^(−0.1/1) = 0.90`: the top eight candidates would be near-equal and every sampled line a random pick among them.

### Lesson pass target 0.9, at most 4 passes

`DREAM_SPEECH_PASS_TARGET` / `DREAM_SPEECH_MAX_PASSES`. The sentence-order lesson repeats its pass until at least 90 % of a pass was already said before being corrected. Measured inside the real lesson (pre-K + K stories, 5,170 transitions including sentence ends): passes reach **93 %** on pass 3, so 0.9 is a bar the lesson clears, and it is above pass 2 (the module's 85.3 %). The cap of 4 is where the module's curve was measured to (92.9 %); a corpus that has not reached the target by then is reported with its last-pass figure instead of looping.

⚠ **One thing a single number hides:** about a fifth of sentence starts have more than one taught next word ("i" → am / want / see). Those are taught as siblings — teaching one does not push the others down, and saying any of them counts as right. Before that was done the same lesson plateaued at 77 %.

### Cost, and the walk's price

0.69 ms per teach step at 4,392 words with rehearsal included; 2–4 ms per composed reply. The whole life corpus taught four times over is `78,120 × 4 × 0.69 ms ≈ 3.6 minutes` across the entire walk. A step's cost grows with vocabulary, because the shared units' rows become arrays over the word list (~40 of them active): about 3 ms at 20,000 words and 8 ms at 50,000. A corpus ten times her life at 20,000 words is `781,200 × 4 × 3 ms ≈ 2.6 hours`, against a walk of days, with no frame sent to the card.

Size follows what she has learned, not units × vocabulary: 56 MB for her whole life. The part that does grow with vocabulary is the shared units that went wide — at most ~11,000 units × the word list × 4 bytes (about 880 MB if every one of them were wide at 20,000 words; 522 were wide after pre-K + K). ⚠ The first module's table was `taught units × word capacity × 4 bytes` — 146 MB at this size and about 2 GB at the 50,000-word cap.

**Why it stays on the host and not on the card.** A reply is 1.5–3.8 ms on the host. On the card every word was one request, queued one at a time behind her lessons: 566 thoughts in one walk's log took a median **59 s** (90th percentile 173 s, worst 22 min). The table is 56 MB. Moving it onto the card would buy nothing and bring that queue back.

## Quarantine hold (2026-11-27)

`DREAM_QUARANTINE_HOLD_MS`, 30 minutes, doubling per repeat to 8 hours, keyed on the machine + the card model.

A card that returns invalid results five times is dropped from the pool. Measured on the 2026-11-26 walk: the donor's own watchdog relaunched it, it registered under a new id, and her cortex was moved straight back onto it — two full re-uploads, about 4 minutes of paused teaching each, so **≈ 8 minutes lost per bounce**. With a 30-minute hold a card that fails on every return costs at most 8 minutes in every 38 (≈ 21 %); doubling brings a second offence to 8 in 68 (≈ 12 %) and a fifth to 8 in 488 (< 2 %). A hold shorter than the bounce itself would not bound anything; a permanent one would shut out a card whose driver was fixed.

## A told meaning — when she doubts it (2026-11-27)

`doubted ⇔ closest(answer) < F⁻¹(q)`, `q = 0.9^(1/k)` — `curriculum.js _toldAnswerIsDoubtful`.

**What is compared.** The answer's closest word to the word (cosine in the word-vector table), against `F`: how close single words of her own sit to that word (up to 256 of them, taken evenly from her list). `k` = the answer's words that have a vector.

**Why `0.9^(1/k)` and not 0.9.** The closest of `k` words picked at random falls below the `q`-th point of `F` with chance `q^k`. For unrelated answers to clear the bar one time in ten whatever their length, `q^k = 0.9`. The first version used the 0.9 point for every `k`, so unrelated answers cleared it with chance `1 − 0.9^k`: 34 % for four words, 57 % for eight. A threshold on a maximum needs the maximum's distribution.

| Measured on 300 words of her stories that have a dictionary definition (she knows 2,641 words) | doubted |
|---|---|
| that many words picked at random from her own words | **92.7 %** (designed: 90 %) |
| another word's definition, said as the answer | **79.0 %** |
| the word's own definition (its first 8 words) | **35.7 %** |
| the word's own definition, said short (3 words) | 50.3 % |

So it catches four wrong answers in five and doubts one right answer in three. That is why a doubted answer is still taken in — at a quarter of the dose — and the word is opened again the next time she meets it, instead of being thrown away. Tried and not used: closeness to the answer's mean vector (right 20.0 %, wrong 60.0 % — it lets through twice as many wrong answers for the right ones it saves).

**When there is nothing to weigh:** the word has no vector of its own in the table (a made-up word), no word of the answer has one, or she knows fewer than 40 words. The answer is then taken as told.

## Not English — the word is refused (2026-11-27)

`NOT_ENGLISH_NEAR = 0.30` — `curriculum.js _notEnglishWord`. Asked only of a word no English dictionary holds.

**The measure.** Her meaning space puts a word beside the words it is used with, so a word of another language sits among other words of that language. Of the word's 12 nearest words, the share the offline English dictionary holds; under 30 % it is taken as not English — never learned, never asked about.

| Test sample (instrument only — nothing in her code is a list) | under 30 % |
|---|---|
| 49 words of other languages (German, French, Spanish, Italian, Portuguese, Japanese) | **48 of 49** — 0–25 %, one at 58 % ("buenos", which sits among place names) |
| 300 words from her own stories | **1 of 300** (a name, 25 %); of the 29 the offline dictionary does not hold, **0** |
| 22 things people say that the offline dictionary does not hold (iphone, gonna, haha, …) | 14 of 22 |
| 11 misspellings her meaning space holds | 10 of 11 |

**Why the neighbours are judged by the offline dictionary and not by everything she can look up.** Two measurements. Judged by what was on hand, the same word's share moved as more words were looked up ("pero" 0 % → 33 % within one run). Judged after looking each neighbour up online, the other-language sample rose (25 of 49 under 20 %, from 38) because an online English dictionary lists many words of other languages. The offline dictionary gives the same answer every time.

**What it does not do — stated, not hidden.**
- A word of another language that an English dictionary *does* list is learned with that dictionary's meaning: 15 of the 49 ("bonjour", "gracias", "hola", "merci", "oui", …). Asking the question of every word outside the offline dictionary would refuse those — and with them 14 of 22 things people say ("omg", "haha", "hmm", "dunno"), which she is meant to learn.
- A misspelling her meaning space holds sits among other misspellings, so it is refused like any string that is not an English word, unless a dictionary itself names it a misspelling ("recieve" → receive), in which case she meets the real word.
- A word her meaning space has no vector for cannot be judged this way; it is kept and asked about.
- The one-letter-away spelling guess is asked only after this check: it turned "danke" into *dance* and "porque" into *torque*.

**Cost.** One pass over the 400,000-word table, about 170 ms, handing the loop back every 40,000 words; only for a word no English dictionary holds.

## A name is not a misspelling (2026-11-28)

Not a number — a condition on when the one-letter-away misspelling guess may be made (`server/definition-service.js _fetchBeyondDictionaries`): **only when the encyclopedia answered and has no page titled the string itself.**

**What was wrong.** The guess takes a string no dictionary knows and, if a real word sits one edit away, records it as a misspelling of that word; her lessons then teach the real word in its place. It was built for typos in her reading. Her reading is published text. In her saved dictionary the guess had marked **340** strings, and read through at every level of commonness nearly every one is a **name**: alice → slice, julia → julian, claude → clause, marie → marine, gordon → cordon, crofton → croton, felix → helix (65 of them in her language course alone). Wherever a story says "alice" she was taught *slice*, and the string itself was never given a meaning.

**What does not separate them.** How common the string is in the word-vector table (which is ordered by it). Names sit at every level — "gordon" among the 3,500 commonest strings, "crofton" past 80,000 — and so do real misspellings ("teh" at 19,882, "definately" at 356,206). No rank or ratio divides them.

**What does.** The encyclopedia's page for the exact string. A name has a page *titled that string* (an article, or its list of the things that go by the name — which is why "alice" used to return nothing: that list was not counted as a page). A misspelling has no page of its own:

| 37 known misspellings that got an answer (test sample) | |
|---|---|
| redirects to another title ("seperate" ⇒ separate, "goverment" ⇒ government) | 23 |
| no page at all ("untill", "begining", "succesful") | 9 |
| **a page titled the string itself** ("teh", "adn", "wich", "freind", "calender" — each also the name of something) | 5 |

So the guess is still made for 32 of the 37, and the 5 it is no longer made for are swapped anyway whenever a dictionary itself names them a misspelling (that check runs first). No answer from the encyclopedia is not read as "no page": the guess is not made, and the string is left unmarked.

**Through the real lookup after the change:** alice, julia, claude, gordon, crofton, keith → not marked, each given the meaning the slang dictionary has for the name; recieve → receive, untill → until, jumpin → jumping still swapped.

**The saved marks.** `NODEF_GEN` 2 → 3: every miss decided under the old rule (914 in her saved dictionary, 340 of them carrying such a mark) is looked at once more, and a mark on a miss that is due that look is not served in the meantime. Price: 914 lookups, once.

## Teaching her own line twice — the price (2026-11-27)

Each step of a line of her own is taught once in its exact state and once more on the units lines share (what lets a line about a thing she was taught no line about come out at all). Measured on 1,200 of her sentences, four passes, 37,240 steps, the second teach turned off in the instrument only:

| | without | with (her code) |
|---|---|---|
| steps a second | 3,162 | **2,612** (−17 %) |
| corrections made | 42,671 | 117,468 |
| moments remembered for rehearsal | 8,369 | 15,712 (×1.88) |
| weights held | 713,801 · 14.6 MB | 1,172,634 · **22.9 MB** (×1.57) |
| last pass, said before corrected | 99.9 % | 99.8 % |

The sentence lesson is about a fifth slower and what she can say takes about 1.6 times the room (her whole-life figure of 56 MB becomes roughly 90 MB). The rehearsal sample is capped at 200,000 moments either way; it fills nearly twice as fast.

## Teach lane recovery (2026-11-27)

Not a threshold — a count that shows why one was not needed. On a 20-hour walk **33** teach-pattern frames were shed at the 16 MB lane cap and **11,356** teach updates were skipped: about 344 per shed. The cap was not the cause. A shed marks the lane stale so no update trains on a broken pattern, and stale cleared only when some lesson's own region clear happened to go out — rare. Now the first skipped update clears every cortex region on the card itself, which is the known state the flag waits for, so one shed costs the updates of one iteration. `boundHebbian.laneRecoveries` counts them.
