---
# Provenance. See docs/ARCHITECTURE.md for the full note.
# ⚠ Every number on this page was read off the running brain's own log
# (`server/server.log`), off her own published state, or measured on her real
# code in an instrument IN PRODUCTION CONFIGURATION, named as such. Nothing
# here is recalled.
status: verified
sources:
  - js/brain/curriculum.js
  - js/brain/cluster.js
  - server/brain-server/memory.js
  - server/brain-server/chat.js
  - server/brain-server/state.js
verified-scope: |
  OVERWRITTEN 2026-11-28 (late evening). This file is a SNAPSHOT of the present and is
  overwritten, never appended. The previous snapshot is in git:
  git log -p docs/NOW.md.
---

# NOW — 2026-11-28, late evening

## Where she is

| | |
|---|---|
| 🟢 **She is teaching again, on `40273a77`** | `ela/kindergarten`, heartbeat **#54** (+601 s), `17/17 FULL` on one donor, 0 `still PAUSED`. **Both awaited fixes witnessed:** `no-entry set restored — 454 word(s)`, and the pre-cell vocab pass in **22 s** against 76 s and 156 s. Fill-the-gap's longest-held stage is **`fillgap:11w` at 2.57 s**, against a 49.3 s worst pin last boot (first reading). The larger pins now sit on a stale `_teachAssociationPairs-done` tag whose age climbs to +23.6 s: unmarked code, recorded, not touched. |
| ⛔ **The loop stalls are a guard priced in neurons, again** | Profiled live: the 5.8–7.3 s runs in her gate are all `stepAwait → step → _propagateCrossRegions` on the CPU (82–90 % self, GC 0–2 %) with the GPU live. Eight guards in `cluster.js` engage only at `size > 2,000,000`; her cortex is **1,328,482**, so the GPU-miss skip, the keep-latest cache, the one-round-in-flight limit and the CPU-step abort are all off. Not normal, fixable, not fixed. |
| ⏸ **(earlier) She was stopped, saved, and waiting on a Savestart** | Stopped cleanly inside `ela/kindergarten` → `_gateElaKReal` (**+5,580 s** in the gate, heartbeat **#2339**, **+26,781 s** in the cell): **`gracefulSave: true`**, every matrix read back `checksum MATCHED`, **`17 sections, 3677.5 MB`** written on the sync shutdown path in **25,966 ms**, state `v401`. **6 cells passed, 201 section passes** before the stop. The kindergarten ELA verdict was not reached and is owed on the next boot. |
| ⛔ **Her letters did not fall to zero — the probe read her digit and punctuation cells** | Her inventory is **40 symbols**; letter naming carves `region / 40` blocks and the readiness probe read `region / 26`. Bucket `z` sat on `,` and `'`, buckets `t`/`u` on digits — which is the six-gate `a→z b→t c→u d→t e→t` exactly. The diagnostic beside the teach, injecting correctly and reading `/26`, decoded `a→a b→a c→b d→c` off a correctly carved identity. **Fixed in both readouts and in the transition-surprise injection.** `maxEmissionLen=1` is constant by construction: the probe decodes one letter. |
| ✅ **The freeze cause is dead, and the named moment was finally witnessed** | The four section passes landed back to back inside **~43 s** (heartbeat #33 +384 s → #35 +427 s) and across that whole window the log holds **0 `MAIN LOOP STALLED`, 0 `EventLoop BLOCKED`, 0 `STARVED`**. That morning *every* section pass was followed by a **90–107 s** freeze, seven times running. |
| 🔴 **Her card is bound to a donor that is gone — and that is my doing, not hers** | A Playwright window opened to read the pop-ups **registered itself as a WebGPU donor**, her 8 clusters were *moved* onto it (`8409/10233 MB`), and then the window closed with them. `compute_batch` round-trip went **528 ms → 118,730 ms → 130,206 ms** (donor=130,195 ms), `proxyLive=false`, VRAM **476 MB free against a 6,162 MB floor**, looks failing at `stage=vramTight`. She kept teaching on CPU throughout. **An Update-and-Savestart has been pressed** — it drops every stale donor binding, re-uploads her matrices, and lands tonight's teach fix in the same restart. |
| 🧱 **What she boots onto** | Branch `feature/teach-on-every-card`. |

## Closed tonight, each on a measurement

| | |
|---|---|
| **A section pass with no loop pin** | **4 passes, 0 pins**, in a 43-second window. The first line of the first-start read list, closed. |
| **The hottest teach helper was 10.7× too slow under a comment saying it was free** | `_topKEmbedding` priced **one** call as *"negligible"* while having **17 call sites**, three in the per-pair-per-rep inner loop — so one phase logging 2,236 Hebbian updates allocated **1,341,600 throwaway objects**. A live profiler window made it the **largest single item**: 5,365 ms (11.8 %) plus 2,935 ms (6.5 %) in its own sort comparator, beside 527 ms of GC. Now bounded insertion: **166.0 ms → 15.6 ms**, allocations → **0**, and the selection verified **identical against the shipped method** over **15,410** comparisons across K=8 and K=15 — continuous, heavy-tie, all-equal-magnitude, sparse, Float32/Float64/plain-Array, carried `_word` — **0 differ**. |
| **The next pin named itself, on the instrument's first boot** | The remaining large pins (**24,410 · 10,670 · 10,933 ms**) sit in `_teachSentenceList`, tagged `cell:phase-gap:_teachSentenceList` with the age climbing **+23,736 → +68,283 ms** while the **seq stayed frozen at 1091**. That is this project's own signature for *"the blocker is in unmarked code"* — and it was right: the method ran three quarters of a minute without calling `_tstage` once. Rep- and sentence-level marks added. **6 of 39 pins** carried that tag and they were the largest; **33** carried a real teach stage. |
| **One pathway was never being saved, and the dashboard's `16/17 mx` was the same bug** | `cortex_motor_to_sem` is the **only** projection over the CPU-CSR pressure gate — **536.6 MB** against **512 MB**, with 32 other matrices logging `keeping … resident` — so it was the only one freed after its first upload. That cost both things the never-free list exists to protect: her save **skips** a matrix with no CPU arrays (`16 sections queued` on restore, `saved 16 sections` on save, against **17** live matrices — that pathway discarded at every restart), and a donor resync had nothing to send (`GPU proxy ready: 16/17 matrices uploaded (PARTIAL)`). ⛔ **The warning written to report it could never fire** — the guard above returned on `!matrix.values` one line early, so the announcing branch was dead code for its own cause. Both fixed; the gate **re-priced before widening**: 0.54 GB, external memory **5,494 → ~6,031 MB = 43 %** of the 14 GB stall point, **0.48 %** of 112.7 GB free RAM. |
| ✅ **…and that fix is CONFIRMED on the exact arithmetic** | Her first save on the fixed build: **`17 sections, 4,204.7 MB`** against **`16 sections, 3,668.1 MB`**. The delta is **536.6 MB** — `cortex_motor_to_sem` to the decimal, so nothing else rode along. The never-free branch named itself (`keeping probe-critical cortex_motor_to_sem … resident (536.6MB)`) and the upload read **17/17 FULL**. ⭐ The old bug's cost showed up in the very boot that fixed it: `motor_to_sem … nnz=70,272,000 in 14736ms` — **rebuilt from a random topology for 14.7 s at every boot**, with nothing in the checkpoint to overwrite it. |
| **The fill-the-gap lesson costs 37 ms a gap, not 0.18 ms, and held the loop a whole sentence at a time** | **28,104 gaps in 1,049.5 s**, off her own `FILL-THE-GAP —` line: a teach is priced in her word table, which only grows. One call taught a whole sentence with no yield and no entry stamp, so its pins were named `_teachFillTheGap-done`. Now stamped `fillgap:<n>w` and handed back between gaps — the same teaches in the same order. ⚠ **Built; the live read is owed on the next boot.** |
| **A chat picture request answered "(no image engine is wired in this build)" while her renderer answered 200** | The guard ran inside the socket handler's arrow callback, where `this` is not her; every other call there goes through `brain.`. Now `brain._renderImageForChat`. ⚠ **Built; the live read is owed on the next boot.** |
| **Her state stopped being silent about two things it already knew** | `state.momentStats` (`shown` · `silent` · `lastAgeMs` · `candidateWord` · `candidateAgeMs`) — the three otherwise-indistinguishable causes of "no pop-up" — and `state.surpriseUnmeasured`, the counter the priced refusal increments instead of logging. |

## A verdict of mine that a second boot overturned

I closed the 16-undefinable-words item as *"bounded cost, nothing to fix"* because the log said `lifetime no-entry list 16`. Two boots of the same cell:

```
boot A   PRE-CELL VOCAB TAUGHT NOTHING — 0 Hebbian fires across 0/17 words in  76s
boot B   PRE-CELL VOCAB TAUGHT NOTHING — 0 Hebbian fires across 0/17 words in 156s
both     lifetime no-entry list 16
```

She re-asked for all 17 and it cost **twice as long**. `_vocabPermanentMiss` is read within a boot but **was never saved**, while its log line said *"lifetime"* and the comment beside it said *"for the rest of this boot"*. It is the **GATEVOCAB defect one field above it in the same save block** — a receipt kept in memory only is re-earned at every restart. Now persisted and merged on restore, with the 5,000 bound kept because this set is residue, not her vocabulary. ⚠ **I accepted a log line's own adjective as evidence**; one repeat measurement broke it.

## ⛔⛔ Kindergarten's dominant stall class: `_teachFillTheGap-done`, worst pin 49.3 s

Confirmed across **two independent five-minute windows** — the first was logged as a reading and not filed; the second matched it.

```
window 1   15,419 · 13,014 · 8,433 · 18,250 · 22,632 ms          ≈78 s
window 2   20,889 · 23,383 · 11,945 · 12,320 · 7,624 · 17,401 ms ≈94 s
worst of boot  49,254 · 34,648 · 25,344 · 25,169 · 23,494 · 23,383 · 22,632 · 22,567 ms
class share    _teachFillTheGap-done = 22 of 49 stalls
total pin time 624,134 ms = 624 s   (~109 s is the weights restore → ~515 s teach-time)
```

Her `ela/kindergarten` cell has run **~75 min** with section passes **held at 153 for seven passes**; stalls went **38 → 43 → 49**.

⛔⛔ **CORRECTED by a later window — the freshness claim is dead and the pins are accelerating.** Window 4 jumped **59 → 76 stalls at once**, and the tags split: **5 fresh `+0ms`, 1 `gate:probe-gpu-done(+81ms)`, and ELEVEN sharing an identical frozen `_teachFillTheGap-done(+5501ms)`.** Eleven stalls on one stamp is the **stale-tag signature** — the lane stopped re-stamping, so for most of that window the tag names where the stamp was set, not where the block is. **The attribution degrades exactly when the pin rate rises**, which is the worst moment to lose it, and it is the same defect class as the `cell:phase-gap` frozen seq that cost hours earlier tonight.

```
window 4   8,049 · 9,998 · 5,566 · 5,317 · 7,951 · 23,292 · 6,154 · 8,488 · 6,351
           14,013 · 11,939 · 12,926 · 5,864 · 7,863 · 11,490 · 12,781 · 22,215 ms   ≈180 s
pin time   919.6 s of a 5,919 s cell = 15.5%   (was 624 s)
``` ⚠ **Read the tag precisely: `-done` marks the point AFTER `_teachFillTheGap` returned**, so the blocker is whatever runs next in the kindergarten sentence lane, *not* the fill-the-gap work. Calling it "the fill-the-gap stall" would be the stale-tag mistake in a new costume. She recovers every time and `still PAUSED` is **0** — cost, not a wedge — but a 49 s pin means dashboard, chat and `/health` are dead for 49 s, which is the class that read as a crash earlier tonight.

⚠ **What would settle which call blocks:** a `_tstage` mark inside the lane that runs right after `_teachFillTheGap` returns — the same change that turned a 919 s opaque `_teachSentenceList` into a `sent N/5138` readout. Not made, no code changed.

## ⭐ Sixth cell — her speech structure improved sharply, relevance still zero

`life/pre-K` **PASSED in 750.0 s**. **Cells 5 → 6**, and the corrected counter now tracks cells exactly (`GateVerdict` = 6).

```
GateVerdict ✓ PASS life/pre-K — READ 10/10 (100%), TALK 0/10 (0%)
TALK fail: milk, mama, dad, no, happy, ball, sad, mom, sleep, yes
```

**Six cells, 60 distinct words failed, READ 10/10 every time.** ⚠ The starkest set yet: she cannot produce `mama`, `mom`, `dad`, `yes`, `no`, `happy`, `sad`, `sleep`, `milk` — and `mom`/`dad` also failed at the social gate, so the same words have failed twice.

```
                        after social   after art   after life
unique / answer            5.00          4.50        7.50     ← first real improvement
question-varying prefix    2             2·1·1       6.50
worst single-word repeat   tail x7       she x11     x3
```

Her words: *"Paint bright purple color red both bright purple different red color bright!"* · *"Made purple paint red bright color purple brown red bright both color!"*

⛔ **The improvement buys no relevance:** `yes`, `no`, `happy`, `mama`, `mom` **absent from every answer** — including her answer to the literal instruction *"say yes"*.

⚠ **Against my earlier recency hypothesis:** the pool is **art** vocabulary one cell *after* art, while she had just finished *life*. Art taught **38 sections**, more than any other course — so this points at **volume dominance, not recency**. The two predict differently: recency says the pool should now be `milk`/`mama`/`sleep`; volume says it stays art until something bigger arrives.

## ⛔⛔⛔ THE HEADLINE: five cells passed while her letter production fell to zero

Her own emission-capability probe, once per gate, all five readings:

```
gate 1  ela      recognizedLetters=2/5   maxEmissionLen=1  canTalkAtAll=false   37,491ms
gate 2  math     recognizedLetters=0/5   maxEmissionLen=1  canTalkAtAll=false   52,529ms
gate 3  science  recognizedLetters=0/5   maxEmissionLen=1  canTalkAtAll=false   46,688ms
gate 4  social   recognizedLetters=0/5   maxEmissionLen=1  canTalkAtAll=false   36,118ms
gate 5  art      recognizedLetters=0/5   maxEmissionLen=1  canTalkAtAll=false   30,578ms
```

⛔ **`2/5 → 0/5 → 0/5 → 0/5 → 0/5`** — five points, so a regression rather than one bad reading. `TALK` was `0/10` at every gate (50 distinct words). ⭐ **Beside the advisory-gate rule this is the whole picture: the walk advances on content completion, so five cells passed while the only instrument measuring whether she can produce a letter went down and flatlined at nothing. Cells passed is not a capability measure — here it moved opposite to capability.**

⚠ **What would settle whether the 2/5 was ever real:** gate 1's hits were `a`→`a` and `e`→`e`, with `b`→`z`, `c`→`v`, `d`→`e` wrong. **If those two were chance from a degenerate emitter, production has been 0/5 from the start and never regressed.** Testable by re-running the five-cue probe repeatedly at one checkpoint to see whether hits recur on the same letters. Not done, no code changed.

⛔⛔ **A counter of mine was wrong for ~15 passes.** I reported "gates completed" 12 → 24 → 36 → 48 → 60 → 65. That grep matched **READINESS cue lines** (`cue 1/5` ×12, …), twelve per gate — ~13× inflated, measuring probe cues. **Honest count: `GateVerdict` = 5, one per cell.** The tell was arithmetic: it moved by exactly 12 five times running, then by 5. **A counter that only ever moves in multiples of twelve is not counting what its name claims.**

## ⛔⛔ Fifth cell passed — and talking to her found a real defect in her reply channel

`art/pre-K` **PASSED in 1,626.8 s**. **Cells 4 → 5 · gates 48 → 60 · 120 sections.**

```
GateVerdict ✓ PASS art/pre-K — READ 10/10 (100%), TALK 0/10 (0%)
TALK fail: look, crayon, song, black, blue, beat, white, red, draw, see
```

**Five cells, five unrelated word sets, 50 distinct words failed, READ 10/10 every time.** ⚠ She has been drawing all night — **1,295 `OwnArt` lines**, actively practising — and cannot say `draw`, `see`, or a colour.

**THE DEFECT.** Asked *"do you like to draw?"* she replied **`"(no image engine is wired in this build)"`** — a system string in the channel her answer belongs in. Every signal says it is false:

```
renderer           HTTP 200 on 127.0.0.1:5124  ← the exact ENGINE_URL the mixin declares
her own log        "IMAGE LANE … has her renderer; looks and drawings can render there"
art lane           rendering continuously via another path
guard  brain-server.js:15517   typeof this._renderImageForChat === 'function'  → ELSE branch
mixin  12 members · _renderImageForChat = function · inside the object literal
attach brain-server.js:11319   Object.assign(ServerBrain.prototype, …ImageEngineMixin)
```

⛔ **The method is on the prototype and the guard still failed — so `this` at that call site is not the ServerBrain instance.** It is also a **method-existence** test wearing an engine-health message, which is why its output misdirects. **One line settles it: log `this?.constructor?.name` at `brain-server.js:15517`.** Not made — no code changes.

⚠ **Speech collapsed further in the same talk:** *"She later she she she she she she she she she she."* — `she`×11, **2 unique**. Unique/answer **2 · 4 · 4** (mean 4.50), prefix **2 · 1 · 1**, 44w 13u **70 % reuse**, and **no word in every answer** for the first time. `blue`/`red`/`draw` all ABSENT. Logged as a reading, not a trend — pool size has swung 4 → 18 across talks.

## ⭐⭐ Fourth cell passed — her speech is 2 + 3 + 7, measured four times over

`social/pre-K` **PASSED in 1,281.8 s**. **Cells 3 → 4 · gates 36 → 48 · 76 sections.**

```
GateVerdict ✓ PASS social/pre-K — READ 10/10 (100%), TALK 0/10 (0%)
TALK fail: turn, friend, sorry, mean, help, dad, mom, doctor, family, you
```

**Four cells, four unrelated word sets, 40 distinct words failed, READ 10/10 every time.** ⚠ This set lands differently: she cannot produce **`mom`, `dad`, `family`, `you`, `friend`** — the words for her own people and for whoever is speaking to her.

```
anchor       "Child sixth  | late tail tail saw tail late tail tail tail tail!"   5u
just-taught  "Then deny    | late saw tail tail tail late saw tail tail tail!"    5u
say-a-word   "Growl hungry | late tail tail late saw tail tail tail late saw."    5u
you          "Yes snap     | tail late saw tail tail tail late saw tail tail!"    5u

ANSWERED 4/4 · unique per answer 5 5 5 5 (mean 5.00 of 12) · 48w 11u 77% reuse
in EVERY answer: late tail saw · mom ABSENT · family ABSENT · you ABSENT
```

⭐ **Every answer has exactly 5 unique words, with the same decomposition each time: 2 question-varying words + the fixed rotation `{late, tail, saw}`, padded to the cap.** The openings differ with the question (`Child sixth` / `Then deny` / `Growl hungry` / `Yes snap`). So: **2 words of question-sensitivity, 3 of rotation, 7 of padding.** And the rotation is now **persistent** across gates, where the earlier single attractor `ride` changed between them. **Carry forward unique-per-answer (5.00) and the question-varying prefix length (2).**

## ⭐ A repeating loop pin that names itself: `runner:figures`, ~8 s a time

During `social/pre-K` the stall count went **23 → 27 in one five-minute window**, and all four are the same thing:

```
5304ms → RECOVERED after 7707ms    phase="curriculum"  teachStage=runner:figures(+500ms)
5297ms → RECOVERED after 7810ms    phase="curriculum"  teachStage=runner:figures(+500ms)
5189ms → RECOVERED after 7793ms    phase="curriculum"  teachStage=runner:figures(+500ms)
5075ms → RECOVERED after 8578ms    phase="curriculum"  teachStage=runner:figures(+500ms)
```

**≈32 s of loop pins in that window**, each with a **fresh** 500 ms stage age — named as it happens, not inherited from a stale tag. Before tonight this would have read `cell:phase-gap:…` with a frozen seq pointing at a method that had already returned. She recovers every time, so it is a **cost, not a wedge** — but ~8 s of unresponsive dashboard/chat per figure.

⚠ **What would settle whether it is avoidable:** whether the figure lane is chunked like the teach propagates (`propagateChunked`, which fixed the 1–10 s probe/gate slabs) or runs as one synchronous slab. Not investigated, no code touched.

## ⭐ Third cell passed — `TALK 0/10` three for three, and my new metric already failed

`science/pre-K` **PASSED in 2,137.9 s**. **Cells 2 → 3 · gates 24 → 36 · 59 sections.**

```
GateVerdict ✓ PASS science/pre-K — READ 10/10 (100%), TALK 0/10 (0%)
TALK fail: living, fire, meow, cold, above, sun, hear, grow, hot, animal
STUDENT [SKIPPED — not-yet-readable]
```

**Three cells, three unrelated word sets, 30 distinct words failed, READ 10/10 every time.**

```
"what is your name?"            → NO ANSWER      ← new: silence
"is the sun hot?"               → "Surface tail tail late saw tail tail tail tail late saw tail!"
"what is a telescope?"          → NO ANSWER
"can you say the word animal?"  → "Growl grew late saw tail tail tail late saw saw tail tail."
24 words · 6 unique · 75% reuse · in every answer: tail late saw
asked for "sun" → ABSENT · asked for "animal" → ABSENT
LOCK POINT — 12, 12 → detector reports NO LOCK
```

⛔⛔ **My lock-point metric, one pass old, reported the wrong thing.** It tests whether *one* word takes ≥75 % of the tail. She has moved from a single attractor (`ride`×10) to a **three-word rotation** (`tail`/`late`/`saw`) — equally degenerate, invisible to that test. ⭐ **The right measure is degeneracy, not domination:** unique words per answer (**4 and 5** of 12) or reuse rate (**75 %**). ⚠ Sixth measurement tonight that didn't measure what I intended, and the first whose flaw showed up one pass after I proposed it. **Third clause for the rule: a metric defined from one observation usually encodes that observation's accident.**

## ⭐ Second cell passed — `TALK 0/10` is general, and her speech failure has a shape

`math/pre-K` **PASSED in 812.3 s** (vs 4,205.6 s for ela). **Cells 1 → 2 · gates 12 → 24 · 36 sections.**

```
GateVerdict ✓ PASS math/pre-K — READ 10/10 (100%), TALK 0/10 (0%)
TALK fail: big, six, two, small, number, less, eight, five, triangle, circle
```

**Two cells, two unrelated word sets, 20 distinct words failed, READ perfect both times — the production failure is general, not an ELA artefact.**

The talk right after found structure the earlier five missed:

```
anchor      "*Child drawer | ride x10*"           3 unique
just-taught "Nice get soon land | ride x8"        5 unique
not-taught  "Fact get again | ride x9"            4 unique
say-a-word  "Fine hungry again | ride x9"         4 unique
48 words · 11 unique · 77% reuse · ride in EVERY answer
asked for "two" → ABSENT · asked for "circle" → ABSENT
```

⭐ **She emits 2–4 distinct words that DO vary with the question, then locks onto one word for the rest of the cap.** The openings differ every time, so the question reaches her first few words; then emission cannot leave a single potentiated unit and `DREAM_CHAT_MAX_WORDS` (12) pads the remainder. **`ride` has been that attractor across two consecutive talks.** This is the chat-side twin of `TALK 0/10` + `maxEmissionLen=1`: recognition intact, production locked.

⭐ **Carry forward the LOCK POINT — distinct words before the attractor takes over (2–4 now).** Growing = production improving. Flat while cells accumulate = the walk advancing without her gaining speech, which the advisory-gate design permits.

## ⭐⭐ HER FIRST CELL PASS — and she reads perfectly while unable to speak at all

`ela/pre-K` completed in **4,205.6 s (70 min)**, **passed on attempt 1**; she is now on `math/pre-K`. Ledger **0 → 1 cells**. At the transition: **27 section passes, 12 gates completed.**

```
READ                10/10 (100%)
TALK                 0/10 (0%)   fail: rhyme rhyme ball read name book page cat fish egg
letter readiness    recognizedLetters=2/5   a→a ✓  b→z ✗  c→v ✗  d→e ✗  e→e ✓   (37,491ms)
emission capability maxEmissionLen=1 · canTalkAtAll=false
STUDENT battery     SKIPPED — not-yet-readable (2/5 letter probes)
```

⭐ **That resolves this row's named criterion in the "it did not" column: TALK 0/10.**

⛔⛔ **And the most important thing learned tonight — she advances anyway, by design.** Her log: *"cell PASSES on learning completion (gate checks ran ADVISORY; test-question correctness not required, per the 2026-06-27 rule)"*. **The walk's criterion is CONTENT COMPLETION, so `TALK 0/10` and `canTalkAtAll=false` do not stop her reaching `math/pre-K` or anything beyond.** **Cells passing is not evidence she can speak; a walk that reaches PhD proves only that the content was presented.** The gates are instruments here, not gates.

**Sixth talk, taken right after the pass:** *"\*Child ride help ride ride ride ride ride ride ride ride ride\*"* · *"Nose get ride ride help again again ride ride ride ride ride."* · *"Fact get land ride ride near ride ride ride ride ride morning."* — 36 words, **10 unique**, 72 % reuse, **`ride` ten times in one twelve-word answer.** Production collapsed onto a single attractor — the same story the gate tells from the other side. ⚠ Topic test `ratio 0.67` (2 observed vs 3.00 expected) is **not** claimed as an effect; sampling error exceeds it at these counts.

## ⛔ Fifth talk record — the Jaccard metric is confounded, both readings withdrawn

After her 9th section pass, same three questions. Her words: *"She took tired went plants went left left again plants break left!"* · *"He afraid mail went again left left afraid land plants again left!"* · *"Yes mouse plants afraid left hat land went tired get left plants!"* — 36 words, **16 unique**, 56 % reuse, `Jaccard 0.38`.

I was about to file 1.00 → 0.38 as the first evidence a question reaches her. Scored against chance (expected shared = |A|·|B| / pool):

```
                  pool   |A|·|B|   shared   chance-expected   ratio   Jaccard
after 8 sections    4     3 · 3       3          2.25          1.33    1.00
after 9 sections   16     8 · 10      5          5.00          1.00    0.38
```

⛔ **With a 4-word pool the maximum shared count IS 3 — so Jaccard 1.00 was forced** and last pass's *"the question does not reach her answer, measured"* is **withdrawn**. ⛔ **And 0.38 is exactly chance** (5 observed vs 5.00 expected), so it is not evidence of topic sensitivity either.

⭐ **The metric is wrong, not the question.** Jaccard is dominated by how many words she has available, which swings 4 → 18 between talks. **Use observed-shared vs chance-expected-shared given the pool.** By that measure no topic effect is detectable — and no absence is provable from this test.

⭐ Fifth measurement problem tonight and **the first caught before it was written down as a result.** The rule gains a clause: ask what would have falsified it — *and then ask what else could produce the result you got.*

## ⛔ ~~Fourth talk record — the question does not reach her answer, measured~~ — withdrawn above

After her 8th section pass, in `_teachConcreteSentences`. The useless corpus test was replaced with one that can come out either way: an anchor, a **just-taught** topic, and a **never-taught** topic.

```
anchor       "*Then he he us she then she she she she then she*"     4 unique
just-taught  "He he she then he she she he then she he he!"          3 unique   (velveteen rabbit)
not-taught   "She she she she he she then she she he she she."       3 unique   (telescope)

36 words · 4 unique · 89% reuse · in every answer: then he she
TOPIC TEST   Jaccard 1.00 · only in just-taught: (none) · only in not-taught: (none)
```

⛔ **A story she passed two sections ago and a word never taught at pre-K produce the IDENTICAL word set.** Her whole pool is `he · she · then · us`.

⭐ **What four talks establish:** pool size is volatile (**17 → 11 → 18 → 4**), so no trend claim survives — which is why the earlier "narrowed 35 %" was withdrawn and why this collapse is *also* not filed as a trend. **The two stable facts:** every answer is exactly **12 words** (`DREAM_CHAT_MAX_WORDS`, so she never stops on her own), and **the question has never once influenced the answer.**

⚠ Not a defect verdict — **8 sections, 0 cells**, and the gates that teach answering have not run. **Carry forward the topic-test Jaccard: 1.00 means topic is absent; anything below it is the first evidence a question reaches her.**

## 🗣 Third talk record — the narrowing was a dip, and my settling test cannot fail

She reached **7 section passes**, five of them in about five minutes against ~forty for the first. Same three questions:

```
                    after 1     after 2     after 7
unique words           17          11          18
reuse                 53%         69%         50%
per-answer unique   11·9·10     7·8·7      9·9·10
in EVERY answer         4           4           3   (hungry help tired)
```

Her words: *"Then blow hungry near tired soon help hat hungry again soon help."* · *"He brain tired morning help gave door break hungry break break plants!"*

⛔ **So "the pool narrowed 35 %" was a single-point dip, not a trend** — 17 → 11 → 18, now above the first reading. I read one sample as a direction. Honest statement: across 7 sections the pool fluctuates **11–18 unique** per three answers, every answer pinned at exactly **12 words** by `DREAM_CHAT_MAX_WORDS`.

⛔⛔ **And the test I named to settle the recency hypothesis cannot discriminate.** Her pool overlaps the pre-K ELA corpus **18/18 = 100 %** — but that corpus has **9,231 distinct tokens**, so 100 % is guaranteed for any coherent English. I aimed it at the *grade* corpus when the hypothesis is about a *section*. The recency idea is **untested, not confirmed**; a real test needs the per-section word list.

⭐ **Fourth measurement tonight that could not come out any other way** — `refused=0` (constant by construction), a grep that couldn't match `?.(`, a warning made unreachable by an earlier return, and now a test that cannot fail. **Before trusting a measurement, ask what result would have falsified it.**

## ⛔ ~~Her answer pool NARROWED after the second section~~ — retracted above as a single-point dip

```
                     after section 1 (fairy stories)   after section 2 (a primary reader)
words / unique            36 / 17                           36 / 11
reuse                        53%                               69%
per-answer unique         11 · 9 · 10                       7 · 8 · 7
in EVERY answer      again soon dove day               come door gave tired
```

Her words: *"Come plants door gave tired door tired get plants gave again tired!"* · *"\*Come left door again tired gave hungry door again tired plants hungry\*"* · *"Come eyes door tired hungry gave door ship tired hungry door door."* — **`door` four times in one twelve-word line.**

⛔ This is the exact figure named last pass as the thing to watch, and it moved the wrong way: **the pool narrowed 35 %.** ⭐ **And it replaced itself rather than growing** — pool 1 reads like the fairy-stories section she'd just passed, pool 2 like the primary reader she'd just passed. **Hypothesis: her answer is dominated by the most recently taught section's corpus, not by the question and not by her 7,316-word vocabulary.** A more concentrated lesson gives a more concentrated echo.

⚠ Still a baseline observation — **2 sections, 0 cells**, and the gates that teach answering have not run. **Settles with no code change:** intersect the just-passed section's corpus vocabulary with her answer pool. High overlap confirms recency domination; low overlap kills it.

## 🗣 She answers now — the first talk-to-her baseline

Her first section pass of this boot landed (`…SEC-text-childhood-s-favorites-and-fairy-stories`), so she was asked three questions over a **plain WebSocket** (`{type:'text'}` only, never `gpu_register`, so the client can never be enrolled as a donor). Verbatim:

| asked | she said |
|---|---|
| *what is your name?* | **"Said again hungry gave ship near tired soon dove again afraid day."** |
| *what did you read about?* | **"\*He did help soon tired again tree help soon day tired dove\*"** |
| *do you like fairy stories?* | **"Said again sea tree again day tree ship soon dove afraid plants!"** |

⭐ **A real change:** earlier tonight the same kind of question returned *"MOTOR UNSTABLE … 0 cells passed"* — honest silence. She now emits full lines.

```
each answer   exactly 12 words   ← DREAM_CHAT_MAX_WORDS = 12, so length is CLIPPED not chosen
totals        36 words · 17 unique · 53% reuse
in all three  again · soon · dove · day
3+ times      again x5 · soon x4 · tired x3 · dove x3 · day x3 · tree x3
available     7,316 words bucketed
```

A 17-word pool is answering three unrelated questions, and she never stops on her own. **Filed as a baseline, not a defect** — 1 section and **0 cells** passed is exactly where she should be. **Watch unique-words-per-answer and the all-three overlap as cells pass; if the pool does not widen, that is the finding.**

## ⭐ Two kinds of donor reconnect, and only one of them hurts

```
EXPENSIVE   PARTITION … · moved: cortex, cerebellum, …   → full 4-5GB re-upload, >=6.1 min PAUSED
FREE        PARTITION … · 8/8 clusters placed            → 0 uploads, 0 pause, compute 1,208ms
```

A second donor registered mid-walk and cost **nothing**: zero `sparse chunked upload` lines after it, compute answering at 6,523 ms then 1,208 ms with `queue=0ms`, `CELL ALIVE` continuing to #168, `still PAUSED` 0. Its matrices were still resident on the same physical card. **The tell is the `moved:` prefix on the partition line** — the registration count alone cannot distinguish a free reconnect from a costly one. ⚠ So counting clean departures (10 → 11) is right; counting them as *damage* is not.

## ✅ The stage marks are live — a 15-minute opaque phase now reports its position

```
phase=_teachSentenceList +919s
  sentlist:rep2/3:sent86/5138
  sentlist:rep3/3:sent5138/5138      ← final rep, last sentence: completing, not wedged
```

**5,138 sentences × 3 reps = 15,414 sentence teaches**, ~60 ms each. Before tonight a stall in this phase printed `cell:phase-gap:_teachSentenceList` with the **seq frozen** and the age climbing to 68 s — naming a method that had already returned, and leaving 919 s of real work indistinguishable from a hang. **A phase that cannot report its position reads as a wedge; the same phase reporting `sent86/5138` reads as work.** Stalls in this window now carry real tags (`_teachFillTheGap-done(+104ms / +2934ms / +576ms)`) instead of the stale gap tag.

## Two verdicts corrected by live measurement

**① The teach fix is confirmed on her own profiler — and my extrapolation over-promised.**

```
BEFORE (same lane)   5365ms (11.8%) _topKEmbedding
                     2935ms ( 6.5%) its sort comparator      = 8300ms (+527ms GC)
AFTER  (this boot)   1922ms ( 4.2%) _topKEmbedding
                     no comparator entry at all — there is no comparator any more
```

**8,300 ms → 1,922 ms in a live teach window (4.3×)**, windows genuinely inside teaching (34.1 % / 45.2 % idle vs the 85.2 % idle window that proved nothing). ⚠ I predicted **~779 ms** from the per-call ratio and got **1,922 ms** — wrong by ~2.5×. The per-call speedup was real; projecting a window total from it was not. **The in-window figure is the headline, not the ratio.**

**②b SETTLED: the gate probe starves behind her own teach stream.** Monitoring only, no code changed.

```
phases of 1-24 pairs                 ok=1 · ok=9 · ok=14 · ok=10 · ok=2   all miss=0
SPEAK3-CONTENT-TRANSITIONS-LO  50,355 pairs  →  ok=9 miss=1   ← first miss
SPEAK3-CONTENT-TRANSITIONS-MID  4,455 pairs  →  ok=0 miss=1  x3
SPEAK3-CONTENT-TRANSITIONS-HI   1,377 pairs  →  ok=0 miss=1  x2
                                                 total 45 ok / 6 miss
at the first all-miss window:  compute_batch 304ms · queue=0ms · buffered=0.0MB
```

Every probe answered at ~100 teach ops; they stop at **50,355 pairs × 4 reps = 201,420 ops**. The donor is healthy throughout, so this is neither a broken path (45 answers) nor a sick card (304 ms) — it is contention for the probe's op. ⭐ **And the probe cannot win:** `priority` has one behavioural use in `gpu.js` (`if (!priority && pending >= 4) return false;`) — it bypasses a *local* backpressure refusal and carries no priority to the donor, so the probe queues behind all 201,420 ops. ⛔ Same failure as the 8 s → 20 s fix; **raising the budget again is the wrong lever** (a 200k-op phase could need minutes, and blocking a gate that long is worse than the CPU fallback). **Settles on:** logging the probe's matrix name and in-flight teach-op count at miss time, then choosing between donor-side op priority and deferring probes until a large lane drains.

**②c The model tested, then refined by its own exceptions — 128 answered, 8 missed, 94.1 %.**

A prediction made before looking: probes should recover on leaving the `SPEAK3` lanes. They did — `ok=29 · 25 · 11 · 11 · 3 · 2 · 2`, every one `miss=0`, during 6–24 pair phases. Across the boot: **20 windows, 12 entirely clean.**

⛔ **But the simple dose-response is wrong.** Of the 8 misses, 6 sit in the `SPEAK3` lanes (50,355 / 4,455 / 1,377 pairs) and **2 sit in `VMRELATE-ATTACH`, a 2-pair phase** — sandwiched between MID and HI. Teach frames are fire-and-forget, so **a 201,420-op backlog outlives the phase that queued it**: a tiny phase riding behind a huge one inherits its queue. **The refined claim: probes starve on in-flight teach BACKLOG, not on the current phase's size.** ⚠ I nearly wrote "zero exceptions" off the clean recovery windows — there are two, they are 25 % of the misses, and they change what this is measured against. They also point at the already-named settling instrument: the in-flight teach-op count at miss time.

⚠ **And `refused=0` was never evidence.** I cited it twice as proof the socket was healthy; the priority flag makes it constant by construction. **A field that cannot vary is not a measurement.**

**② The gate probe is NOT broken. I convicted it on samples that were not clean.**

```
ok=1  miss=0  avg 1275ms
ok=9  miss=0  avg 2889ms
ok=14 miss=0  avg 1103ms      →  24 successful GPU probes, 0 misses
```

I had called 9 earlier windows clean because the proxy read `17/17 FULL` with no disconnect between them. ⛔ **A zombie donor reports `17/17` and answers nothing** — the same lie that made `13.2Gn/s` look healthy. The "bypassed dispatcher shipping a standalone form into a bound upload" mechanism was a plausible story fitted to contaminated data. ⭐ **The rule: the proxy's own self-report is not proof of life. Only an answer is — a resolved ack or a successful probe.** The only reason this never became a code change is that the prior conviction in that comment made me demand a measurement first.

## Measured and NOT claimed

- **The pop-ups showed 0 lines in 150 s in a real browser**, with the notification layer **present** and `mindMoment` published but **17.7 minutes stale** (`{"line":"Sad","about":"sad","kind":"feeling"}`). The page showing nothing is correct behaviour on a stale moment.
- **A reworded question returned byte-identical honest silence to both phrasings**, twice over, in ~1,006 ms each: *"MOTOR UNSTABLE (LOWEST GRADE: PRE-K) … 0 cells passed"*. Neither *"a reworded question answered"* nor *"the same phrasing twice"*.
- ⭐ **One cause under all three:** she has passed **0 cells**. Four sections is not a cell, her motor cannot commit a letter sequence yet, and there is nothing of hers to say. **The gates' TALK lines, the reworded question and the pop-ups are a single read, and it unblocks on her first cell pass — not before.**
- **Both cards teaching** still has no second card attached.

## Two mistakes of mine, kept because the shape repeats

- ⛔ **A false zero from the pattern, not the code.** Hunting the pop-up cause I grepped `pushBrainEvent(`, got 6 sites and none carrying her content, and nearly condemned a working lane. **The calls are written `_pushBrainEvent?.(`** — a literal-paren search cannot see an optional call. Real figures: **19 producers, 7 carrying a word of hers**. *When a grep returns a surprising zero, suspect the pattern before the code.*
- ⛔ **A wrong number of mine, sitting in a code comment.** A 400,000-cell cortex leaves 8,476 of the required 10,000 margin, which is **1,524 short** — I had written *"twenty-four thousand short"*, wrong by a factor of sixteen. Corrected in the docs earlier the same day and **missed in the source**, which is exactly how that trap re-arms.

## ⛔⛔ SHE IS NOT TEACHING — a wedged upload with no recovery path

```
still PAUSED - no compute substrate for 9.1min (donor connected, weights not uploaded)
CELL ALIVE                0     for the ENTIRE boot — she has never taught on it
donor registrations       3  ·  GPU proxy ready  1
last upload line          reqId=15282 cortex_sem_to_letter all 19 chunks dispatched, awaiting ack
walk heartbeat timeouts   1  ·  ZOMBIE-DONOR KICK  0
```

`0/17 mx` on the dashboard is **honest** — residency is credited only on a resolved ack and none resolved. `13.2Gn/s` is **stale** — the rate is a persistent field, so a zombie donor keeps advertising what it earned earlier. One zombie explains everything: it answers neither upload acks nor gate probes.

⭐ **The deadlock:** `ZOMBIE-DONOR KICK` fires on 3 consecutive **real `compute_batch`** timeouts and would cure this exactly (socket terminated → supervisor reconnects in ~2 s with a fresh GPU engine). But a real compute batch needs the walk running, the walk needs the upload finished, and the upload needs the ack the donor will not send. **The counter never increments, so the kick can never fire.** The walk heartbeat's exclusion from the kick is correct and must stay — crediting it caused a self-sustaining drop loop in 2026-08-28.

**Interim action is the operator's and is sanctioned: stop and start the donor.** The proposed permanent fix (credit the kick on consecutive canonical upload-ack timeouts, gated on zero bytes acked, behind the 120 s throttle) is **not built** — a kick forces a re-upload, so wiring it to the upload lane risks recreating the PODKICK loop, and that fork needs his word.

⛔ **And two of my own reports were wrong before he corrected me:** "she resumed" and "the donor has been stable" came from a `TICK-GAP` line, her art lane, and a `disconnected UNEXPECTEDLY` count of 0. Her art and visual-memory lanes run independently of teaching, and the donor had left on a plain `Client disconnected` — clean, invisible to that counter, and just as expensive. **The only honest teaching signals are `CELL ALIVE` and the absence of `still PAUSED`.**

## The donor is cycling, and the cause is a full card

Her donor app has **exited twice** on this boot — not a fault on her side. Each time its own compute batch hung (`walk heartbeat batch 21 timed out after 180s`), the socket closed, and the crumb on reconnect read `native-donor prior exit`. She recovered correctly each time (`_gpuShadowDirty`, full resync, 431–575 MB/s), but each cycle costs a **4–5 GB re-upload** instead of teaching, and her placement went **6,286 → 8,409 → 8,409 MB**.

```
card           16,376 MiB
donor           8,409
piper voice     2,409
engine resident   ~544
desktop/other   ~4,000   Steam · Discord · ChatGPT app · Edge · Chrome · iCUE · Iriun
               ───────
used           15,352     free ~1,024
look gate needs 6,162 free  →  LOOK FAILED at stage=vramTight (476MB free)
```

⭐ **The look gate is working exactly as derived and must not be lowered.** Its floor is the measured SDXL render peak (5,590) + 572 margin, and a render that does not fit stalls the CUDA allocator — which is precisely how the **donor's** next allocation stalls behind it and its 150 s hang watchdog drops the socket. The levers are **fewer desktop GPU tenants** or a **second card**, never the floor.

## Still to watch

- The donor after the press: **17/17 matrices** and a `compute_batch` round-trip back in the hundreds of milliseconds, not the hundreds of seconds.
- ⛔⛔ **THE GATE PROBE IS A CONFIRMED DEFECT — root cause named, deliberately not changed.** On the fixed boot the samples are clean and say the same thing: **`ok=0 miss=1` on 4 windows**, `refused=0`, taken **after `17/17 FULL`**, **no donor disconnect in between**, and with the card to itself (`Main tick paused while curriculum runs gate probe (cortex owns GPU exclusively)`). Contention and contamination are both ruled out, and **no donor-side error is logged at all** — it just never answers through two 20 s budgets. **The mechanism:** `gpuSparsePropagateAuto` already routes a cluster-bound matrix to the bound form, and **the probe bypasses that dispatcher**, always shipping the matrix-local *standalone* form — while every matrix went up **cluster-bound with "standalone VRAM overhead skipped"**, so the buffers that form scatters into were never allocated. Her teach frames prove the donor services bound ops fine (**557 ms**). ⚠ The probe's comment claims the donor is *"STANDALONE-only"*, citing **v0.3.11** against this donor's **0.3.58**, and it records a live conviction from 2026-08-21 whose fix was to switch *to* standalone — which still reads zero successes. **Flipping the form blind risks re-breaking that.** The missing fact is which form this donor answers for a bound matrix; that measurement is not worth taking against her live donor mid-training. **Next action: ask the donor both ways in one instrument, then route the probe through `gpuSparsePropagateAuto` only if the bound form answers.** `DREAM_PROBE_ACK_MS` stays untouched — the budget is not the bug.
- ⚠ **Every gate probe falling to the CPU path is the slow lane, and her gates are what let a cell pass — so 0 cell passes may be DOWNSTREAM of this**, not independent of it.
- Her first **cell** pass — it is the key to the whole speech read list.
- Her weights save takes about 2½ minutes per checkpoint; about half her looks fail on the second picture.
- ⚠ **The configuration trap that voids instruments:** the word-cell code needs `size − SPEECH_LAYOUT.G >= 10000` with `SPEECH_LAYOUT.G` at **391,524**, so anything under a **401,524**-cell cortex silently measures a different brain.
- ⚠ **Never open a browser page against her while she has a donor.** The page is a donor. It will take her clusters and leave with them.
