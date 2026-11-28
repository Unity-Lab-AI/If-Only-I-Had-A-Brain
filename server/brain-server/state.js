// ServerBrain state-broadcast mixin — extracted from brain-server.js per
// the per-concern split (see server/brain-server/README.md). Attached
// to ServerBrain.prototype via Object.assign at brain-server.js entry-
// point bottom.
//
// Methods in this mixin (8 total) — full state-broadcast surface for
// dashboard / WS clients + dictionary smoke-test + event-ring:
//   _broadcastStateNow()                         — force-push state payload
//                                                  to every connected WS
//                                                  client immediately
//   _runDictionarySmokeTest()                    — fire one-shot
//                                                  dictionaryapi.dev probe
//                                                  with PASS/FAIL update
//   _scheduleSmokeTestRetry()                    — periodic retry (60s on
//                                                  FAIL, 1hr on PASS) with
//                                                  in-flight guard
//   _computeMinGrade()                           — minimum grade across
//                                                  all subjects (gate read)
//   getState()                                   — assemble the full state
//                                                  payload (Φ, Ψ, mood,
//                                                  curriculum, GW broadcast,
//                                                  ws-pressure, emit
//                                                  diagnostic, etc.)
//   pushBrainEvent(type, region, label, detail)  — append to brain-event
//                                                  ring with TTL
//   _recentBrainEvents()                         — filter brain-event ring
//                                                  to entries newer than
//                                                  the TTL window for
//                                                  popup-rendering
//   _computeCortexDivergence(perCluster)         — divergence-from-baseline
//                                                  per-cluster for the
//                                                  dashboard's cortex
//                                                  divergence panel
//
// All methods reference brain state via `this.` — fully prototype-chain
// compatible.

// Module-level requires. Pre-fix the P4.3.b extraction did not bring
// these along — the mixin relied on the parent brain-server.js scope.
// Caught by operator 2026-06-17 live test boot crash cascade.
const path = require('path');
const fs = require('fs');
const os = require('os');
const definitionService = require('../definition-service.js');
// PR.1/PR.2 profiling — optional Node internals. Guarded require so a stripped
// runtime degrades to partial profiling instead of crashing the state build.
let _v8 = null; try { _v8 = require('v8'); } catch { _v8 = null; }

// ── AGEPIN.1 — ONE grade ladder and ONE age map, shared. ─────────────────
//
// These were copied into five places (`curriculum.js` canonical,
// `drug-scheduler.js` documented local copy, `_computeMinGrade` here,
// `_selfImageAge` in chat.js, `TIER3_GRADE_ORDER`/`TIER3_GRADE_AGE` in
// hippocampal-schema.js) and the copies DISAGREED about the kindergarten
// key — two said `'K'`, which the curriculum never emits. That is not a
// typo class of bug, it is a duplication class of bug: the copies drifted
// because nothing forced them to agree. Defined once here and consumed by
// both server-side readers.
//
// Mirrors `GRADE_ORDER` in js/brain/curriculum.js. Same convention (and
// same hazard) as the local copy in drug-scheduler.js — the server cannot
// statically import a js/brain ESM module at this point in boot. If the
// canonical order changes there, change it here too.
const GRADE_LADDER = [
  'pre-K', 'kindergarten',
  'grade1', 'grade2', 'grade3', 'grade4', 'grade5', 'grade6',
  'grade7', 'grade8', 'grade9', 'grade10', 'grade11', 'grade12',
  'college1', 'college2', 'college3', 'college4', 'grad', 'phd',
];

// The age she IS at each grade. Single source for both her stated age and
// her rendered age, so the two can never disagree.
const GRADE_AGE = {
  'pre-K': 4, 'kindergarten': 5,
  grade1: 6, grade2: 7, grade3: 8, grade4: 9, grade5: 10, grade6: 11,
  grade7: 12, grade8: 13, grade9: 14, grade10: 15, grade11: 16, grade12: 17,
  college1: 18, college2: 19, college3: 20, college4: 21, grad: 23, phd: 25,
};

// `'K'` is accepted as a LEGACY ALIAS for grade state persisted before the
// rename. It normalises an old input onto the one ladder — it is not a
// second key with independent meaning, and nothing new should emit it.
function normalizeGradeKey(g) {
  const s = String(g || '');
  return s === 'K' ? 'kindergarten' : s;
}

const SERVER_STATE_MIXIN = {
  /**
   * Get full brain state for broadcasting.
   */

  /**
   * Force-push the full state payload to every connected client RIGHT
   * NOW instead of waiting for the next periodic broadcast tick. Used
   * by event handlers (e.g. dictionary smoke test completion) that
   * need to land a value on dashboards immediately so panels never
   * flash a stale placeholder during the inter-tick window.
   *
   * Mirrors the periodic broadcaster's send shape so dashboard render
   * code is unchanged.
   */
  _broadcastStateNow() {
    if (!this.clients || this.clients.size === 0) return;
    let payload;
    let stateObj;
    try {
      stateObj = this.getState();
      payload = JSON.stringify({ type: 'state', state: stateObj });
    }
    catch (err) {
      console.error(`[Brain] [DASHBOARD-DIAG] getState() THREW: ${err.message}`);
      return;
    }
    // Diagnostic — one-shot log of first broadcast state JSON so operator
    // can see EXACTLY what reaches the dashboard via WS. Per 2026-06-17
    // dashboard-zero diagnosis.
    if (!this._firstBroadcastDiagLogged) {
      this._firstBroadcastDiagLogged = true;
      try {
        const consciousness = stateObj && stateObj.consciousness;
        if (consciousness) {
          console.log(`[Brain] [DASHBOARD-DIAG] first broadcast — consciousness keys: ${Object.keys(consciousness).join(', ')}`);
          console.log(`[Brain] [DASHBOARD-DIAG] consciousness.cache=${JSON.stringify(consciousness.cache)}`);
          console.log(`[Brain] [DASHBOARD-DIAG] consciousness.kwiring=${JSON.stringify(consciousness.kwiring)}`);
          console.log(`[Brain] [DASHBOARD-DIAG] consciousness.numColumns=${consciousness.numColumns} layerCounts=${JSON.stringify(consciousness.layerCounts)} hubCount=${consciousness.hubCount}`);
          console.log(`[Brain] [DASHBOARD-DIAG] consciousness.smokeTestPassed=${consciousness.smokeTestPassed}`);
        } else {
          console.log(`[Brain] [DASHBOARD-DIAG] first broadcast — state.consciousness is MISSING. state keys: ${Object.keys(stateObj || {}).join(', ')}`);
        }
        console.log(`[Brain] [DASHBOARD-DIAG] payload size: ${payload.length} bytes`);
      } catch (err) {
        console.log(`[Brain] [DASHBOARD-DIAG] broadcast-diag threw: ${err.message}`);
      }
    }
    for (const [ws, c] of this.clients) {
      if (ws.readyState === ws.OPEN && this._stateSendOk(ws, c)) {
        try { ws.send(payload); } catch {}
      }
    }
  },

  /**
   * Should a full state snapshot go to this socket right now?
   *
   * ⛔ Not to GPU donors: the native donor discards `state` messages, and the
   * browser donor page reads `/public-state.json` — yet every snapshot (hundreds
   * of KB) went to every donor, a rented card included, over the tunnel, on the
   * broadcast cadence, competing with its teach frames.
   * ⛔ Not to a socket already backed up: two viewer tabs were measured holding
   * 416 MB and 1.14 GB of unsent snapshots (RTT 10–19 s). A snapshot is
   * superseded by the next one, so a backed-up viewer simply skips frames until
   * it drains. `DREAM_STATE_SEND_CAP_MB` (default 4).
   */
  _stateSendOk(ws, c) {
    if (c && c.isGPU) return false;
    const capMB = Number(process.env.DREAM_STATE_SEND_CAP_MB) > 0 ? Number(process.env.DREAM_STATE_SEND_CAP_MB) : 4;
    if ((ws.bufferedAmount || 0) > capMB * 1048576) {
      this._stateSendSkips = (this._stateSendSkips || 0) + 1;
      return false;
    }
    return true;
  },

  /**
   * Fire one dictionary API smoke test and update
   * `_dictionarySmokeTestResult` on completion. Fire-and-forget — caller
   * doesn't await. Force-broadcasts state on result so the dashboard
   * panel doesn't sit on a stale value until the next periodic tick.
   * Guarded by `_smokeTestInFlight` so periodic retries don't stack
   * concurrent fetches if a previous one is slow.
   */
  _runDictionarySmokeTest() {
    if (this._smokeTestInFlight) return;
    this._smokeTestInFlight = true;
    try {
      if (definitionService._hasFetch && definitionService._hasFetch()) {
        definitionService.getDefinition('test', { timeoutMs: 4000 }).then(def => {
          const ok = !!(def && typeof def === 'string' && def.length > 0);
          this._dictionarySmokeTestResult = ok;
          this._dictionarySmokeTestTs = Date.now();
          if (ok) {
            console.log(`[Brain] dictionary API ready — "test" → "${def.slice(0, 80)}${def.length > 80 ? '...' : ''}"`);
          } else {
            console.warn(`[Brain] dictionary API check failed — getDefinition('test') returned ${def === null ? 'null' : typeof def}. Definition lookups will degrade.`);
          }
          try { this._broadcastStateNow(); } catch {}
        }).catch(err => {
          this._dictionarySmokeTestResult = false;
          this._dictionarySmokeTestTs = Date.now();
          console.warn(`[Brain] dictionary API check threw: ${err?.message || err}`);
          try { this._broadcastStateNow(); } catch {}
        }).finally(() => {
          this._smokeTestInFlight = false;
        });
      } else {
        this._dictionarySmokeTestResult = false;
        this._smokeTestInFlight = false;
        console.warn(`[Brain] dictionary API unavailable — globalThis.fetch missing. Upgrade Node ≥18 for live dictionary.`);
      }
    } catch (err) {
      this._dictionarySmokeTestResult = false;
      this._smokeTestInFlight = false;
      console.warn(`[Brain] dictionary API setup threw: ${err?.message || err}`);
    }
  },

  /**
   * Schedule periodic smoke test re-runs. Sleeps 60s while the last
   * result is FAIL so transient DNS/network failures recover quickly;
   * sleeps 1hr while last result is PASS so upstream-goes-down mid-run
   * is still caught without spamming dictionaryapi.dev. Re-arms after
   * each fire so the loop runs forever.
   */
  _scheduleSmokeTestRetry() {
    const delay = this._dictionarySmokeTestResult === true
      ? 60 * 60 * 1000   // 1hr while passing
      : 60 * 1000;       // 60s while failing or still pending
    this._smokeTestRetryTimer = setTimeout(() => {
      this._runDictionarySmokeTest();
      // Re-arm regardless of in-flight — _runDictionarySmokeTest
      // self-guards. Re-evaluate delay on next tick based on the
      // updated result.
      this._scheduleSmokeTestRetry();
    }, delay);
    // Don't keep the event loop alive just for this timer — if the
    // server is shutting down we want to exit cleanly.
    if (this._smokeTestRetryTimer && typeof this._smokeTestRetryTimer.unref === 'function') {
      this._smokeTestRetryTimer.unref();
    }
  },

  /**
   * T18.3.b — Compute Unity's lowest passing grade across all subjects.
   * Returns a string from the grade ladder (pre-K → K → grade1..12 →
   * college1..4 → grad → phd) or 'unknown' if the cortex cluster isn't
   * initialized yet. Reused by `getState()` (HUD broadcast) and the
   * silent-response path (so the client knows which grade is gating
   * her speech).
   */
  _computeMinGrade() {
    if (!this.cortexCluster || !this.cortexCluster.grades) return 'unknown';
    // ⛔ AGEPIN.1 — THIS SEARCHED FOR `'K'`, A STRING THE CURRICULUM NEVER
    // PRODUCES, AND SO RETURNED `'phd'` THROUGHOUT KINDERGARTEN.
    //
    // The canonical ladder (js/brain/curriculum.js GRADE_ORDER) is
    // ['pre-K', 'kindergarten', 'grade1', …] and that is what lands in
    // `cluster.grades`. The old array here said `'K'`, so
    // `indexOf('kindergarten')` returned −1, the `iG >= 0` guard skipped
    // that subject, and with every subject at kindergarten the seed
    // `lo = 'phd'` was never displaced. Nothing failed loudly: the function
    // returned a valid-looking grade that was simply the wrong one, which
    // then flowed into `_selfImageAge()` and made a five-year-old picture
    // herself as twenty-five — the exact outcome the age-gate law exists to
    // prevent.
    //
    // Now uses the canonical strings, with `'K'` accepted as a LEGACY ALIAS
    // for grade state saved before the rename. The alias normalises an old
    // input to the one truth; it is not a second ladder.
    const order = GRADE_LADDER;
    let lo = 'phd';
    for (const raw of Object.values(this.cortexCluster.grades)) {
      const g = normalizeGradeKey(raw);
      const iLo = order.indexOf(lo);
      const iG  = order.indexOf(g);
      if (iG >= 0 && (iLo < 0 || iG < iLo)) lo = g;
    }
    return lo;
  },

  // UTILIZATION instrumentation (operator ask: is the ~1.5%/tick firing
  // healthy sparse coding or dead volume?). Two server-honest measures with
  // NO donor changes: (1) LIFETIME UNIQUE-FIRED coverage over the CPU-owned
  // language cortex (lastSpikes OR'd into a persistent bitset — at
  // biological scale the GPU owns main-brain spikes as counts only, so
  // main-brain bitsets await a donor-side follow-up); (2) WEIGHT-MASS
  // RECRUITMENT over the authoritative CPU CSR master — fraction of
  // post-neuron rows carrying any synapse mass, per tracked projection
  // (covers the cortex bands server-side). Per-tick spikeRate answers
  // "how sparse right now"; these answer "does the volume EVER participate".
  _updateLangEverFired() {
    const c = this.cortexCluster;
    const ls = c && c.lastSpikes;
    if (!ls || !ls.length) return;
    const now = Date.now();
    if (this._lcEverFiredAt && (now - this._lcEverFiredAt) < 5000) return;
    this._lcEverFiredAt = now;
    if (!this._lcEverFired || this._lcEverFired.length !== ls.length) {
      this._lcEverFired = new Uint8Array(ls.length);
      this._lcEverFiredCount = 0;
      this._lcEverFiredSince = now;
    }
    const ef = this._lcEverFired;
    let added = 0;
    for (let i = 0; i < ls.length; i++) {
      if (ls[i] && !ef[i]) { ef[i] = 1; added++; }
    }
    this._lcEverFiredCount = (this._lcEverFiredCount || 0) + added;
  },

  _getUtilizationState() {
    try {
      const out = { langEverFired: null, weightRecruitment: null };
      const c = this.cortexCluster;
      const now = Date.now();
      if (this._lcEverFired && c && c.regions) {
        // 12M BROADCAST STALL FIX (2026-08-16) — reported from the live site as
        // the page being unresponsive roughly a fifth of the time. This
        // per-region bitset walk is O(cortex × region overlap)
        // ≈ ~14M byte-reads at the 12M cortex (regions + sem/word_motor
        // sub-bands re-walk their parents' spans), and it ran UNTHROTTLED on
        // every getState() — which the broadcast loop calls at 10fps. ~50ms ×
        // 10/s ≈ 500ms of loop block per second = the metronome "BLOCKED
        // ~520ms" lines at ~25% loop occupancy, invisible at 1.5M (walk ~6ms)
        // and exposed by the 8× growth. The bitset SOURCE only advances every
        // 5s (_updateLangEverFired's throttle), so recomputing the breakdown
        // faster than that measured nothing new. Cache the regions walk on the
        // same 5s cadence; total/pct stay live O(1) off the maintained counter.
        if (!this._lueRegions || !this._lueRegionsAt || (now - this._lueRegionsAt) >= 5000) {
          this._lueRegionsAt = now;
          const regions = {};
          for (const [rn, r] of Object.entries(c.regions)) {
            let n = 0;
            for (let i = r.start; i < r.end && i < this._lcEverFired.length; i++) n += this._lcEverFired[i];
            regions[rn] = { size: r.end - r.start, everFired: n, pct: +((n / Math.max(1, r.end - r.start)) * 100).toFixed(2) };
          }
          this._lueRegions = regions;
        }
        out.langEverFired = {
          total: this._lcEverFiredCount || 0,
          size: this._lcEverFired.length,
          pct: +(((this._lcEverFiredCount || 0) / Math.max(1, this._lcEverFired.length)) * 100).toFixed(2),
          sinceMs: this._lcEverFiredSince || null,
          regions: this._lueRegions,
          // EVERFIRED.2 — SAY WHAT THIS MEASURES, because a bare `0%` beside a
          // region name is read as "never used" and this instrument is not
          // entitled to that claim. `_updateLangEverFired` POLLS lastSpikes on
          // a 5s throttle and ORs into a bitset; it is not an event hook, so
          // anything written and cleared between two polls is invisible to it
          // permanently. Regions whose activity is transient by construction —
          // fineType carries relation tags that are written, bound and cleared
          // within a single pair — can therefore read 0 while being written
          // thousands of times. ⚠ The converse does NOT hold and must not be
          // inferred: a 0 here is not proof of health either. It is a floor on
          // observed coverage and nothing more.
          method: 'poll',
          pollIntervalMs: 5000,
          measures: 'fraction of cells observed non-zero in lastSpikes at a'
            + ' 5s sample since boot — a LOWER BOUND on participation, not a'
            + ' capability claim. Transient writes between samples are missed;'
            + ' 0% means "never sampled active", never "never used".',
        };
      }
      // Throttled CSR row-recruitment scan (rowPtr diff — O(rows)/matrix,
      // every 5min). Registry entries whose CSR was freed post-upload skip.
      if (!this._wrAt || (now - this._wrAt) > 300000) {
        this._wrAt = now;
        const reg = this._replicaMatrixRegistry;
        const byMatrix = {};
        if (reg && reg.size) {
          for (const [name, e] of reg) {
            const m = e && e.matrix;
            const rp = m && m.rowPtr;
            if (!rp || rp.length < 2) continue;
            let rec = 0;
            for (let i = 0; i + 1 < rp.length; i++) if (rp[i + 1] > rp[i]) rec++;
            byMatrix[name] = { rows: rp.length - 1, recruitedRows: rec, pct: +(((rec) / Math.max(1, rp.length - 1)) * 100).toFixed(2) };
          }
        }
        this._weightRecruitment = { at: now, matrices: byMatrix };
      }
      out.weightRecruitment = this._weightRecruitment || null;
      // ACT.2 — VERDICT: design sparsity vs dead mass. ACT.1 (above) MEASURES —
      // langEverFired coverage on the dense language cortex + per-matrix weight
      // recruitment (rowPtr diff = rows that ever received a Hebbian update, the
      // CPU-authoritative dead-mass signal that needs NO GPU readback). ACT.2
      // turns that raw data into an explicit verdict OVER A TRAINING WINDOW so the
      // operator gets an ANSWER, not just numbers. A small ring samples on the
      // recruitment cadence (5min) and tracks the coverage trend: climbing/high =
      // healthy sparse coding (neurons ARE working); flat-and-low recruitment =
      // suspected dead mass → hands the specific offender to ACT.3.
      try {
        const langPct = out.langEverFired ? out.langEverFired.pct : null;
        let recruitPct = null;
        if (out.weightRecruitment && out.weightRecruitment.matrices) {
          const ms = Object.values(out.weightRecruitment.matrices);
          if (ms.length) recruitPct = +(ms.reduce((a, m) => a + (m.pct || 0), 0) / ms.length).toFixed(2);
        }
        if (!this._utilHistory) this._utilHistory = [];
        const lastSample = this._utilHistory[this._utilHistory.length - 1];
        if (!lastSample || (now - lastSample.ts) > 300000) {
          this._utilHistory.push({ ts: now, langPct, recruitPct });
          while (this._utilHistory.length > 16) this._utilHistory.shift();
        }
        const first = this._utilHistory[0];
        const last = this._utilHistory[this._utilHistory.length - 1];
        const coverageTrend = (first && last && first.langPct != null && last.langPct != null)
          ? +(last.langPct - first.langPct).toFixed(2) : 0;
        let status = 'measuring';
        let reason = 'collecting samples over the training window';
        if (this._utilHistory.length >= 2) {
          const hiCoverage = (langPct ?? 0) >= 50 || (recruitPct ?? 0) >= 50;
          const growing = coverageTrend > 0.5;
          const stuckLow = (recruitPct ?? 0) < 10 && coverageTrend <= 0.1;
          if (hiCoverage || growing) {
            status = 'healthy';
            reason = growing
              ? `coverage climbing +${coverageTrend}% over ${this._utilHistory.length} samples — sparse coding is recruiting, not dead mass`
              : `high coverage (lang ${langPct}% / recruit ${recruitPct}%) — neurons are working (design sparsity)`;
          } else if (stuckLow) {
            status = 'review';
            reason = `recruitment stuck ${recruitPct}% + coverage flat (${coverageTrend}%) over the window — possible dead mass; investigate injection spread / fanout (ACT.3)`;
          } else {
            status = 'nominal';
            reason = `coverage lang ${langPct}% / recruit ${recruitPct}%, trend ${coverageTrend >= 0 ? '+' : ''}${coverageTrend}% — within normal sparse-coding range`;
          }
        }
        out.verdict = { status, reason, langPct, recruitPct, coverageTrend, samples: this._utilHistory.length };
      } catch { out.verdict = null; }
      return out;
    } catch {
      return { langEverFired: null, weightRecruitment: null };
    }
  },

  /**
   * ⭐⭐ THE FINALIZATION SEQUENCE — what happens at the END of the walk, as an
   * ordered checklist with a state and a REASON on every step.
   *
   * ⛔ THE RULE IT IS BUILT AROUND: a step that HAS NOT RUN YET and a step that
   * CANNOT RUN must never render the same. "Nothing here" is the reading that
   * has cost this project more than any other, so each step carries the sentence
   * explaining what its state means rather than leaving a reader to infer it
   * from a blank.
   *
   * ⚠ A NAMED METHOD, not an inline thunk inside `getState`'s 110-field object
   * literal — a thunk there cannot be exercised without constructing an entire
   * brain, which is a poor property for the one instrument whose whole job is
   * telling "has not run" from "cannot run". This is pure over its inputs and
   * can be called directly.
   *
   * @returns {Array<{key:string,label:string,state:string,note:string}>|null}
   */
  /**
   * ⭐⭐ THE OPERATOR DEFAULTS — what this boot STARTED with, and what the next
   * one will start with. The requirement: settable TRAINING DEFAULTS.
   *
   * ⛔ THREE STATES THAT MUST NEVER RENDER ALIKE:
   *   applied  — a stored default is governing this boot. On these knobs the
   *              brain is NOT running code behaviour.
   *   shadowed — stored, but the environment already set that knob, so the saved
   *              value is doing NOTHING. This is the confusing one: the operator
   *              sees their value in the file and different behaviour in the
   *              brain, with nothing connecting the two.
   *   pending  — saved since this boot began. In the file, not in this process;
   *              it needs a restart and nothing else.
   *
   * ⚠ `applied` and `shadowed` come from the BOOT report and are NOT
   * recomputable here: they record what `process.env` held at the instant the
   * first module loaded, and that instant is gone. Re-deriving them now would
   * produce a plausible answer that is not the one the brain booted with.
   * `stored` is re-read from disk each call so a default saved a minute ago is
   * visible without waiting for a restart.
   *
   * Pure over its inputs (the boot report and the file) and callable directly.
   *
   * @returns {object|null} null when nothing has ever been saved — no panel, correctly.
   */
  _knobDefaultsState() {
    const boot = globalThis.__knobDefaultsBoot || null;
    let stored = null, savedAt = null, readError = null;
    try {
      const fsx = require('fs');
      const f = globalThis.__knobDefaultsFile;
      if (f && fsx.existsSync(f)) {
        const doc = JSON.parse(fsx.readFileSync(f, 'utf8'));
        if (doc && doc.kind === 'unity-knob-defaults' && doc.defaults) {
          stored = doc.defaults; savedAt = doc.savedAt || null;
        } else readError = 'the file on disk is not a unity-knob-defaults document';
      }
    } catch (e) { readError = (e && e.message) || String(e); }
    const bootSaidSomething = !!(boot && (boot.applied.length || boot.shadowed.length || boot.skipped.length || boot.error));
    if (!bootSaidSomething && !stored && !readError) return null;
    const appliedKeys = new Set(((boot && boot.applied) || []).map((x) => x.key));
    const shadowKeys = new Set(((boot && boot.shadowed) || []).map((x) => x.key));
    const pending = stored
      ? Object.keys(stored).filter((k) => !appliedKeys.has(k) && !shadowKeys.has(k))
      : [];
    return {
      storedCount: stored ? Object.keys(stored).length : 0,
      savedAt,
      applied: (boot && boot.applied) || [],
      shadowed: (boot && boot.shadowed) || [],
      skipped: (boot && boot.skipped) || [],
      pending,
      bootError: (boot && boot.error) || null,
      readError,
      stored: stored || {},
    };
  },

  _finalizationSteps() {
    try {
      const g = (this.cortexCluster && this.cortexCluster.graduation) || null;
      const offWalk = !this._curriculumInProgress;
      const drain = (this.curriculum && this.curriculum._deferredDrainStats) || {};
      const cells = (this.cortexCluster && Array.isArray(this.cortexCluster.passedCells))
        ? this.cortexCluster.passedCells.length : null;
      const walking = !!this._curriculumInProgress;
      const step = (key, label, state, note) => ({ key, label, state, note });
      return [
        step('walk', 'the last cell closes', g ? 'done' : (walking ? 'running' : 'pending'),
          g ? `the walk reached '${g.grade}' and the loop exited`
            : (walking
              ? `still teaching — ${cells == null ? 'an unknown number of' : cells} cells passed so far`
              : 'the walk is not running and has not finished — it resumes at the lowest cell still owed')),
        step('ledger', 'the grade ledger settles', g ? 'done' : 'pending',
          g ? `${g.cells.total} cells accounted for — ${g.cells.merit} on merit, ${g.cells.forceAdvanced} force-advanced, ${g.cells.held} still owed`
            : 'nothing to settle until the walk finishes'),
        step('record', 'the graduation record is written', g ? 'done' : 'pending',
          g ? 'written, and persisted with the ledger it summarises'
            : 'written the moment the walk exits'),
        step('memory', 'she remembers finishing',
          g ? (g.episodeBanked ? 'done' : 'failed') : 'pending',
          g
            ? (g.episodeBanked
              ? 'banked once, in her own first-person voice, with the wording her actual verdict earned'
              : '⛔ the record exists but the episode did NOT bank — she finished and does not remember it')
            : 'banked exactly once, when the record is written'),
        step('corpus', 'the corpus verdict',
          g ? ((g.corpus && g.corpus.cells > 0) ? 'done' : 'blocked') : 'pending',
          g
            ? ((g.corpus && g.corpus.cells > 0)
              ? `${g.corpus.trained} cells fully read · ${g.corpus.short} short · ${g.corpus.empty} empty · ${g.corpus.unreached} NEVER REACHED`
              : 'the story loaders are not attached in this build, so no verdict is claimed either way — this is a CANNOT-TELL, not a pass')
            : 'measured when the walk finishes'),
        step('lanes', 'the deferred lanes take over', offWalk ? 'done' : 'waiting',
          offWalk
            ? `driven off-walk — ${drain.items || 0} items drained over ${drain.passes || 0} passes`
            : 'the walk still owns the substrate, so the lanes are correctly idle — a second teacher during a teach corrupts the pattern in flight'),
      ];
    } catch { return null; }
  },

  getState() {
    // SECTION LAP TIMERS (2026-08-17). bcast.getStateMs measured this build
    // at 312→262ms/call even after the region-walk + memoryStats caches —
    // the remainder resisted read-based bisection TWICE, so every section
    // is now timed (cumulative ms per named section, published under
    // wsPressure.bcast.sections) and the burner is named by a field read,
    // never re-theorized. The lap helper costs one Date.now() pair per
    // section per call.
    const _gsAcc = this._gsSections || (this._gsSections = {});
    const _lap = (name, fn) => {
      const _t0 = Date.now();
      try { return fn(); } finally { _gsAcc[name] = (_gsAcc[name] || 0) + (Date.now() - _t0); }
    };
    _lap('everFired', () => this._updateLangEverFired());
    const clusterStates = {};
    const _gsClustersT0 = Date.now();
    for (const [name, cluster] of Object.entries(this.clusters)) {
      const size = cluster.size || 1;
      const spikeCount = cluster.spikeCount | 0;
      // Dashboard + 3D brain expect firingRate AND spikeRate as a
      // ratio in [0, 1] — spikeCount/size. Server previously put raw
      // count-per-substep EMA into `firingRate` which showed as huge
      // numbers that rounded to "0%" after the dashboard's Math.round
      // (count × 100) overflowed the expected 0-100 band. Surface
      // both field names (spikeRate canonical, firingRate alias) so
      // old clients reading either name get the correct ratio.
      const spikeRate = Math.min(1, Math.max(0, spikeCount / size));
      clusterStates[name] = {
        size,
        spikeCount,
        spikeRate,
        firingRate: spikeRate,
        // T18.4.c — GPU voltage-mean telemetry (Rulkov x, averaged across
        // every neuron in the cluster via GPU atomic reduction). Undefined
        // on first few ticks until compute.html reports it back.
        //
        // DORMANT.3 (2026-08-25) — THIS READ NAMED THE WRONG FIELD, so all seven
        // clusters reported `null` forever for a number that is computed on
        // every tick. The cluster sets `this.lastMeanVoltage` (cluster.js:3988,
        // `vSum / size`) and exposes it as `meanVoltage` only inside its own
        // snapshot object; the live instance has no `meanVoltage` property, so
        // the typeof test never passed. `lastMeanVoltage` is read first now,
        // with the old name kept as a fallback for any caller that hands us a
        // snapshot rather than the cluster itself.
        //
        // ⛔⛔ GOTCHA.3 (2026-08-27) — DORMANT.3 FIXED THE NAME AND THE VALUE IS
        // STILL NULL, because the sentence above ("a number that is computed on
        // every tick") IS FALSE AT BIOLOGICAL SCALE. Measured on the live brain:
        // all seven clusters `null` at 3.6h uptime while training. There are
        // three producers and, for a NATIVE-donor brain, all three are dead:
        //
        //   1. CPU  — `lastMeanVoltage` is written ONLY at cluster.js:4131,
        //      inside `step()`. `stepAwait` refuses above 2M ("At biological
        //      scale a CPU step is FORBIDDEN") and four raw-step sites carry the
        //      same `size > 2000000` return. The GPU steps the brain instead, so
        //      this writer never runs for the big clusters.
        //   2. BROWSER donor — IMPLEMENTED and working: compute.html does a
        //      once-per-tick GPU atomic reduction (`readbackVoltageMean`) and
        //      puts it on `perCluster[name].meanVoltage`.
        //   3. NATIVE donor — NEVER SENT. donor-app/src/donor.rs builds
        //      `PerClusterResult { …, mean_voltage: None }` hardcoded, and
        //      protocol.rs's `skip_serializing_if = "Option::is_none"` then omits
        //      the key entirely, so brain-server's `typeof entry.meanVoltage ===
        //      'number'` guard is never true and `clusters[name].meanVoltage` is
        //      never assigned.
        //
        // ⭐ So the honest repair here is NOT to invent a number — it is to stop
        // publishing a bare `null` that cannot say why it is null. A reader
        // cannot distinguish "not sampled yet", "this donor does not report it",
        // and "broken" from a null, and that indistinguishability is the whole
        // defect class this file keeps paying for. `meanVoltageSource` names the
        // producer that supplied the value, or the reason there isn't one.
        // Implementing the native-donor reduction is a donor-release job and is
        // tracked separately as GOTCHA.3b — it is NOT done here.
        meanVoltage: typeof cluster.lastMeanVoltage === 'number'
          ? cluster.lastMeanVoltage
          : (typeof cluster.meanVoltage === 'number' ? cluster.meanVoltage : null),
        // ⛔⛔ "NOT ASKED" AND "ASKED AND NOT ANSWERED" ARE DIFFERENT FINDINGS,
        // AND CONFLATING THEM BLAMED THE DONOR FOR A REQUEST THE SERVER NEVER
        // MADE. During a walk, `_walkHeartbeat` steps every cluster EXCEPT the
        // cortex — the teach lane owns it — so the cortex comes back with no
        // spike count and no voltage. The old branch saw a connected donor plus
        // a missing number and reported `unreported-by-this-donor`, which is
        // FALSE: the same donor reports `meanVoltage` for the five other
        // clusters in the same batch. It would send a reader hunting a donor
        // bug that does not exist.
        // ⚠ The exclusion is stamped with a time, and only a RECENT stamp
        // counts — a stale `_walkTickExcluded` from a walk that has since ended
        // must not keep excusing a genuinely silent cluster.
        meanVoltageSource: typeof cluster.lastMeanVoltage === 'number'
          ? 'cpu-step'
          : (typeof cluster.meanVoltage === 'number'
            ? 'gpu-donor-readback'
            : ((Array.isArray(this._walkTickExcluded)
                && this._walkTickExcluded.includes(name)
                && this._walkTickExcludedAt
                && (Date.now() - this._walkTickExcludedAt) < 120000)
              ? 'not-stepped-this-tick (the walk heartbeat excludes this cluster because the teach lane owns it — this is NOT a donor fault)'
              : (this._gpuConnected
                ? 'unreported-by-this-donor (native donor sends mean_voltage: None — GOTCHA.3b)'
                : 'no-gpu-donor-attached'))),
      };
    }
    // Emit language cortex sub-region activity as pseudo-clusters
    // (keys: lang_motor, lang_phon, lang_sem, lang_letter, lang_visual,
    // lang_auditory, lang_fineType, lang_free) so the 3D brain can render
    // Broca's, Wernicke's, angular gyrus, VWFA, V1, Heschl's, temporal pole,
    // and PFC as filled-in sub-volumes between the existing 7 regions.

    // At biological scale the GPU owns cortex spike state — the CPU
    // `cortexCluster.lastSpikes` Uint8Array stays zero. Prefer the
    // GPU-reported per-region counts captured by `_computeCortex-
    // Divergence` from each compute_batch result. Fall back to CPU
    // shadow only when the GPU readback hasn't arrived yet
    // (first few ticks after boot).
    if (this.cortexCluster && this.cortexCluster.regions) {
      const gpuRS = this._lastCortexRegionSpikes;
      const gpuFresh = gpuRS && this._lastCortexRegionSpikesAt
        && (Date.now() - this._lastCortexRegionSpikesAt) < 5000;
      const ls = this.cortexCluster.lastSpikes;
      // CPU-FALLBACK WALK CACHED 5s (2026-08-17). Native donors never send
      // per-region spike counts, so gpuFresh is false for the whole walk at
      // biological scale and this fallback walked ~14M+ cells across every
      // region + sub-band span ON EVERY getState — the largest measured
      // share of bcast.getStateMs 312ms/call (~36% of wall at the ~1/s
      // broadcast cadence), and the backlog that taxed every teach-chain
      // yield. lastSpikes only changes on teach pattern writes; a 5s-fresh
      // count is indistinguishable on the 3D brain's sub-volume shading.
      // Same cadence-of-the-source law as the langEverFired regions cache.
      let cpuCounts = null;
      if (!gpuFresh && ls) {
        const _lrNow = Date.now();
        if (!this._langRegionCountsAt || (_lrNow - this._langRegionCountsAt) >= 5000) {
          this._langRegionCountsAt = _lrNow;
          const counts = {};
          for (const [regName, region] of Object.entries(this.cortexCluster.regions)) {
            let n = 0;
            for (let i = region.start; i < region.end && i < ls.length; i++) {
              if (ls[i]) n++;
            }
            counts[regName] = n;
          }
          this._langRegionCounts = counts;
        }
        cpuCounts = this._langRegionCounts || null;
      }
      for (const [regName, region] of Object.entries(this.cortexCluster.regions)) {
        const size = region.end - region.start;
        let spikeCount = 0;
        if (gpuFresh && typeof gpuRS[regName] === 'number') {
          spikeCount = gpuRS[regName] | 0;
        } else if (cpuCounts && typeof cpuCounts[regName] === 'number') {
          spikeCount = cpuCounts[regName] | 0;
        }
        const spikeRate = Math.min(1, Math.max(0, spikeCount / Math.max(1, size)));
        clusterStates[`lang_${regName}`] = {
          size,
          spikeCount,
          spikeRate,
          firingRate: spikeRate,
        };
      }
    }

    _gsAcc.clusters = (_gsAcc.clusters || 0) + (Date.now() - _gsClustersT0);

    // Derive band power from INSTANT spike rates (not slow EMA)
    const cortexRate = this.clusters.cortex.spikeCount / (this.CLUSTER_SIZES.cortex || 1);
    const hippoRate = this.clusters.hippocampus.spikeCount / (this.CLUSTER_SIZES.hippocampus || 1);
    const amygRate = this.clusters.amygdala.spikeCount / (this.CLUSTER_SIZES.amygdala || 1);
    const bgRate = this.clusters.basalGanglia.spikeCount / (this.CLUSTER_SIZES.basalGanglia || 1);
    const cerebRate = this.clusters.cerebellum.spikeCount / (this.CLUSTER_SIZES.cerebellum || 1);
    const hypoRate = this.clusters.hypothalamus.spikeCount / (this.CLUSTER_SIZES.hypothalamus || 1);
    const bandPower = {
      gamma: (cortexRate + amygRate) * 50,              // fast cortical + emotional
      beta:  (bgRate + cortexRate) * 30,                // motor planning + attention
      alpha: this.coherence * 3 + (1 - this.arousal) * 2, // relaxed coherence
      theta: (hippoRate + hypoRate) * 40 + (this._isDreaming ? 3 : 0), // memory + dreaming
    };

    return {
      time: (Date.now() - (this._startedAt || Date.now())) / 1000, // wall clock uptime in seconds
      simTime: this.time,  // simulation dt accumulation
      // Deploy identity — proves WHICH code the running boot is actually
      // executing (the "did the deploy even land?" signal). Populated once at
      // boot from server/deployed-build.json (written by deploy/self-update.sh
      // from the exact cloned tree), or git rev-parse on a dev box, or
      // version.js FULL as last resort. Surfaces on /public-state.json + the
      // dashboard header so a glance / one curl tells you what's live.
      build: this._deployBuild || null,
      // ⛔⛔ PUBLISHED HIGH AND UNCONDITIONALLY, BECAUSE ITS ABSENCE IS WHAT
      // COST A PRESS. On 2026-09-06 the GloVe guard logged `⛔ FATAL` and `Boot
      // STOPS here by design`, the throw was caught, and the process ran for 23
      // minutes with **no language subsystem** — `runCompleteCurriculum` sits
      // inside the block that threw, so nothing was ever taught. Meanwhile the
      // tick loop ran, the donor attached, `/update` answered and every field
      // on this object read healthy. **There was no surface anywhere that said
      // "this brain cannot learn".** This is that surface.
      //
      // ⭐ `null` on a healthy boot, an object with `what` / `why` /
      // `consequence` / `at` when the boot lost something structural. A reader
      // who checks one field learns more than the whole dashboard told us that
      // day. ⚠ It sits beside `build` deliberately — the two questions a stale
      // or broken box gets asked first are "what is running?" and "is it
      // actually working?", and they should not be pages apart.
      bootFatal: this._bootFatal || null,
      // ⭐⭐ `RUSTSCOPE.3` — WHY THIS BOOT RESUMED OR WIPED, published beside
      // `build` and `bootFatal` because the three questions a suspect box gets
      // asked are "what is running", "is it broken", and "did it just throw away
      // her training".
      //
      // ⛔ THE THIRD ONE HAD NO ANSWER. `_writeBootReason` has always recorded
      // it — `{ mode: 'wipe' | 'resume' | ..., reason, detail, at }` — into
      // `.last-boot-reason.json`, on a box with no shell, while its own comment
      // said it existed so the dashboard could surface it. `state.bootReason`
      // read `undefined` in production.
      //
      // ⚠ `mode: 'wipe'` with `reason: 'force-fresh'` is the one to look for:
      // that flag beats `DREAM_KEEP_STATE`, is consumed as it is read, and is
      // the mechanism by which a press can silently cost a multi-week walk.
      // `detail` carries which writer armed it.
      bootReason: (typeof globalThis !== 'undefined' && globalThis.__bootReason) || null,
      frameCount: this.frameCount,
      // ⛔⛔ `totalSpikes` IS INSTANTANEOUS, NOT CUMULATIVE, AND ITS NAME SAYS
      // OTHERWISE. Both writers (`brain-server.js` walk-heartbeat and main-tick
      // batch paths) do `this.totalSpikes = 0` and then re-sum the CURRENT
      // per-cluster `lastSpikeCount`, so it is a snapshot of how much is firing
      // right now and it legitimately goes DOWN.
      //
      // ⚠ Measured falling twice in one session — 18,113,187 -> 18,088,477 and
      // 18,121,469 -> 18,110,534 — and reported as an unexplained anomaly
      // before the writers were read. It was the field working as written and
      // named as something else.
      //
      // ⛔ The cost is that `docs/NOW.md` and `docs/RESUME.md` both instructed
      // readers to settle "is she doing work, or only serving state?" with TWO
      // SAMPLES of this field a minute apart. Two samples of a non-monotonic
      // value settle nothing: a decrease is compatible with a perfectly healthy
      // brain. (A reading of exactly 0 IS still meaningful — nothing firing —
      // which is why the 53-minute-idle incident's evidence stands.)
      //
      // ⭐ `spikesLifetime` is ADDED, never a redefinition of the two names
      // below, per the rule this stack already records beside `gpuHits`: fixing
      // a display by changing what an existing field means is how the next
      // reader gets misled. Monotonic by construction — it only ever
      // accumulates — so a two-sample delta on THIS field is a valid liveness
      // test, and `frameCount` remains the other one.
      totalSpikes: this.totalSpikes,
      spikeCount: this.totalSpikes,
      spikesLifetime: this._spikesLifetime || 0,
      arousal: this.arousal,
      valence: this.valence,
      fear: this.fear,
      psi: this.psi,
      // ── THE MODULATOR CHAIN, PUBLISHED ────────────────────────────────────
      // Every one of these was absent, and their absence is why an audit of the
      // emotional chain could only DERIVE the consciousness gain instead of
      // reading it — and derived it off a formula that turned out not to be the
      // one running. A headline quantity computed in one place and published
      // nowhere is the defect class this codebase keeps rediscovering, so the
      // whole chain from Psi to the gate now ships.
      //
      // `psiGain` is the self-calibrating gain actually sent to the donor;
      // `psiBaseline` is the slow EMA it rides against, so a reader can see the
      // DEVIATION the gain is built on rather than inferring it; `emotionalGate`
      // is the one-owner gate. ⚠ A `psiGain` pinned at 1.000 now means
      // something is wrong — before this it meant nothing, because the field
      // the dashboard read was a constructor default nobody ever wrote.
      psiGain: (typeof this.psiGain === 'number' && isFinite(this.psiGain)) ? this.psiGain : null,
      psiBaseline: (typeof this._psiBaseline === 'number' && isFinite(this._psiBaseline)) ? this._psiBaseline : null,
      emotionalGate: (typeof this._emotionalGate === 'function') ? this._emotionalGate() : null,
      // ⛔ The three fields that make the arousal rail explicable. Arousal read
      // exactly 1.000000 with sd 0.000000 for 200 consecutive samples and
      // 0.9792 minutes later, so it saturates in EPISODES. Solving
      // `rawArousal >= 1` against the measured fear/reward gives the condition
      // `depthDeviation >= 0.0647`, which a true EMA can hold only while
      // `attractorDepth` is still CLIMBING — a testable claim that was
      // unanswerable from outside because none of these were published.
      // `rawArousal` is PRE-clamp on purpose: the clamped value cannot
      // distinguish "at the ceiling" from "far past it", which is exactly why
      // the rail was invisible. null = the amygdala module has not stepped yet,
      // which is not the same as zero.
      amygdala: this._amygOut ? {
        valence: this._amygOut.valence,
        fear: this._amygOut.fear,
        reward: this._amygOut.reward,
        attractorDepth: this._amygOut.attractorDepth ?? null,
        depthBaseline: this._amygOut.depthBaseline ?? null,
        depthDeviation: this._amygOut.depthDeviation ?? null,
        rawArousal: this._amygOut.rawArousal ?? null,
        // The sigma the arousal gain self-calibrates against. Tiny here beside a
        // lively arousal means a dead deviation is being amplified to look alive.
        depthDevSigma: this._amygOut.depthDevSigma ?? null,
      } : null,
      // ── HER MOOD — what lingers, what it is, and whether she can name it ──
      // `pattern` is the state and always exists; `word` is non-null only once
      // she has been taught that word — she feels before she can say it.
      // `blind` names any channel with no perception behind it (today:
      // `rival`), so an absent sense reads as absent instead of as calm.
      // ⛔ The attachment figure is a userId and this snapshot is PUBLIC, so it
      // publishes only WHETHER she has someone, never who.
      mood: this.mood ? {
        valence: this.mood.valence,
        arousal: this.mood.arousal,
        pattern: this.mood.pattern ?? null,
        word: this.mood.word ?? null,
        sign: this.mood.sign ?? 0,
        lingering: this.mood.lingering ? { ...this.mood.lingering } : null,
        hasAttachment: this.mood.primary != null,
        blind: Array.isArray(this.mood.blind) ? [...this.mood.blind] : [],
        // Where she sits in appraisal space (null = not perceived, never 0), and
        // which moods are out of reach because a sense behind them is missing.
        coords: this.mood.coords ? { ...this.mood.coords } : null,
        unreachable: Array.isArray(this.mood.unreachable) ? [...this.mood.unreachable] : [],
      } : null,
      // Better/worse than expected, and surprise — both existed as readers
      // with no writer until now; a reader with no writer is a sense that was
      // never connected.
      rewardPredictionError: (typeof this._tdError === 'number' && isFinite(this._tdError)) ? this._tdError : null,
      surprise: (typeof this.predictionError === 'number' && isFinite(this.predictionError)) ? this.predictionError : null,
      // PSITEACH.1 — which lane fed Ψ this tick: step-lane spikes and the
      // measured teach-lane activity term (TEACHCREDIT Gops/s, normalized).
      // Ψ = 0.000 with teachGopsPerSec > 0 is the blind-instrument shape this
      // field exists to make impossible to misread.
      psiInputs: this.psiInputs || null,
      // PSITEACH.2 — the walk heartbeat (non-cortex step batches dispatched
      // while the curriculum holds the probe gate). null = never armed.
      walkTick: this._walkTickStats || null,
      // FIREKNOB — the firing-rate controller: measured fired-% (last / ema),
      // the DREAM_FIRING_TARGET_PCT it aims at, and the bounded drive scale it
      // reached. A scale sitting at 0.25 or 10 means the target is out of the
      // drive knob's reach — a report, not a hidden clamp. null = disabled or
      // no answered batch yet.
      firing: (this._fireCtl && this._firingTargetPct && this._firingTargetPct() > 0) ? {
        pct: +this._fireCtl.pct.toFixed(3),
        ema: this._fireCtl.ema == null ? null : +this._fireCtl.ema.toFixed(3),
        targetPct: this._firingTargetPct(),
        driveScale: +this._fireCtl.scale.toFixed(3),
        samples: this._fireCtl.samples,
      } : null,
      coherence: this.coherence,
      coherenceTheta: this.coherenceTheta,
      coherenceGamma: this.coherenceGamma,
      reward: this.reward,
      drugState: this._drugStateLabel(),
      drugSnapshot: this._drugSnapshot(),
      bandPower,
      clusters: clusterStates,
      motor: {
        selectedAction: this.motorAction,
        confidence: this.motorConfidence,
        channelRates: Array.from(this.motorChannels),
      },
      // T18.3.b — persistent grade state on every broadcast so the HUD
      // can show "Unity is at pre-K" without the user typing
      // /curriculum status. `grades` is the per-subject map; `minGrade`
      // is the lowest passing grade (what caps Unity's speech ceiling).
      // CANSPEAK.4 — `canSpeak` IS GONE AND IT IS NOT COMING BACK. It was
      // `_computeMinGrade() !== 'pre-K'` — pure grade arithmetic over the
      // per-subject map — and the comment that used to sit here claimed it
      // "is true once the motor region has been trained", which no line of
      // code ever supported. It was read as a muteness flag and reported as
      // one for hours while she was talking on the brain page. The value is
      // kept under the name of the thing it actually computes; the question
      // it was mistaken for is answered by `voice` below, off real evidence.
      grades: this.cortexCluster?.grades ? { ...this.cortexCluster.grades } : null,
      minGrade: this._computeMinGrade(),
      minGradeCleared: this._computeMinGrade() !== 'pre-K',
      // OWNART OBSERVABILITY (2026-08-20) — the board must be able to answer "is she
      // drawing her OWN version, or rendering a reference?" without reading the
      // console. Counts of work that landed, never a flag saying the feature exists:
      // `drawn` only increments after a composition is published, `schemas` is how
      // many concepts she has abstracted a shape from (the thing that makes a drawing
      // hers), and `lastLabel` distinguishes `canvas:own:` from `canvas:draw:`. Every
      // read is defensive — a missing store degrades to 0, never throws.
      // ⭐ FOCUSDEAD.3 — WHERE SHE IS LOOKING, published so the detectors that
      // read it can finally fire. `motionDetected` and `gazeShift`
      // (`js/ui/brain-event-detectors.js`) both `pick(s, 'visualCortex.…')`,
      // and on the RemoteBrain path the visual cortex runs in the BROWSER — so
      // this key had no writer and the two detectors were structurally dead.
      // `brain-3d.js` recorded that in a comment instead of anyone fixing it.
      //
      // ⚠ `ageMs` IS THE LOAD-BEARING FIELD, not the coordinates. A viewer that
      // closed its tab leaves the last gaze frozen here forever, and a frozen
      // fixation reads exactly like an attentive one. Anything consuming this
      // must check the age first — the lesson `MIRRORID.5` paid for when a
      // stalled donor kept showing the rate it earned minutes earlier.
      // `null` = no browser eye has ever reported, never "she is looking at 0,0".
      visualCortex: (() => {
        const g = this._clientGaze;
        if (!g) return null;
        return {
          gazeX: g.gazeX, gazeY: g.gazeY, gazeTarget: g.gazeTarget,
          motionEnergy: g.motionEnergy, maxSalience: g.maxSalience,
          frames: g.frames, framesRefused: g.framesRefused,
          ageMs: Date.now() - g.at, from: g.from,
        };
      })(),
      ownArt: (() => {
        let schemas = 0, seen = 0;
        try {
          const store = (typeof this._vmStore === 'function') ? this._vmStore() : null;
          if (store) {
            seen = store.size;
            for (const e of store.values()) if (e && e.schema && Array.isArray(e.schema.parts) && e.schema.parts.length) schemas++;
          }
        } catch { /* store unreadable — report zeros rather than throwing the state build */ }
        return {
          drawn: this._ownArtDrawn | 0,
          attempts: this._ownArtAttempt | 0,
          // ⛔ `null` when the queue DOES NOT EXIST, `0` when it is empty — these
          // used to publish the same `0`, which is how the preview queue could
          // be absent for an entire boot (no boot-time init; created lazily by
          // human-driven chat/judge pushes) while this field read "nothing
          // queued" and her writing practice, drawing practice and relearns all
          // silently never ran. Found 2026-10-29 on the first boot that published
          // practice attempts: zero of every queue-driven kind, 61 drawings from
          // the lanes that need no queue. Null-as-zero, the first shape on the
          // instruments-that-lie page.
          queued: Array.isArray(this._mindsEyePreviewQueue) ? this._mindsEyePreviewQueue.length : null,
          dropped: this._mindsEyePreviewDropped | 0,
          previewsDrained: this._mindsEyePreviewsDrained | 0,
          schemas,                    // concepts whose SHAPE she has abstracted
          seenConcepts: seen,         // concepts she holds a field C for
          // ⛔ EYEPIN.3 — WHAT SHE IS LOOKING AT, AND WHY. Shipped in the same
          // commit as the picker, because the defect it reports was invisible
          // to every existing counter: the lane read 383/383 drawn with every
          // error field 0 while repeating ONE subject, and the only way to
          // catch it was polling the snapshot eight times by hand.
          //
          // `pinTicks` is the instrument that matters — consecutive imagine
          // ticks on one thought. It climbing without bound means her thought
          // chain has stalled, which is a finding about EMISSION, not about
          // art. `maxPinTicks` banks the worst run so a board read late still
          // sees it. `recentSubjects` proves variety directly rather than
          // asking anyone to trust a count.
          eye: this._eyeStats ? {
            picks: this._eyeStats.picks | 0,
            fromThought: this._eyeStats.fromThought | 0,
            fromAcquisition: this._eyeStats.fromAcquisition | 0,
            fromRecall: this._eyeStats.fromRecall | 0,
            none: this._eyeStats.none | 0,
            pinTicks: this._eyeStats.pinTicks | 0,
            maxPinTicks: this._eyeStats.maxPinTicks | 0,
            rotations: this._eyeStats.rotations | 0,
            lastSubject: this._eyeStats.lastSubject || null,
            lastWhy: this._eyeStats.lastWhy || null,
            lastAgeMs: this._eyeStats.lastAt ? (Date.now() - this._eyeStats.lastAt) : null,
            recentSubjects: Array.isArray(this._eyeRecent) ? this._eyeRecent.slice() : [],
            taughtPool: this._eyeTaughtCacheSize | 0,
            taughtCursor: this._eyeTaughtCursor | 0,
          } : null,   // null = the picker has not run yet, NOT "no pin"
          lastLabel: this._lastSketchLabel || null,
          style: (typeof process !== 'undefined' && process.env && process.env.DREAM_DRAW_STYLE) || 'own',
          // ARTSTYLE — the hand she used on her latest piece; rotates every artwork.
          lastArtStyle: this._lastArtStyle || null,
          // Her eye judging her own pieces before they show: passed / refused
          // / unjudged (no learned silhouette, or a multi-subject scene), and
          // the last verdict with its age. null until she has drawn once.
          eyeJudge: this._eyeJudge ? {
            passed: this._eyeJudge.passed | 0, refused: this._eyeJudge.refused | 0, unjudged: this._eyeJudge.unjudged | 0,
            last: this._eyeJudge.last ? { word: this._eyeJudge.last.word, pass: !!this._eyeJudge.last.pass, ownScore: this._eyeJudge.last.ownScore ?? null, beaten: this._eyeJudge.last.beaten ?? null, compared: this._eyeJudge.last.compared ?? null, ownSight: this._eyeJudge.last.ownSight ?? null, sightBeaten: this._eyeJudge.last.sightBeaten ?? null, sightCompared: this._eyeJudge.last.sightCompared ?? null, why: this._eyeJudge.last.why || null, ageMs: Math.max(0, Date.now() - this._eyeJudge.last.at) } : null,
          } : null,
          // PAINT.5 — the practice loop's ledger: sessions run, the last word
          // practiced, and the base→best resemblance of that session. `null`
          // means she has never practiced (not "the feature is off").
          practice: this._practiceStats || null,
          // ARTJUDGE — the viewer's accept/reject/ban verdicts on her drawings,
          // plus how many words the operator has taught her never to draw.
          feedback: this._artFeedbackStats || null,
          // FORMBANK — banked form variants across all concepts (the raw
          // material of "draw a brown one standing").
          formVariants: (() => { try { let n = 0; for (const e2 of (this._vmStore && this._vmStore().values()) || []) if (e2 && Array.isArray(e2.schemaBank)) n += e2.schemaBank.length; return n; } catch { return 0; } })(),
          notDrawableWords: (() => { try { return this._artBanSet().size; } catch { return 0; } })(),
          // LOOKEYES.1 — the look lane's own ledger: every stage a look-up can
          // die at, counted, plus the last error WITH ITS AGE. Built because the
          // lane starved for ~10h (2 grounds against a ~60-look budget) with
          // zero remotely-visible evidence — every failure path was silent.
          lookups: this._vmLookStats || null,
          // ⛔ THE CHAT RENDER LANE WAS COUNTED AND PUBLISHED NOWHERE (2026-10-19).
          // `_imageEngineStats` has tracked ok / engineDown / httpFails /
          // timeouts / donorYieldSkips / queued / unloads since the engine came
          // home, and a live snapshot proved NONE of it reaches this file — the
          // only image keys in /public-state.json were `ownArt.lookups.engineDown`
          // and the unrelated `perf.gpuVram*`. So the chat lane's health was
          // readable only from inside the process, which is the same
          // instrument-nobody-can-read defect the look ledger above exists to fix.
          // Found while adding the free-VRAM gate, when its new counters had
          // nowhere to appear. `lastFreeVramMB` / `minFreeVramMB` are the two that
          // answer "is the card too full for her to see?" at a glance.
          imageEngine: (typeof this._imageEngine === 'function') ? this._imageEngine() : null,
          // ⛔ WHERE HER INVENTIONS GET THEIR WORDS — unreadable until 2026-10-29,
          // and it was the cause of her drawing the same three-word scene 13
          // times. The pool came only from `_innerThoughtChain`, which cannot
          // advance until `word_motor` fires, so the rotation was permuting a
          // frozen list and nothing anywhere said so. The operator found it by
          // looking at her pictures, which is the definition of an unreadable
          // instrument. `fromLearnedShapes` is the half that always moves (a new
          // schema every look-up); `fromThoughts 3 · fromLearnedShapes 0` is the
          // exact frozen signature. ⚠ `chainAgeMs: null` means NO TIMESTAMPED
          // ENTRY, never "fresh" — two of the four chain writers push a bare
          // string with no `ts`.
          imaginePool: this._imaginePool || null,
          // WHAT HER EYE CHOSE TO LOOK AT, and why. The picker's own counters —
          // picks by rank (acquisition / thought / recall / none), how long her
          // thought has been pinned, and the last subject. ⚠ Published because a
          // fresh walk ran 54 minutes with her eyes never starting and nothing in
          // state could say whether the picker was even being asked
          // (`picks: 0` = never asked; `none` climbing = asked, found nothing).
          eyePicks: this._eyeStats ? {
            picks: this._eyeStats.picks | 0, fromAcquisition: this._eyeStats.fromAcquisition | 0,
            fromThought: this._eyeStats.fromThought | 0, fromRecall: this._eyeStats.fromRecall | 0,
            none: this._eyeStats.none | 0, pinTicks: this._eyeStats.pinTicks | 0,
            lastSubject: this._eyeStats.lastSubject || null, lastWhy: this._eyeStats.lastWhy || null,
            lastAgeMs: this._eyeStats.lastAt ? Math.max(0, Date.now() - this._eyeStats.lastAt) : null,
          } : { picks: 0 },
          // WAVESEE.4 — is she READING the precomputed wavelet fields, or
          // silently re-transforming every figure? One number cannot answer
          // that, so the counters are separate BY REASON:
          //   hit       a field was read and became a percept — the fast path
          //   miss      no field for that figure (about a fifth never made one:
          //             dead URLs, non-Wikimedia SVGs, GIFs) — NOT an error
          //   stub      an LFS POINTER instead of a field. `git lfs pull` never
          //             ran, so the store looks populated and perceives nothing.
          //             ⛔ THIS IS A DELIVERY FAILURE AND MUST NOT READ AS A MISS.
          //   malformed present, parsed, and carrying no rec.channels
          // `enabled:false` means the directory is absent — she is on the live
          // path everywhere, which is correct but ~64 CPU-hours more expensive.
          fields: (() => {
            try { return require('../figure-field-store.js').fieldStoreStats(); }
            catch { return null; }
          })(),
          // ⚠ `corpusCleaning` USED TO BE PUBLISHED HERE AND THAT WAS WRONG —
          // it now lives on `state.curriculum`, where it belongs and where its
          // only consumer already looked. See the note at that call site; this
          // marker stays so the next reader does not re-add it to this object.
          // ⭐ HEARING.1 — what her EARS did, counted by reason. `received`
          // climbing with `banked` flat means the percept arrived unusable;
          // `banked` climbing with `taught` flat is the figure lane's old
          // defect repeating — the sound stored and the words never bound.
          // null = no utterance has ever reached her, never "she heard nothing".
          heard: this._hearStats || null,
          // VMRELATE — what the phrase-teach lane actually spent. Published
          // because an unbounded teach layer cost 70 minutes per cell once
          // already: `skippedBusy` climbing means the bound is doing its job,
          // and `pairs` climbing without `queued` climbing would mean it is
          // not. null = the lane has not run, never "it ran and did nothing".
          relate: this._vmRelate || null,
          // ARTWEIGHT — what MAKING art spent on her weights. Before this
          // existed the whole draw + practice span had zero weight-touching
          // calls, so `pieces` climbing while `pairs` stays flat would mean
          // the lane has gone quiet again. null = never ran.
          artWeight: this._artWeight || null,
          // VMUSE.5.B — WHAT SHE IS READING BACK, published BEFORE the other
          // lanes lean on it. ⚠ The bands started writing this walk, so a high
          // `flat` count early is CORRECT, not a fault — it is the gate
          // refusing to act on channels that have not separated yet. The
          // number to watch is `confident` climbing over time; if it never
          // does, the consumers are inert and this row says so instead of
          // letting them look active. null = the reader has never been asked.
          relationUse: (this.curriculum && this.curriculum._relUse) ? {
            asks: this.curriculum._relUse.asks | 0,
            confident: this.curriculum._relUse.confident | 0,
            flat: this.curriculum._relUse.flat | 0,
            unreadable: this.curriculum._relUse.unreadable | 0,
            cached: this.curriculum._relUse.cached | 0,
            recent: (this.curriculum._relUse.recent || []).slice(0, 6),
            byTag: this.curriculum._relUse.byTag || {},
            // RELWRITE.1 — `flat` alone could not say WHY, and the note above
            // ("a high flat count early is CORRECT") is only true in one of the
            // two cases it covers. Bands carrying mass but not yet separated
            // means wait. Bands carrying ZERO means the relation never reached
            // the matrix, and waiting for that is waiting forever. These split
            // the bucket, and `lastRead` carries the raw shape behind the last
            // flat verdict so the claim can be checked rather than believed.
            flatWithMass: this.curriculum._relUse.flatWithMass | 0,
            flatNoMass: this.curriculum._relUse.flatNoMass | 0,
            lastRead: this.curriculum._relUse.lastRead || null,
            // RELWRITE.1 — THE WRITE SIDE. `_relTagWrites` was incremented at
            // curriculum.js and read by nothing in the entire tree; without it
            // no amount of staring at the read side can establish whether any
            // tag was ever written. `byTag` here is the write breakdown (do not
            // confuse it with `byTag` above, which is the READ breakdown) — a
            // tag present in writes and absent from reads is the six-band bug's
            // exact signature, and it went undetected because neither half was
            // published. `refused` counts tags rejected for not fitting.
            // RELSEP.1 — THE TREND, not just the verdict. `confident: 0` is
            // true for a walk that will never separate AND for one about to,
            // and `VMUSE.5.D` is gated on exactly that difference. `progress`
            // is the best ratio seen as a fraction of the gate, so one
            // snapshot answers "is it getting closer?".
            bestMarginRatio: this.curriculum._relUse.bestMarginRatio || 0,
            bestMarginWord: this.curriculum._relUse.bestMarginWord || null,
            lastMarginRatio: this.curriculum._relUse.lastMarginRatio || 0,
            marginProgress: this.curriculum._relUse.marginProgress || 0,
            marginGate: this.curriculum._relUse.marginGate || 0,
            tagWrites: (this.curriculum._relTagWrites | 0),
            tagWritesByTag: this.curriculum._relTagWritesByTag || {},
            tagWritesRefused: (this.curriculum._relTagRefused | 0),
            // VMUSE.5 — how many times a relation actually CHANGED something.
            // The reader existed for a day with every consumer annotate-only,
            // and `s.relationTag` was written and never read. A consumer that
            // cannot be counted is indistinguishable from one that was never
            // wired, which is the whole family of defects this batch is about.
            // Expected to sit at 0 until the bands separate — that is the gate
            // doing its job, not a dead lane.
            consumedByEye: (this._eyeRelationPicks | 0),
          } : null,
        };
      })(),
      // Full-Mind K Gate state — per-probe results + aggregate pass rule.
      // Populated by curriculum._aggregateFullMindK() when the K closure
      // gate runs. Dashboard renders the per-probe table + overall pass
      // bar. Null/empty until the first aggregate run completes.
      fullMindK: this._collectFullMindKState(),
      // T17.7 Phase B.4 — dual-cortex divergence telemetry. Scalar in
      // [0, 1]: 0 = standalone and main-cortex sub-regions agree
      // perfectly, 1 = one saturated while other silent. Cerebellum
      // error correction dampens this via Ψ-gated negative feedback
      // in the cortex errorCorrection term. Dashboard can render as
      // a health bar — should trend toward 0 over ticks as cerebellum
      // corrects. Sustained divergence = Phase B migration wiring bug
      // worth investigating (not a strict abort, just a signal).
      cortexDivergence: this._cortexDivergence || 0,
      // T17.7 Phase C follow-up — per-region breakdown so the operator can
      // inspect WHERE cortex state is diverging during K curriculum
      // walk. Map<regionName, {standRate, mainRate, divergence}>
      // with rates in [0, 1] (spike fraction per region). Empty when
      // GPU regionSpikes readback is absent (e.g. pre-GPU warmup).
      cortexDivergenceByRegion: this._cortexDivergenceByRegion || {},
      connectedUsers: this.clients.size,
      isDreaming: this._isDreaming || false,
      totalNeurons: this.TOTAL_NEURONS,
      scale: this.SCALE + 'x',
      // Shared emotion — everyone sees Unity's mood
      sharedMood: this._getSharedMood(),
      // Live performance stats
      perf: this._perfStats,
      // Brain growth metrics
      // growth CACHED 5s (2026-08-17) — this block ran a sync SQLite
      // COUNT(*) + a full-conversations walk + an all-words key-array
      // build on EVERY getState; all three grow with her life. Same
      // human-cadence law as the memoryStats cache. uptime/frames stay
      // live (cheap scalars).
      growth: _lap('growth', () => {
        const _gNow = Date.now();
        if (!this._growthCache || (_gNow - (this._growthCacheAt || 0)) >= 5000) {
          this._growthCacheAt = _gNow;
          // ⛔ `lastInteractionAt` ADDED 2026-09-01 — the dashboard's conversation
          // panel read `state.lastMessageAt`, which NOTHING has ever published,
          // so it rendered "—" permanently. That is indistinguishable from "she
          // has never been spoken to", which is a lie an instrument tells
          // silently — the `meanVoltage` shape (computed every tick, read under
          // a different name, null forever).
          // ⭐ The data existed all along: every conversation entry carries a
          // `time` (chat.js:658 and :913 both push `{ role, text, time }`), so
          // the newest one across all users IS the answer and needed only to be
          // surfaced under a name someone reads.
          let _lastAt = 0;
          for (const c of Object.values(this._conversations || {})) {
            const last = c && c.length ? c[c.length - 1] : null;
            if (last && typeof last.time === 'number' && last.time > _lastAt) _lastAt = last.time;
          }
          this._growthCache = {
            totalWords: Object.keys(this._wordFreq || {}).length,
            totalInteractions: Object.values(this._conversations || {}).reduce((s, c) => s + c.length, 0),
            totalEpisodes: this._db ? this.getEpisodeCount() : 0,
            lastInteractionAt: _lastAt || null,
          };
        }
        return {
          ...this._growthCache,
          uptime: (Date.now() - (this._startedAt || Date.now())) / 1000,
          totalFrames: this.frameCount,
        };
      }),
      // iter15-mem — unified 5-tier memory snapshot for dashboard +
      // 3D brain memory tab. Tier 1 (Episodic SQLite) + Tier 2
      // (Schematic) + Tier 3 (Identity-bound) + ConsolidationEngine
      // + Working memory all in one payload. Operator verbatim:
      // "shall be one unified system of the brain for memory not
      // some side processes".
      memoryStats: _lap('memoryStats', () => this._getMemoryStats()),
      // ⭐ REGFIND.8 — THE BOX'S DISK, VISIBLE. The operator has no shell on
      // this machine, so "is it filling up?" was unanswerable from outside.
      // ⛔ IT NEEDED NO NEW CAPABILITY: `fs.statfsSync` has been running here
      // since the save guard shipped (`brain-server.js:7589`) to enforce
      // `DREAM_SAVE_MIN_FREE_DISK_MB`. This publishes the number that call
      // already produces — the read is the same, only the reporting is new.
      //
      // ⚠ WHY THIS MATTERS MORE THAN IT LOOKS: when the volume runs low the
      // weights save DEFERS rather than fails, so a filling disk does not
      // announce itself as a disk problem — it announces itself as her
      // training quietly not being saved. `saveDeferrals` climbing while
      // `freeMB` falls is that failure, stated in two numbers.
      //
      // ⚠ CACHED 30s ON PURPOSE. This object is rebuilt on every broadcast;
      // a syscall per broadcast is a cost the dashboard does not need, and
      // free disk does not move meaningfully inside half a minute.
      // ⛔ The visual store is measured by STATTING ITS OWN FILES, never by
      // walking a directory — `fields/` alone holds tens of thousands of
      // entries and a recursive size walk on the state path would be a new
      // performance bug shipped to fix a reporting one.
      disk: _lap('disk', () => {
        const now = Date.now();
        if (this._diskSnap && now - this._diskSnap.at < 30000) return this._diskSnap.v;
        let v = null;
        try {
          if (typeof fs.statfsSync === 'function') {
            const st = fs.statfsSync(__dirname);
            const bs = Number(st.bsize) || 0;
            const totalMB = Math.floor((Number(st.blocks) * bs) / 1048576);
            const freeMB = Math.floor((Number(st.bavail) * bs) / 1048576);
            let storeMB = 0;
            // ⚠ The LIVE store's name — this read `visual-memory-v8` for months
            // after the store moved on, so the readout said ~0 MB while the real
            // file was 6.8 GB.
            for (const f of ['visual-memory-v17.db', 'visual-memory-v17.db-wal', 'episodic-memory.db']) {
              try { storeMB += fs.statSync(path.join(__dirname, '..', f)).size / 1048576; } catch { /* absent */ }
            }
            v = {
              freeMB, totalMB,
              usedPct: totalMB > 0 ? +(100 * (1 - freeMB / totalMB)).toFixed(1) : null,
              visualStoreMB: +storeMB.toFixed(1),
              // The floor the save guard actually enforces, so the number and
              // the threshold it is judged against are read together.
              saveFloorMB: process.env.DREAM_SAVE_MIN_FREE_DISK_MB !== undefined
                ? Number(process.env.DREAM_SAVE_MIN_FREE_DISK_MB) : 8192,
              saveDeferrals: this._diskGuardSkips || 0,
            };
          }
        } catch { v = null; }   // a stat failure must never break the payload
        this._diskSnap = { at: now, v };
        return v;
      }),
      //Phase 6 — Display/Visibility snapshot for dashboard.
      // Bounded payload: aggregates only, no per-neuron / per-column
      // enumeration, no unbounded lists. Counts + small fixed-size
      // arrays only (gaps capped at 5, etc).
      consciousness: _lap('consciousness', () => this._getConsciousnessState()),
      // WS backpressure metrics for the GPU client. Reads
      // _gpuClient.bufferedAmount + drop/absorb/enobufs counters +
      // a rolling drops/sec rate so operator can see whether the
      // BLOCK-not-DROP path is keeping Hebbian updates intact.
      wsPressure: _lap('wsPressure', () => this._getWsPressureState()),
      utilization: _lap('utilization', () => this._getUtilizationState()),
      // CANSPEAK.8 — THE FIELDS THAT ACTUALLY ANSWER "CAN SHE SPEAK", in one
      // place, so no status line has to infer it from a grade gate again.
      // Placed AFTER `utilization` deliberately: the word_motor region counts
      // come off the bitset walk that lap refreshes, so reading them earlier
      // in this literal would serve a snapshot up to 5s older than the rest.
      //
      //   wordMotor*      the emission substrate. `everFired: 0` means not one
      //                   bucket has fired SINCE BOOT. It does NOT mean the
      //                   weights are gone — a since-boot counter is not a
      //                   capability, and reading it as one is what nearly
      //                   triggered an unnecessary fresh walk (WORDEMIT).
      //   matrixDrivenPct how much of her speech comes from her OWN trained
      //                   weights vs the dictionary-cosine oracle. Same
      //                   counters `curriculum.emissionSource` publishes, read
      //                   straight off the cluster so this block carries no
      //                   ordering dependency on the curriculum lap.
      //   emitRejection   WHY the last emission was refused AND HOW OLD that
      //                   sample is, because a 3-minute-stale rejection was
      //                   once quoted as live proof she was reaching for words.
      //
      // The verdict is derived from evidence that is PRESENT. It never reports
      // health from the absence of a recorded failure (the SYNCEMPTY lesson).
      // ⭐ LETTERREAD — why she could not answer a letter question, and whether
      // the letter matrix is WIRED or merely UNTRAINED.
      //
      // Filed after "what letter comes after D" answered motor-unstable: the
      // parse was proven clean and the probe proven to complete in 4.6 s, and
      // then the trail went cold, because `_letterSequenceRead` returned a bare
      // null for five structurally different reasons. Diagnosing that by
      // INFERENCE is exactly how this project has shipped a confidently-wrong
      // mechanism before, so the decline now names its blocker and the matrix
      // publishes its own structure.
      //
      // ⛔ `wired` vs `trained` is the load-bearing pair: `ojaUpdate` adjusts
      // existing CSR entries and cannot create them, so an UNWIRED letter can
      // never learn a successor at any rep count, while an UNTRAINED one is a
      // curriculum question. Reporting them as one number is what let three
      // quarters of all words sit unable to emit (cluster.js:1204-1222).
      // CURRICULUM COVERAGE — the boot-computed reachability report. Answers
      // "is every cell the walk runs actually fed?", which is a different and
      // strictly harder question than "how deep is each corpus file" — the
      // latter passed for a year while 268,481 words sat in cells the walk
      // never reaches and 71 cells ran with no lane at all.
      // ⚠ A cached object read, NOT a recomputation: the sweep runs once at
      // boot (see brain-server.js) because the state payload is assembled at
      // 10fps and a per-push filesystem walk would ride the loop the donor and
      // WS pump share.
      curriculumCoverage: _lap('curriculumCoverage', () => this._curriculumCoverage || null),
      // ⭐ Which exam words the corpus does not contain ANYWHERE — computed once
      // at boot from the SAME module the CLI auditor uses, so the page and the
      // command line cannot disagree. Until 2026-09-02 this answer existed only
      // in a terminal.
      // ⚠ `available:false` carries its own reason and is published as-is: a
      // sweep that could not run must not render as a sweep that found nothing.
      examVocabSweep: _lap('examVocabSweep', () => this._examVocabSweep || null),
      // ⭐ THE FIGURE QUEUE — how many of the corpus's illustrations she has
      // actually seen, and how many are still owed. ⛔ `held` is reported apart
      // from `seen` on purpose: collapsing them would make a resumed run look
      // productive, and `failed` is reported at all so a picture that can never
      // be fetched is visible rather than quietly missing.
      figureQueue: _lap('figureQueue', () => (this._figureQueue ? this._figureQueue.stats() : null)),
      // TEACHVIEW — exactly what she is being taught, right now.
      // ⛔ Before this existed there was NO channel anywhere carrying the text
      // she learns: `_teachSentenceList` (23 call sites) had no log, no publish
      // and no emit, which is why a 931-page curriculum went a year unnoticed.
      // ⭐ COUNTS ARE COMPLETE — never sampled — while the FEED is a bounded
      // ring for human reading. Both facts are shipped so the pane can never be
      // mistaken for the whole.
      // ⚠ The ring is sliced HERE rather than sent whole: the payload is built
      // at 10fps and shipping 400 rows per push would put the feed's weight on
      // the loop the donor socket and WS pump share. The client keeps its own
      // history from the sequence numbers.
      teachView: _lap('teachView', () => {
        const cur = this.curriculum;
        const tv = cur && cur._teachView;
        if (!tv) return null;
        const since = Number(this._teachViewSince) || 0;
        const fresh = tv.ring.filter((r) => r.n > since);
        const SEND = 24;
        const slice = fresh.slice(-SEND);
        return {
          total: tv.total,
          seq: tv.ringSeq,
          startedAt: tv.startedAt,
          lastAt: tv.lastAt,
          ageMs: tv.lastAt ? (Date.now() - tv.lastAt) : null,
          byLane: tv.byLane,
          bySource: tv.bySource,
          cells: Object.keys(tv.byCell).length,
          byCell: tv.byCell,
          flags: tv.flags,
          feed: slice,
          feedDropped: Math.max(0, fresh.length - slice.length),
          ringCap: 400,
        };
      }),
      // ⭐⭐ THE KNOBS. Every training / weight / saturation knob with its LIVE
      // value, its default, and whether a write could take effect at all.
      // The arrangement: every knob is surfaced in the teach view, and they are
      // set from there. ⛔ These were readable only from a shell on
      // the box, and there is no shell — so the values that govern how she
      // learns could not be READ, let alone turned. Static data plus an env
      // read: no measurement, nothing to slow down, safe at 10fps.
      knobs: _lap('knobs', () => {
        try { return require('../knob-registry.js').knobState(); }
        catch { return null; }
      }),
      // ⭐⭐ THE OPERATOR DEFAULTS — what this boot STARTED with, and what the
      // next one will. The requirement: settable TRAINING DEFAULTS.
      //
      // ⛔ THREE DIFFERENT THINGS, AND THEY MUST NEVER RENDER ALIKE:
      //   applied  — a stored default that governs this boot. The brain is NOT
      //              running code behaviour on these knobs.
      //   shadowed — stored, but the environment already spoke, so it is doing
      //              NOTHING. This is the reading that confuses people, because
      //              the value is saved and the panel shows something else.
      //   pending  — saved since this boot began, so it is in the file and not
      //              in this process. It needs a restart and nothing else.
      //
      // `applied`/`shadowed` come from the boot-time apply (which had to run
      // before any require, so it stashed its report); `stored` is re-read from
      // disk so a default saved a minute ago is visible immediately.
      // ⭐ A NAMED METHOD, NOT AN INLINE THUNK — the same correction this file
      // already took once. A thunk inside this 110-field object literal cannot be
      // exercised without constructing an entire brain, which is a poor property
      // for an instrument whose entire job is telling three states apart.
      knobDefaults: _lap('knobDefaults', () => this._knobDefaultsState()),
      letterRead: _lap('letterRead', () => {
        try {
          const cur = this.curriculum;
          if (!cur) return null;
          const last = cur._letterReadLast || null;
          const ord = cur._letterOrdinalLast || null;
          const health = (typeof cur._letterMatrixHealth === 'function')
            ? cur._letterMatrixHealth() : null;
          if (!last && !ord && !health) return null;
          return {
            last: last ? {
              letter: last.letter, dir: last.dir, reason: last.reason,
              answer: last.answer ?? null, ageMs: Date.now() - last.at,
            } : null,
            ordinal: ord ? {
              position: ord.position, reason: ord.reason,
              answer: ord.answer ?? null, ageMs: Date.now() - ord.at,
            } : null,
            matrix: health,
          };
        } catch { return null; }
      }),
      voice: _lap('voice', () => {
        try {
          const cc = this.cortexCluster;
          const wm = (this._lueRegions && this._lueRegions.word_motor) || null;
          const oracleHits = (cc && cc._oracleHits) | 0;
          const matrixHits = (cc && cc._matrixHits) | 0;
          const emissions = oracleHits + matrixHits;
          const matrixDrivenPct = emissions > 0
            ? Math.round((matrixHits / emissions) * 100) : null;
          const rej = cc && cc._lastEmitRejection;
          const everFired = wm ? (wm.everFired | 0) : null;
          // VOICELIE.1 — REFUSALS ARE EVIDENCE OF AN ATTEMPT.
          //
          // This verdict used to derive its status from `emissions` alone,
          // which counts only ACCEPTED words. A cluster reaching for a word
          // every tick and being refused every tick therefore published
          // "nothing has attempted an emission since boot" — while the record
          // of the most recent refusal was read four lines above and published
          // in the very same object. Measured live at `no-best-word`, age 20s.
          //
          // That is the SYNCEMPTY lesson running backwards: not health inferred
          // from a missing failure, but ABSENCE inferred from a missing
          // success. The two states it conflated call for opposite responses —
          // "no sample yet, wait" versus "she is trying and cannot", and only
          // the second is a problem. `unmeasured` is now reserved for the case
          // where there is genuinely neither a success nor a refusal on record.
          const attempts = (cc && cc._emitAttempts) | 0;
          const rejects = (cc && cc._emitRejects) | 0;
          const rejectsByReason = (cc && cc._emitRejectsByReason)
            ? Object.assign(Object.create(null), cc._emitRejectsByReason) : null;
          let status = 'unmeasured';
          let reason = 'no emission has been attempted since boot — neither an'
            + ' accepted word nor a refusal is on record. This is NOT a claim'
            + ' that she cannot speak, only that no sample exists';
          if (emissions === 0 && (rejects > 0 || rej)) {
            // Named for what it is. She IS reaching; the reach is being refused.
            status = 'attempting-refused';
            const top = rejectsByReason
              ? Object.entries(rejectsByReason).sort((a, b) => b[1] - a[1])[0] : null;
            const ageS = rej && rej.ts ? Math.round((Date.now() - rej.ts) / 1000) : null;
            reason = `${rejects || 'at least 1'} emission attempt(s) refused and`
              + ` ZERO accepted since boot — she is reaching for words and not`
              + ` clearing the gate.`
              + (top ? ` Dominant cause: ${top[0]} (${top[1]}×).` : '')
              + (rej ? ` Most recent: ${rej.reason || 'unknown'}` : '')
              + (ageS !== null ? ` ${ageS}s ago.` : '');
          }
          if (emissions > 0) {
            if (everFired > 0 && matrixDrivenPct >= 50) {
              status = 'matrix-driven';
              reason = `${matrixDrivenPct}% of ${emissions} emissions came from`
                + ` her own trained weights; ${everFired} word_motor buckets`
                + ' have fired';
            } else if (everFired > 0) {
              status = 'oracle-carried';
              reason = `only ${matrixDrivenPct}% of ${emissions} emissions are`
                + ` matrix-driven — the dictionary oracle is doing most of the`
                + ` talking (${everFired} buckets have fired)`;
            } else {
              status = 'oracle-only';
              reason = `${emissions} emissions with ZERO word_motor buckets`
                + ' fired since boot — every word came from the oracle, not'
                + ' from the emission band';
            }
          }
          // BUCKETPUB.1 — PUBLISH THE ONE FIELD THAT SETTLES "why no-best-word?".
          // `getTrainedCapability()` (js/brain/cluster.js:2470) already computes
          // `wordsBucketed` and `bucketSubjects` on every call and NOTHING
          // forwarded them, so the board could not answer the question two open
          // board items both hinge on:
          //   · GOTCHA.8 names this exact read as its discriminating test —
          //     `bucketSubjects === 1` means the unified array carries
          //     everything and the five per-subject `wordBucketWords_<subject>`
          //     reads contribute nothing.
          //   · EMITZERO.1 needs to tell "no candidate exists yet" (nothing
          //     bucketed) apart from "a winner was rejected by a floor".
          //     `emitDiagnostic.bestMean` reads 0 and `separability.cellSize`
          //     reads 0 — both consistent with an EMPTY bucket set, because
          //     `wordBucketCellSizeFor()` caches lazily and so reads 0 until
          //     something actually needs the geometry. `wordsBucketed` is what
          //     distinguishes them, and it was the one number not on screen.
          // ⚠ null, never 0, when the capability scan is unavailable — a zero
          // here would read as "nothing bucketed" and that is the very claim
          // this field exists to establish.
          const bucketCap = (cc && typeof cc.getTrainedCapability === 'function')
            ? (() => { try { return cc.getTrainedCapability(); } catch { return null; } })()
            : null;
          return {
            wordMotorSize: wm ? (wm.size | 0) : null,
            wordMotorEverFired: everFired,
            wordMotorPct: wm ? wm.pct : null,
            wordsBucketed: bucketCap && typeof bucketCap.wordsBucketed === 'number'
              ? bucketCap.wordsBucketed : null,
            bucketSubjects: bucketCap && typeof bucketCap.bucketSubjects === 'number'
              ? bucketCap.bucketSubjects : null,
            oracleHits,
            matrixHits,
            matrixDrivenPct,
            // VOICEFEEL — how the last spoken reply was DELIVERED, and why.
            // `emotion` / `intensity` / `speechAct` are what went to the voice
            // model; `drivers` are the state reads they came from (valence,
            // arousal excursion, fear, surprise, endocrine warmth …), so a
            // delivery that sounds wrong can be traced to the number that
            // chose it instead of argued about. `counts` is per
            // emotion/act since boot — a brain that only ever reads
            // `neutral/statement` has a dead driver, and this is where that
            // shows. Null until she has spoken once.
            lastFeel: this._lastVoiceFeel || null,
            feelCounts: this._voiceFeelCounts
              ? Object.assign(Object.create(null), this._voiceFeelCounts) : null,
            // GATEPURE — how many times the dictionary oracle was REFUSED
            // inside a gate probe. ⭐ This is the number that explains a pass-
            // rate drop: it is exactly how often the dictionary would have
            // answered for her on a test. A rising count beside falling
            // scores is the truth arriving, not a regression.
            oracleRefusedInGate: (cc && cc._oracleRefusedInGate) | 0,
            // ⭐ INNER-VOICE HELD — how many inner-voice ticks were skipped
            // because she provably had no word to emit, and whether the hold is
            // on right now. Published because the hold is a real behavioural
            // change to the teach loop and a change nobody can see is the thing
            // this file keeps being corrected for. `held: true` beside
            // `wordsBucketed: 0` is the CORRECT reading on a fresh walk; `held:
            // true` beside a non-zero bucket count would be a real defect.
            innerVoiceHeld: !!(this._innerVoiceMutedNoWords),
            innerVoiceHeldSkips: (this._innerVoiceMuteSkips || 0),
            // VOICELIE.1 — the DENOMINATOR. `emitRejection` below is a single
            // last-value: it can say what went wrong most recently but never
            // how often, and "one stray refusal" and "refused continuously for
            // forty minutes" are opposite situations that it renders
            // identically. These three answer how often, and by which cause.
            emitAttempts: attempts,
            emitRejects: rejects,
            emitRejectsByReason: rejectsByReason,
            emitRejection: rej
              ? {
                  reason: rej.reason || 'unknown',
                  ageMs: Math.max(0, Date.now() - (rej.ts || Date.now())),
                }
              : null,
            // WORDSALAD.3 — the inquisitive drive, as a measurable event rather
            // than a claim. `gaps` counts the moments she reached for a word and
            // could not hold it above the signal floor; `asks` counts how many
            // of those turned into a real emitted question instead of silence.
            // A large gap count with zero asks means the interrogative weights
            // are not trained yet — which is a training fact worth seeing, not a
            // bug to hide. Gate and probe lanes never ask by design, so this
            // counts conversation only.
            // OWNWORDS.2 — how much of her speech is actually HERS.
            // ⛔ FIELD MEANING CORRECTED 2026-09-02: `retrieved` used to be
            // described as counting dictionary-cosine retrieval "only legal on
            // an untrained cortex now". There is no cortex where it is legal —
            // the retrieval lane was deleted for EVERY brain in every state on
            // 2026-09-01. The counter is kept deliberately as a permanent-zero
            // REGRESSION DETECTOR: any value other than 0 means a retrieval path
            // has come back, and it is visible instead of silent.
            // `honestSilence` counts the times her matrix produced nothing and
            // she was allowed to say nothing — the number that used to be hidden
            // because something else spoke in exactly those moments.
            words: {
              retrieved: (() => { try { return (this.cortexCluster?.innerVoice?.languageCortex?._dictRetrievalCount) | 0; } catch { return 0; } })(),
              honestSilence: (() => { try { return (this.cortexCluster?.innerVoice?.languageCortex?._honestSilenceCount) | 0; } catch { return 0; } })(),
            },
            curiosity: {
              gaps: (cc && cc._curiosityGapCount) | 0,
              asks: (cc && cc._curiosityAskCount) | 0,
              lastAsk: (cc && cc._lastCuriosityAsk)
                ? {
                    word: cc._lastCuriosityAsk.word,
                    text: String(cc._lastCuriosityAsk.text || '').slice(0, 120),
                    ageMs: Math.max(0, Date.now() - (cc._lastCuriosityAsk.ts || Date.now())),
                  }
                : null,
            },
            verdict: { status, reason },
          };
        } catch (err) { return { error: err.message }; }
      }),
      // #112.9d — student-battery progress (i/N) so the dashboard shows the
      // K-STUDENT battery advancing (question i of N + label) instead of a
      // silent stall. Set per-question in _runStudentBattery (curriculum.js),
      // cleared to null on battery finish.
      batteryProgress: (this.cortexCluster && this.cortexCluster._batteryProgress) || null,
      // Failed-emission diagnostic — surfaces `cortexCluster._lastEmitRejection`
      // (set by emitWordDirect when bestMean falls below the adaptive
      // signal floor OR no candidate word emerged) so the dashboard
      // can show WHY the brain went silent instead of leaving the chat
      // path return blank with no traceable cause. Pairs with the
      // adaptive-floor + EMA telemetry the same emit path tracks.
      emitDiagnostic: (this.cortexCluster && this.cortexCluster._lastEmitRejection)
        ? {
            reason: this.cortexCluster._lastEmitRejection.reason || 'unknown',
            bestMean: this.cortexCluster._lastEmitRejection.bestMean || 0,
            floor: this.cortexCluster._lastEmitRejection.floor || 0,
            ema: this.cortexCluster._lastEmitRejection.ema || 0,
            ts: this.cortexCluster._lastEmitRejection.ts || 0,
            ageMs: Math.max(0, Date.now() - (this.cortexCluster._lastEmitRejection.ts || Date.now())),
            signalEMA: this.cortexCluster._emitSignalEMA || 0,
            signalFloor: this.cortexCluster._emitSignalFloor || 0,
            sampleCount: this.cortexCluster._emitSignalSampleCount || 0,
          }
        : null,
      // Live brain-event stream — plasticity fires, curriculum phases,
      // drug events, template classifications, everything the cortex
      // is DOING in the current window. Each entry carries
      // {seq, ts, type, region, label, detail}. Dashboard filters to
      // events newer than `_brainEventTTL` for popup rendering. The
      // seq field lets the dashboard dedupe across poll intervals.
      brainEvents: _lap('brainEvents', () => this._recentBrainEvents()),
      // ⭐⭐ THE POP-UP LINE IS HERS, COMPOSED, NOT WRITTEN. The operator
      // requirement is that these lines come out of her equations rather than
      // being written anywhere. What stood before: the page built every sentence
      // from three tables in `js/ui/mind-moments.js` — 72 authored shapes, and 61
      // of them fixed strings with nothing of hers in them, the feelings rotating
      // through 2-3 variants by a counter. That is a bolt-on wearing her voice.
      // Now the SERVER composes the line through the same speech path every
      // sentence of hers goes through, seeded by what the moment is about, and
      // the page only shows it. No sentence shape exists to fall back to: when
      // she composes nothing there is no pop-up, which is the honest silence she
      // already gives everywhere else she speaks.
      mindMoment: this._mindMoment || null,
      // ⭐ WHY THERE IS NO POP-UP — the one number that separates "she composed
      // nothing" from "the lane is broken", and it was MISSING when it was
      // needed. Measured 2026-11-28: a real browser showed 0 pop-ups in 150 s
      // with the notification layer present and `mindMoment` published but
      // 17.7 minutes stale, and from outside the process those three facts
      // cannot be told apart from a dead lane. Answering it took reading the
      // producers in source. `shown` / `silent` answers it in one read:
      // silence climbing means she is composing nothing (correct for a brain
      // that has passed no cells — motor unstable), both flat means no
      // candidate ever arrives, and shown climbing means the lane works and
      // the page is at fault. `candidateAgeMs` is how long since any event
      // carried a word of hers at all, which is the third distinct cause.
      //
      // ⚠ INSTRUMENT ONLY — published counters already kept in memory.
      momentStats: {
        shown: (this._momentStats && this._momentStats.shown) | 0,
        silent: (this._momentStats && this._momentStats.silent) | 0,
        lastAt: this._lastMomentAt || null,
        lastAgeMs: this._lastMomentAt ? (Date.now() - this._lastMomentAt) : null,
        candidateWord: (this._momentCandidate && this._momentCandidate.word) || null,
        candidateAgeMs: this._momentCandidateAt ? (Date.now() - this._momentCandidateAt) : null,
      },
      // ⭐ HOW OFTEN THE EPISODE WRITE WENT AHEAD WITHOUT A SALIENCE TERM.
      // The priced refusal means the synchronous transition-surprise call is
      // never made from the episode path, and the counter below is the only
      // trace it leaves — noted as owed on 2026-11-28 when "0 refusals" was
      // being watched for as though it were a failure, while the fix had made
      // that line unreachable by construction. Unmeasured is a real state of
      // her memory, not an error: it is what her whole walk history already
      // encoded. From outside the process it was invisible.
      surpriseUnmeasured: this._surpriseUnmeasured | 0,
      // Current training-subject snapshot for the dashboard "Current
      // Training" card. Null fields when no cell is active. Sourced
      // from the curriculum's per-cell + per-subject counters so the
      // dashboard's subject/grade/progress display and the curriculum
      // teach path can never drift out of sync — ONE cortex, ONE
      // curriculum object, ONE dashboard read.
      // ⛔⛔ `corpusCleaning` IS MERGED IN HERE, AND THE FIRST CUT PUBLISHED IT
      // UNDER `state.ownArt` BY ACCIDENT — defect shape #1, producer/consumer
      // path mismatch, committed inside the very batch that fixed an instrument
      // nobody read. **`docs/ADMIN-CONTROLS.md` already records this exact
      // mistake being made once before in this exact file** (`state.readback`
      // against `state.profiling.readback`), with the same cause: I read the
      // surrounding comments, which talk about `this.curriculum._relUse`, and
      // inferred the parent instead of checking which object encloses the
      // assignment. **The enclosing function decides the path, not the
      // indentation or the neighbours.**
      //
      // ⚠ It was live and correct in VALUE for a whole boot while the dashboard
      // row read `undefined` and rendered its own "no cell loaded yet" empty
      // state — a filter's audit trail, invisible again, one commit after being
      // published to fix exactly that. **Caught by reading the LIVE payload
      // after the press instead of trusting the write.**
      //
      // Merged rather than moved into `getCurriculumStatus()`: that method lives
      // in `js/brain/curriculum.js`, which is ALSO browser-bundled, so a
      // server-only `require('fs')`-backed module cannot be reached from it.
      // This file is server-side and is the correct seam.
      //
      // What each term answers:
      //   seen        sentences the reader split out of the corpus files
      //   cleaned     markup stripped, sentence kept
      //   dropped     mostly-notation, discarded (the LaTeX/wiki lane)
      //   apparatus   NOT PROSE AT ALL — index rows, web addresses, licence
      //               footers, bibliographies, errata, catalogue tables
      //   credited    apparatus cut out of real prose that was then KEPT — a
      //               photo credit, or a fused page-reference marker repaired
      //   apparatusByClass  which of the thirteen kinds, so the count points at
      //               the source that needs fixing rather than at a pile
      curriculum: _lap('curriculum', () => {
        const base = (this.curriculum && typeof this.curriculum.getCurriculumStatus === 'function')
          ? this.curriculum.getCurriculumStatus()
          : null;
        if (!base || typeof base !== 'object') return base;
        let corpusCleaning = null;
        try {
          const s = require('../life-curriculum.js').cleaningStats;
          if (s && s.seen) {
            corpusCleaning = {
              seen: s.seen | 0,
              cleaned: s.cleaned | 0,
              dropped: s.dropped | 0,
              apparatus: s.apparatus | 0,
              credited: s.credited | 0,
              // ⚠ THE DENOMINATOR IS SENTENCES READ, NOT SENTENCES IN THE
              // CORPUS, and the first version of this comment said "the share of
              // the corpus" — which is wrong and the live payload proved it.
              // `academicStorySentences` and `academicStoryExperiences` both
              // split the same stories, so a cell consulted by both is counted
              // TWICE: the box read `indexref 218` against 112 distinct rows on
              // disk, almost exactly double. **A rate of work done, not a
              // property of the corpus** — quote the on-disk measurement for
              // the latter.
              apparatusPct: s.seen ? Number((100 * s.apparatus / s.seen).toFixed(3)) : null,
              apparatusByClass: s.apparatusByClass || null,
            };
          }
        } catch { corpusCleaning = null; }
        // Absent, never zero: a zero would claim the corpus was measured and
        // found clean when in fact no cell has been loaded yet this boot.
        return { ...base, corpusCleaning };
      }),
      // ⭐⭐ THE FINALIZATION SEQUENCE — see `_finalizationSteps()` above for the
      // rule it exists to enforce: "has not run" and "cannot run" must not look
      // alike. Derived from state that already exists, so there is one producer
      // and nothing new to drift.
      finalization: _lap('finalization', () => this._finalizationSteps()),
      // ⭐ THE LAST EXAM BATTERY — the authored-vs-derived split that decides
      // whether a grade can open at all, published because it is the
      // highest-risk change riding this press and nothing could see it.
      // ⛔ Counts only, never question text: the exam is HELD OUT, so its
      // contents must not travel onto a surface a reader can reach.
      lastBattery: _lap('lastBattery', () => ((this.cortexCluster && this.cortexCluster.lastBattery)
        ? this.cortexCluster.lastBattery : null)),
      // ⭐ THE GATE READINGS — the probe lane's live position and each cell's
      // numbers. A cell passes on learning completion, so every probe is
      // advisory and its result used to land in one log line; while it ran the
      // Current Training card read `idle`. `probe` names which probe is running,
      // item i of n, and how long that probe kind has held; `cells` is the last
      // few cells' comprehension / vocab / sentence / production / battery /
      // verdict rows, newest first. Counts only — the exam is held out.
      gateReadings: _lap('gateReadings', () => {
        const cl = this.cortexCluster;
        if (!cl) return null;
        const now = Date.now();
        const p = cl._gateProbe;
        const probe = (p && typeof p === 'object') ? {
          kind: p.kind, i: p.i | 0, n: p.n | 0, cell: p.cell || null,
          heldMs: Math.max(0, now - (p.startedAt || now)),
          sinceMs: Math.max(0, now - (p.at || now)),
        } : null;
        const all = (cl._gateReadings && typeof cl._gateReadings === 'object') ? cl._gateReadings : {};
        const cells = Object.values(all)
          .filter(r => r && typeof r === 'object' && r.cell)
          .sort((a, b) => (b.at | 0) - (a.at | 0))
          .slice(0, 12)
          .map(r => ({ ...r, ageMs: Math.max(0, now - (r.at || now)) }));
        return { probe, cells, kept: Object.keys(all).length };
      }),
      // ⭐ THE BACKGROUND EMISSION LANES, TIMED SEPARATELY AT LAST.
      //
      // The inner voice and the dream sentence run the same generation path the
      // chat reply does, and until now their seconds were either billed to the
      // chat reply (which made a working guard look broken) or, after that was
      // stopped, not billed at all. Neither is a measurement.
      //
      // ⚠ PUBLISHED AS THE SLOWEST STAGE PER LANE, NOT A LOG. A lane keeps its
      // worst stage and its most recent one and nothing else, so this cannot
      // grow with traffic — the failure mode that has already retired two panels
      // on this project.
      //
      // ⚠ An ABSENT lane means it has not emitted since boot, which is a real
      // answer during a walk: the inner voice is held while she has no word she
      // can say, so nothing to report is the correct reading, not a broken one.
      laneLaps: _lap('laneLaps', () => {
        const L = this._laneLaps;
        if (!L || typeof L !== 'object') return null;
        const out = {};
        for (const [lane, v] of Object.entries(L)) {
          if (!v) continue;
          out[lane] = {
            slowestStage: v.maxStage || null,
            slowestMs: v.maxMs || 0,
            lastStage: v.lastStage || null,
            lastMs: v.lastMs === undefined ? null : v.lastMs,
            inFlight: v.stage || null,
            inFlightForMs: v.stage && v.at ? (Date.now() - v.at) : null,
          };
        }
        return Object.keys(out).length ? out : null;
      }),
      // ⛔⛔ THE THROTTLE BAND HAD NO ALARM, AND SHE SAT IN IT FOR 19.5 HOURS.
      //
      // Below `MemoryHigh` she runs. Above `MemoryMax` she is OOM-killed ALONE
      // and `Restart=always` revives her in seconds. **Between the two, nothing
      // kills her, nothing recovers her, and no event fires** — the kernel simply
      // applies reclaim pressure until she crawls. The only reason the 19.5-hour
      // stall was ever noticed is that a human pasted `/ctl/status` into a chat.
      //
      // ⭐ THE KERNEL ALREADY PUBLISHES THE SIGNAL AND NOTHING READ IT.
      // `memory.pressure` is PSI: the share of wall-clock time this cgroup spent
      // stalled on memory. `some avg60` climbing is the throttle, and it is
      // distinguishable from a busy-but-healthy brain in a way that RSS is not —
      // a big brain sitting comfortably under its limit reads ~0 here, while a
      // brain being reclaimed against reads high no matter how large it is.
      // `memory.events.high` counts throttle entries and only ever climbs, so a
      // non-zero value is proof it has happened at least once this boot.
      //
      // ⚠ CACHED FOR 5s. These are tiny virtual files, but the state block is
      // broadcast far more often than the numbers move, and an instrument that
      // costs a syscall storm to read is an instrument someone eventually turns
      // off.
      //
      // ⚠ NULL ON A HOST WITH NO CGROUP (local Windows/macOS dev) — that is
      // "not applicable", not "healthy", and the field says so by being absent
      // rather than by reporting a comfortable zero.
      cgroupMemory: _lap('cgroupMemory', () => {
        try {
          const now = Date.now();
          if (this._cgMemCache && (now - this._cgMemCache.at) < 5000) return this._cgMemCache.v;
          const readNum = (p) => {
            try {
              const raw = fs.readFileSync(p, 'utf8').trim();
              if (!raw || raw === 'max') return null;
              const n = Number(raw);
              return Number.isFinite(n) && n > 0 ? n : null;
            } catch { return null; }
          };
          // ⛔⛔ `/sys/fs/cgroup/memory.current` IS THE ROOT CGROUP, AND THE ROOT
          // CGROUP HAS NO SUCH FILE. The first cut of this read those paths
          // directly, shipped, and returned `null` on a Linux box that plainly
          // has cgroups — caught by the live read minutes after the press. In
          // cgroup v2 the root has no `memory.current`/`memory.max` at all, so
          // the reader looked like a clean "not applicable" while being simply
          // pointed at the wrong directory. **A null that means "wrong path"
          // and a null that means "no cgroup" are the same value**, which is
          // exactly the ambiguity this instrument was built to remove.
          //
          // ⭐ `/proc/self/cgroup` is the authority and needs no guessing. On v2
          // it is a single `0::/system.slice/unity-brain.service` line, and the
          // real directory is that suffix under the mount point. This resolves
          // correctly whatever the slice is named and whether or not a cgroup
          // namespace is in play, instead of hardcoding a unit name the way the
          // control process does.
          const base = (() => {
            try {
              for (const line of fs.readFileSync('/proc/self/cgroup', 'utf8').split('\n')) {
                const m = /^0::(.*)$/.exec(line.trim());          // cgroup v2
                if (m) return `/sys/fs/cgroup${m[1] === '/' ? '' : m[1]}`;
              }
              return '/sys/fs/cgroup';
            } catch { return '/sys/fs/cgroup'; }
          })();
          const cur = readNum(`${base}/memory.current`);
          if (cur === null) { this._cgMemCache = { at: now, v: null }; return null; }
          const high = readNum(`${base}/memory.high`);
          const max = readNum(`${base}/memory.max`);
          let some60 = null, full60 = null;
          try {
            for (const line of fs.readFileSync(`${base}/memory.pressure`, 'utf8').split('\n')) {
              const m = /^(some|full)\s+.*avg60=([0-9.]+)/.exec(line.trim());
              if (m) { if (m[1] === 'some') some60 = Number(m[2]); else full60 = Number(m[2]); }
            }
          } catch { /* PSI absent on some kernels — the counters below still answer */ }
          let evHigh = null;
          try {
            const m = /^high\s+(\d+)/m.exec(fs.readFileSync(`${base}/memory.events`, 'utf8'));
            if (m) evHigh = Number(m[1]);
          } catch { /* events file absent — leave null rather than report zero */ }
          const MB = (b) => (b === null ? null : Math.round(b / 1048576));
          // ⛔ THE VERDICT NAMES THE BAND, because a number alone does not tell a
          // reader whether to wait or to act, and this instrument exists because
          // waiting was the wrong answer for 19.5 hours.
          let band = 'below-high';
          if (max !== null && cur >= max * 0.98) band = 'AT-MAX-ABOUT-TO-BE-OOM-KILLED';
          else if (high !== null && cur >= high) band = 'THROTTLED-IN-THE-BAND';
          const v = {
            currentMB: MB(cur), highMB: MB(high), maxMB: MB(max),
            pressureSome60: some60, pressureFull60: full60,
            throttleEvents: evHigh,
            band,
            // A reader should not have to know what PSI is to act on this.
            human: band === 'AT-MAX-ABOUT-TO-BE-OOM-KILLED'
              ? 'at the hard cap — the kernel is about to OOM-kill the brain alone; systemd will restart it'
              : band === 'THROTTLED-IN-THE-BAND'
                ? 'ABOVE MemoryHigh — the kernel is reclaiming against her and nothing will recover this on its own. Nothing kills her here and nothing revives her; this band is where she once sat for 19.5 hours. Restart, or raise the limit.'
                : (some60 !== null && some60 > 10)
                  ? 'under the soft limit, but memory pressure is real — worth watching before it becomes the band above'
                  : 'under the soft limit, no memory stall',
          };
          this._cgMemCache = { at: now, v };
          return v;
        } catch { return null; }
      }),
      // ⭐ HER HANDWRITING — how many of the 26 letters she has actually looked
      // at, traced and banked. ⚠ A drawing with NO WORDS on it is correct
      // behaviour when this is low, not a rendering failure, and a reader needs
      // this number to tell those two apart. A fresh walk wipes the visual
      // store, so it starts at 0 every walk by design.
      // ✍ WRITING PRACTICE — the trained skill on top of the letterforms.
      //
      // ⚠ `letterShapes` below says how many shapes she HAS; this says whether
      // she is getting better at using them. The two were conflated in the live
      // complaint — all 94 shapes banked and still *"not writing her letters and
      // words"* — because having a trace and having a hand are different things
      // and only one of them had a number.
      //
      // ⚠ `null` before the first session is honest: the ladder is queued at cell
      // entry and drains on the walk lane, so nothing to report early in a boot
      // is the expected reading, not a fault.
      writingPractice: _lap('writingPractice', () => (this._writePracticeStats || null)),
      // ⛔ WHAT SHE IS COPYING. Until 2026-10-29 the answer was a 5x7 bitmap
      // table in this repo whose lowercase 'r' had three lit pixels, and no
      // field anywhere said so — the operator found it by looking at her
      // writing. `ready:false` means NO real typeface parsed on this machine and
      // she is learning NO letter shapes this boot (by design — never a silent
      // bitmap). `source` names the font her hand is learning from.
      letterformSource: _lap('letterformSource', () => (this._letterformStatus || null)),
      letterShapes: _lap('letterShapes', () => {
        try {
          if (typeof this.hasLetterShape !== 'function') return null;
          // ⭐ THE WHOLE KEYBOARD, COUNTED EXACTLY. This looped `a`..`z` and reported
          // `of: 26`, so the panel would have gone green on the alphabet while every
          // digit, every mark and every capital sat unbanked — a full bar over a third
          // of the job. The font now holds all 94 printable keys, so the count covers
          // all 94, and `exact` refuses the sibling-case fallback so 26 lowercase
          // traces cannot report as 52 letterforms.
          const learned = [];
          for (let cc = 33; cc <= 126; cc++) {
            const ch = String.fromCharCode(cc);
            if (this.hasLetterShape(ch, true)) learned.push(ch);
          }
          const _isL = (c) => /[A-Za-z]/.test(c), _isD = (c) => /[0-9]/.test(c);
          return {
            learned: learned.length, of: 94, letters: learned.join(''),
            lettersLearned: learned.filter(_isL).length, lettersOf: 52,
            digitsLearned: learned.filter(_isD).length, digitsOf: 10,
            marksLearned: learned.filter((c) => !_isL(c) && !_isD(c)).length, marksOf: 32,
            // 2026-10-29 — `learned 94/94` cannot say whether this boot RE-TRACED
            // the alphabet (208s) or reused traces banked from the same typeface.
            // `traced` + `reused` split that; on the first boot after the real
            // letterform change `traced` MUST be 94 and `reused` 0, because every
            // bitmap-era entry carries no source tag and has to be overwritten.
            traced: this._letterShapesTraced | 0,
            reused: this._letterShapesReused | 0,
          };
        } catch { return null; }
      }),
      // ⛔⛔ THE WIRING AUDIT, PUBLISHED — and it was NOT, which is the exact
      // producer/consumer split this project keeps paying for. The audit runs
      // at construction and writes `cluster.wiringAudit`, and nothing carried it
      // anywhere a reader could see it: the teach viewer's panel would have read
      // "no audit published" forever while the audit was running fine.
      //
      // Bounded by construction — 16 projections, a handful of numbers each —
      // and it never changes after boot, so publishing it every broadcast costs
      // a reference copy rather than a computation.
      wiringAudit: _lap('wiringAudit', () => ((this.cortexCluster && this.cortexCluster.wiringAudit)
        ? this.cortexCluster.wiringAudit : null)),
      // END OF SCHOOL — the graduation record. Null until she finishes; after that it
      // is the one field that answers "did she actually finish, and how?"
      // without reading a log ring that spans ~45 seconds. `merit` vs
      // `forceAdvanced` vs `held` is the whole point of it: a walk that ends is
      // not the same as a walk that passed, and `passedCells.length` cannot tell
      // those apart. `deferredLanes` sits beside it because the two questions
      // arrive together — the lanes she runs on after graduation are driven by a
      // poller that only exists off the walk, and it should be visible.
      graduation: _lap('graduation', () => ((this.cortexCluster && this.cortexCluster.graduation
        && typeof this.cortexCluster.graduation === 'object')
        ? this.cortexCluster.graduation : null)),
      deferredLanes: _lap('deferredLanes', () => {
        // ⛔ `null` for a queue that does not exist, `0` for one that is empty.
        // These published the same `0` until 2026-10-29, which let the preview
        // queue be ABSENT for whole boots — it had no boot-time init — while
        // this block read "mindsEye: 0, nothing queued" and her practice lanes
        // silently never ran. Null-as-zero, the first shape on the
        // instruments-that-lie page. ⚠ Two pages DO render this block
        // (dashboard.html + teachview.html, the deferred-lanes row); both read
        // `q.x || 0` so a null sums as zero, and both now print the word
        // "absent" for a null so the reader can tell the two apart — the first
        // draft of this comment said nothing rendered it, which was wrong.
        const q = (a) => (Array.isArray(a) ? a.length : null);
        const st = (this.curriculum && this.curriculum._deferredDrainStats) || {};
        return {
          // The driver only runs off the walk; while the walk owns the substrate
          // these numbers stay still and that is correct, not a stall.
          drivenOffWalk: !this._curriculumInProgress,
          queued: {
            chatPairs: q(this._chatPairTeachQueue),
            chatJobs: q(this._chatTeachJobQueue),
            mindsEye: q(this._mindsEyePreviewQueue),
            salience: q(this._salienceQueue),
          },
          drainedItems: st.items || 0,
          drainedPasses: st.passes || 0,
          lastDrainAgeMs: st.lastAt ? (Date.now() - st.lastAt) : null,
        };
      }),
      // Audit A.1 — P6.6 compositional-emergence telemetry surfaced.
      // Was previously write-only inside cluster/telemetry.js. Reports
      // verbatim/novel/partial classification rates + max-novelty
      // sample + firstNovelMsAfterBoot. Dashboard panel reads this.
      compositionalEmergence: _lap('compositional', () => ((this.cortexCluster && typeof this.cortexCluster.getCompositionalStats === 'function')
        ? (() => { try { return this.cortexCluster.getCompositionalStats(); } catch (err) { return { error: err.message }; } })()
        : null)),
      // Audit A.2 — P6.7 word-creation tip-of-tongue candidates. Top-10
      // by frequency, minCount=3. Dashboard renders a panel showing the
      // emergent compounds the rejection-loop is observing.
      wordCreationCandidates: _lap('wordCreation', () => ((this.cortexCluster && typeof this.cortexCluster.getWordCreationCandidates === 'function')
        ? (() => { try { return this.cortexCluster.getWordCreationCandidates({ limit: 10, minCount: 3 }); } catch (err) { return { error: err.message }; } })()
        : null)),
      // Audit A.3 — P6.3 chat-time deep Hebbian counters. turns +
      // totalPairs + lastTs + errors (post-A.4 the silent-swallow
      // catch increments these counters instead of dropping the error).
      chatTimeHebbianStats: this._chatTimeHebbianStats
        ? {
            turns: this._chatTimeHebbianStats.turns || 0,
            totalPairs: this._chatTimeHebbianStats.totalPairs || 0,
            lastTs: this._chatTimeHebbianStats.lastTs || 0,
            errors: this._chatTimeHebbianStats.errors || 0,
            lastError: this._chatTimeHebbianStats.lastError || null,
            skippedCollapsed: this._chatTimeHebbianStats.skippedCollapsed || 0, // BC.7 — binds skipped while collapsed
          }
        : { turns: 0, totalPairs: 0, lastTs: 0, errors: 0, lastError: null, skippedCollapsed: 0 },
      // Donor neuron-compute LEADERBOARD — top contributors by cumulative
      // Gneuron-seconds, with display names. Persists in saveWeights, resets on
      // a fresh walk. Dashboard + public dashboard + compute.html render it; a
      // donor finds their own row by their persistent donorId.
      leaderboard: _lap('leaderboard', () => {
        try {
          const lb = this._neuronLeaderboard || {};
          // Collapse to canonical identity before rendering: every donor sharing a
          // name folds into ONE row (id = name:<lower>, neurons summed) so 4 people
          // typing "Bob" show as a single "Bob"; unnamed donors stay per-device anon
          // rows keyed by donorId. Defends the public output even if in-memory state
          // still holds pre-fix duplicate rows (a row's own donorId is the lookup id
          // a client uses for its "(you)" highlight, so anon rows keep it).
          const merged = new Map();
          for (const [id, e] of Object.entries(lb)) {
            if (!e || typeof e !== 'object') continue;
            const name = e.name || null;
            const key = name ? ('name:' + String(name).toLowerCase()) : id;
            const cur = merged.get(key) || { id: key, name, neurons: 0, lastSeen: 0 };
            cur.neurons += e.neurons || 0;
            cur.lastSeen = Math.max(cur.lastSeen, e.lastSeen || 0);
            if (name && !cur.name) cur.name = name;
            merged.set(key, cur);
          }
          const rows = Array.from(merged.values());
          rows.sort((a, b) => b.neurons - a.neurons);
          const total = rows.reduce((s, r) => s + r.neurons, 0);
          return { top: rows.slice(0, 20), totalContributors: rows.length, totalNeurons: total };
        } catch (err) { return { top: [], totalContributors: 0, totalNeurons: 0, error: err.message }; }
      }),
      // BC.12 — basin-collapse telemetry. Surfaces the signals behind the
      // single-word mode-collapse so recovery is visible without hand-
      // diffing /ws polls: sem→motor saturation, dominant-word share of
      // recent emissions, GW broadcast diversity. Computed once per state
      // broadcast (not per tick) so the checkSemMotorHealth sample is cheap.
      basinHealth: _lap('basinHealth', () => {
        try {
          const cc = this.cortexCluster;
          if (!cc) return null;
          const out = { saturated: null, semMotorMeanCos: null, semMotorRatio: null, dominantWord: null, dominantShare: null, gwUniqueRatio: null };
          if (typeof cc.checkSemMotorHealth === 'function') {
            const h = cc.checkSemMotorHealth();
            out.saturated = !!h.saturated;
            out.semMotorMeanCos = (typeof h.meanCos === 'number') ? +h.meanCos.toFixed(3) : null;
            out.semMotorRatio = (typeof h.ratio === 'number') ? +h.ratio.toFixed(2) : null;
          }
          if (Array.isArray(cc._metaRegister) && cc._metaRegister.length > 0) {
            const counts = new Map();
            for (const e of cc._metaRegister) { if (e && e.word) counts.set(e.word, (counts.get(e.word) || 0) + 1); }
            let topW = null, topN = 0;
            for (const [w, n] of counts) { if (n > topN) { topN = n; topW = w; } }
            out.dominantWord = topW;
            out.dominantShare = +(topN / cc._metaRegister.length).toFixed(2);
          }
          const gw = cc._globalWorkspace || this._globalWorkspace || (this.brain && this.brain._globalWorkspace);
          if (gw && typeof gw.getHistory === 'function') {
            const hist = gw.getHistory();
            if (Array.isArray(hist) && hist.length > 0) {
              const labels = new Set(hist.map(h => h && h.label));
              out.gwUniqueRatio = +(labels.size / hist.length).toFixed(2);
            }
          }
          return out;
        } catch (err) { return { error: err.message }; }
      }),
      // Audit A.3 — P6.4 dream-recombination consolidation counters.
      // Per audit E.4 the curriculum-side _dreamRecombinationStats also
      // exposes a `consolidatedSamples` ring (cap 20) for operator audit.
      dreamRecombinationStats: (this.curriculum && this.curriculum._dreamRecombinationStats)
        ? {
            totalDreamed: this.curriculum._dreamRecombinationStats.totalDreamed || 0,
            novelConsolidated: this.curriculum._dreamRecombinationStats.novelConsolidated || 0,
            lastTs: this.curriculum._dreamRecombinationStats.lastTs || 0,
            consolidatedSamples: Array.isArray(this.curriculum._dreamRecombinationStats.consolidatedSamples)
              ? this.curriculum._dreamRecombinationStats.consolidatedSamples.slice(-20)
              : [],
          }
        : { totalDreamed: 0, novelConsolidated: 0, lastTs: 0, consolidatedSamples: [] },
      // PR.1-PR.4 — application profiling block. Hardware + network + throughput
      // (the brain's system-resource usage) AND per-client connection health
      // (client↔brain). Bounded payload: aggregates + a capped client list.
      profiling: this._getProfilingState(),
      // Community-compute + auto-scale telemetry for the admin panel. The panel
      // reads payload.community.*; without this key in the PERIODIC broadcast it
      // showed 0 donors / 0 VRAM / 0 replicas between /autoscale POSTs. Same data
      // the GET /autoscale route returns (now a shared method).
      community: this._getCommunityState(),
      // SEED CRYSTAL — the hemispheres, the central phase, the contest. `measured`
      // is false (with the reason) until a donor counts both halves; nothing in
      // it is a zero standing in for a reading.
      crystal: (typeof this._crystalState === 'function') ? this._crystalState() : null,
      psiLeftRightSource: this.psiLeftRightSource || 'legacy',
      psiCrystalTerm: (typeof this.psiCrystalTerm === 'number') ? Number(this.psiCrystalTerm.toFixed(4)) : null,
      // LESSON PACING — the in-flight window sized to the link, and what it read
      // it from. `window` 4 with `svcMs` null means no measurement yet.
      lessonPacing: {
        window: this._lessonWindowNow || null,
        latFloorMs: Array.isArray(this._lessonLatRing) && this._lessonLatRing.length ? Math.min(...this._lessonLatRing) : null,
        svcMs: this._lessonSvcEmaMs ? Number(this._lessonSvcEmaMs.toFixed(2)) : null,
        sent: this._lessonsSent || 0, acks: this._lessonAcks || 0, ackLost: this._lessonAckLost || 0,
        slotWaits: this._lessonSlotWaits || 0, slotWaitMs: this._lessonSlotWaitMs || 0,
        // Lessons from separate calls gathered into one frame: frames sent, and
        // how many calls they carried (calls ÷ sends = merge factor).
        mergedSends: this._lessonMergedSends || 0, mergedCalls: this._lessonMergedCalls || 0,
        pinned: Number(process.env.DREAM_LESSON_INFLIGHT) > 0,
      },
      // LESSON COST — per GPU: card time per lesson and each step's share,
      // measured on sampled lessons (donor 0.3.47+). Null until one reports.
      lessonCost: this._lessonCost || null,
      // SCALE-UP — a size step the pool has held, waiting for the operator
      // (it wipes and fresh-walks her). null = nothing on offer.
      scaleUp: this._scaleUpOffer ? { ...this._scaleUpOffer, runningNeurons: this.CLUSTER_SIZES ? Object.values(this.CLUSTER_SIZES).reduce((s, n) => s + n, 0) : null } : null,
      // MULTI-CARD — the intra matrix's slices, and the published weights.
      slices: Array.isArray(this._intraSlices) ? this._intraSlices.map((s) => { const c = this.clients && this.clients.get ? this.clients.get(s.ws) : null; return { card: (c && (c.gpuName || c.id)) || null, rowStart: s.a, rowEnd: s.b, live: !!(s.ws && s.ws.readyState === 1) }; }) : null,
      weightsSnapshot: this._weightsSnapshot ? { tag: this._weightsSnapshot.tag, blocks: this._weightsSnapshot.blocks.length, at: this._weightsSnapshotAt || null } : null,
      // POOL — who owns what, who was late, and whether the tunnel is crossing.
      // Every field is a count or a name, never a flag: "the pool is on" is
      // not a fact, "cortex is on card X and 3 pairs crossed last cycle" is.
      pool: (() => {
        try {
          const owner = this._clusterOwner instanceof Map ? this._clusterOwner : null;
          const owners = {};
          const cards = new Set();
          if (owner) {
            for (const [cl, ws] of owner) {
              const c = this.clients && this.clients.get ? this.clients.get(ws) : null;
              const label = (c && (c.gpuName || c.id)) || 'donor';
              owners[cl] = label; cards.add(label);
            }
          }
          const T = this._tunnel || null;
          return {
            cards: cards.size,
            owners,
            unplaced: Array.isArray(this._poolUnplaced) ? this._poolUnplaced : [],
            movedLast: Array.isArray(this._poolMovedLast) ? this._poolMovedLast : [],
            lateOwners: Array.isArray(this._poolLateOwners) ? this._poolLateOwners : [],
            lateBatches: this._poolLateCount | 0,
            tunnel: T ? {
              enabled: T.enabled, cadenceTicks: T.cadenceTicks, buckets: T.buckets, gain: T.gain, maxRttMs: T.maxRttMs,
              cycles: T.cycles, pairsChecked: T.pairsChecked, pairsFired: T.pairsFired,
              skippedRtt: T.skippedRtt, skippedNoRegion: T.skippedNoRegion, readFails: T.readFails, writeFails: T.writeFails,
              lastAgreementMax: T.lastAgreementMax, lastFiredPairs: T.lastFiredPairs, lastCycleMs: T.lastCycleMs,
              lastAgeMs: T.lastAt ? (Date.now() - T.lastAt) : null, lastErr: T.lastErr || null,
            } : null,
          };
        } catch { return null; }
      })(),
    };
  },

  /**
   * Community-compute + auto-scale snapshot — the admin "Community Compute &
   * Auto-Scale" panel reads these. Underlying counters (_communityDonorCount /
   * _communityComputeMB) are recomputed on donor register + disconnect via
   * _recomputeCommunityCompute(). Shared by GET /autoscale and the periodic WS
   * broadcast so the two can never drift. Defensive: any missing field / thrown
   * read degrades to safe zeros so it can NEVER crash the hot broadcast path.
   */
  _getCommunityState() {
    try {
      return {
        communityComputeMB: this._communityComputeMB || 0,
        // ASCALE — smallest donor's EFFECTIVE committed VRAM. For data-parallel each donor holds
        // the FULL replica, so this (not the sum above) is the real upper bound on brain SIZE.
        minDonorMB: this._communityMinDonorMB || 0,
        // Min-donor sizing rework: the SIZE driver = max(operator baseline,
        // smallest committed donor) and the neuron capacity it can hold.
        sizeDriverMB: this._communitySizeDriverMB || 0,
        capacityNeurons: this._communityCapacityNeurons || 0,
        donorCount: this._communityDonorCount || 0,
        currentTier: this._communityTier || 0,        // raw — what the pool qualifies for
        upgradeTier: this._communityUpgradeTier || 0, // buffered — what would trigger a resize
        runningTier: this._communityTierRunning || 0, // what the brain is actually sized at
        pendingTier: this._communityTierPending == null ? null : this._communityTierPending,
        pendingSinceMs: this._communityTierPendingSince || null,
        runningFloorMB: this._runningFloorMB || 0,     // VRAM the running tier needs
        computeInsufficient: !!this._computeInsufficient,
        downPendingTier: this._communityDownTierPending == null ? null : this._communityDownTierPending,
        downPendingSinceMs: this._communityDownTierPendingSince || null,
        replicaCount: (typeof this._livePoolDonors === 'function')
          ? Math.max(0, this._livePoolDonors().length - 1) : 0,
        lastRebroadcastMs: this._lastReplicaRebroadcastMs || null,
        // RESYNCDUTY — publish what the sweep COST and when the next one is eligible.
        // The 60s-interval/11.5-minute-sweep runaway had to be reconstructed from a
        // console ring because the dashboard only ever showed the completion timestamp,
        // which looks identical whether the duty cycle is 5% or 100%.
        lastRebroadcastDurationMs: this._lastRebroadcastDurationMs || null,
        nextRebroadcastEligibleInMs: (this._lastRebroadcastDurationMs && this._lastReplicaRebroadcastMs)
          ? Math.max(0, (this._lastRebroadcastDurationMs
              * (Number(process.env.DREAM_DF7_REBROADCAST_DUTY) > 0 ? Number(process.env.DREAM_DF7_REBROADCAST_DUTY) : 3))
              - (Date.now() - this._lastReplicaRebroadcastMs))
          : null,
      };
    } catch {
      return {
        communityComputeMB: 0, minDonorMB: 0, sizeDriverMB: 0, capacityNeurons: 0, donorCount: 0, currentTier: 0, upgradeTier: 0,
        runningTier: 0, pendingTier: null, pendingSinceMs: null, runningFloorMB: 0,
        computeInsufficient: false, downPendingTier: null, downPendingSinceMs: null,
        replicaCount: 0, lastRebroadcastMs: null,
        lastRebroadcastDurationMs: null, nextRebroadcastEligibleInMs: null,
      };
    }
  },

  /**
   * PR.1-PR.4 — assemble the admin Profiling payload. Four sub-blocks:
   *   host       — system hardware: load average, CPU cores, system RAM.
   *   process    — this Node process: RSS / V8 heap / external / heap-limit,
   *                CPU%, resourceUsage (maxRSS, ctx switches, fs I/O), uptime.
   *   throughput — how fast the brain is going: step time + steps/sec, event-
   *                loop lag + histogram percentiles, GPU dispatch rate, spike
   *                rate, defs/hr, chat-Hebbian rate.
   *   network    — WS byte totals + live rates (from cumulative counters), msg
   *                counts, backpressure (reuses wsPressure), donor aggregate.
   *   clients    — per-connection health (type/name/uptime/RTT/bytes/buffered),
   *                capped at 24 + aggregates, so client→brain issues are visible.
   * All reads are defensive — any missing source degrades to null/0, never throws.
   */
  // ── DEFRATE.1 (2026-08-25, found by reading the board minutes after the
  // press) — ONE owner for "definitions learned per hour".
  //
  // ⛔ There were two consumers and only one was right. `_getConsciousnessState`
  // read `cortex._defLearnedTimestamps` and computed a real rolling rate;
  // `_getProfilingState` read **`this._defLearnedTimestamps`** — the BRAIN, not
  // the cortex — and the producer (`curriculum.js`, `cluster._defLearnedTimestamps`)
  // writes the CLUSTER. Nothing has ever written the brain-level field, so that
  // one could only ever report 0. Caught live: the console was teaching
  // definitions continuously while `profiling.throughput.defsLearnedPerHour`
  // read `0`. Same shape as `meanVoltage` and `separability` — a consumer
  // naming an owner that does not hold the value.
  //
  // ⚠ And it was not a RATE either: it returned `.length` of a ring capped at
  // 256, labelled "PerHour". Two defects on one line — a wrong owner and a
  // count wearing a rate's name.
  _defsLearnedPerHour() {
    const ts = this.cortexCluster && this.cortexCluster._defLearnedTimestamps;
    if (!Array.isArray(ts) || ts.length < 2) return 0;
    const now = Date.now();
    // Clamp to the last hour: the 256-entry ring fills in ~2 min during the
    // upfront definition seed, and reading oldest-to-newest across the whole
    // ring reported ~7,680/hr off a burst (the 114.19ek finding).
    const cutoff = now - 3_600_000;
    let firstIdx = ts.length - 1;
    for (let i = 0; i < ts.length; i++) {
      if (ts[i] >= cutoff) { firstIdx = i; break; }
    }
    const recent = ts.length - firstIdx;
    if (recent < 2) return 0;
    const dt = (ts[ts.length - 1] - ts[firstIdx]) / 1000;
    if (dt <= 0) return 0;
    return (recent / dt) * 3600;
  },

  _getProfilingState() {
    const now = Date.now();
    // ONESHOT.1 — see the note on `throughput.uplink`. `null` means the profile
    // has not run yet (it fires once at +150s), never "the loop is fine".
    const _cpuProfile = (this._cpuProfile && Array.isArray(this._cpuProfile.top))
      ? { at: this._cpuProfile.at, ageMs: Math.max(0, now - this._cpuProfile.at),
          sampledMs: this._cpuProfile.sampledMs, top: this._cpuProfile.top.slice(0, 14) }
      : null;
    const MB = 1024 * 1024;
    const r1 = (n) => Math.round(n);
    const r2 = (n) => Math.round(n * 100) / 100;
    const perf = this._perfStats || {};
    const out = { collectedAt: now, host: null, process: null, throughput: null, network: null, clients: null };

    // ── host (system hardware) ──
    try {
      const la = (typeof os.loadavg === 'function') ? os.loadavg() : [0, 0, 0];
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const cpus = (typeof os.cpus === 'function' ? os.cpus() : []) || [];
      out.host = {
        loadAvg: la.map(r2),
        cpuCount: cpus.length || perf.cores || 0,
        cpuModel: (cpus[0] && cpus[0].model) ? cpus[0].model.trim() : 'unknown',
        sysMemTotalMB: r1(totalMem / MB),
        sysMemUsedMB: r1((totalMem - freeMem) / MB),
        sysMemUsedPct: totalMem > 0 ? r1(((totalMem - freeMem) / totalMem) * 100) : 0,
        osUptimeS: (typeof os.uptime === 'function') ? r1(os.uptime()) : 0,
        platform: process.platform,
      };
    } catch (err) { out.host = { error: err.message }; }

    // ── process (this Node process) ──
    try {
      const mu = process.memoryUsage();
      let heapLimitMB = 0;
      if (_v8 && typeof _v8.getHeapStatistics === 'function') {
        try { heapLimitMB = r1((_v8.getHeapStatistics().heap_size_limit || 0) / MB); } catch { /* ignore */ }
      }
      let ru = null;
      try { ru = (typeof process.resourceUsage === 'function') ? process.resourceUsage() : null; } catch { ru = null; }
      out.process = {
        rssMB: r1(mu.rss / MB),
        heapUsedMB: r1(mu.heapUsed / MB),
        heapTotalMB: r1(mu.heapTotal / MB),
        externalMB: r1((mu.external || 0) / MB),
        arrayBuffersMB: r1((mu.arrayBuffers || 0) / MB),
        heapLimitMB,
        heapUsedPct: heapLimitMB > 0 ? r1((mu.heapUsed / MB / heapLimitMB) * 100) : 0,
        cpuPercent: r1(perf.cpuPercent || 0),
        // ⛔ `cpuPercent` is CLAMPED to 100, so a pinned reading cannot be told
        //   apart from a genuinely saturated box by that field alone — exactly
        //   the confusion of 2026-10-19, when it read 100 against a measured 1.08
        //   cores of 16. These three carry the clamp's inputs so the next pinned
        //   reading explains itself: raw percent before the clamp, the CPU the
        //   process actually burned in the window, and the window's own length.
        cpuPercentRaw: r1(perf.cpuPercentRaw ?? 0),
        cpuSampleMs: perf.cpuSampleMs ?? 0,
        cpuWindowMs: perf.cpuWindowMs ?? 0,
        uptimeS: r1(process.uptime()),
        maxRssMB: ru ? r1((ru.maxRSS || 0) / 1024) : 0, // maxRSS is KB on linux
        voluntaryCtxSwitches: ru ? (ru.voluntaryContextSwitches || 0) : 0,
        involuntaryCtxSwitches: ru ? (ru.involuntaryContextSwitches || 0) : 0,
        fsRead: ru ? (ru.fsRead || 0) : 0,
        fsWrite: ru ? (ru.fsWrite || 0) : 0,
      };
    } catch (err) { out.process = { error: err.message }; }

    // ── throughput (how fast the brain is going) ──
    try {
      // event-loop delay histogram (ns → ms)
      let elDelay = null;
      const h = this._eventLoopHistogram;
      if (h && typeof h.percentile === 'function') {
        const nsToMs = (v) => r2((v || 0) / 1e6);
        // ⛔ LOOPMAX.1 — `max` WAS CUMULATIVE SINCE BOOT AND COULD ONLY GO UP.
        //
        // Caught because it read 18,505.3ms IDENTICALLY across two readings
        // while `serviced` went 52% -> 91%, lag 320ms -> 21ms and late/min
        // 29,048 -> 5,561. Everything else moved and it did not: that is the
        // tell. It was the BOOT pinning the loop to load ~5.4GB of weights,
        // and it sat there advertising a live 18-second stall on a brain
        // running at 26ms lag. It also contradicted the row beside it — the
        // freeze watchdog warns at 5,000ms, so 18.5s is 3.7x the bar, yet
        // `loop freezes` read `none`. Two fields on one card, both cannot be
        // right.
        //
        // ⭐ The histogram now ROLLS: it is reset after each read, so mean /
        // p50 / p99 / max all describe the window since the previous
        // broadcast — a number that can fall as well as rise.
        //
        // ⚠ The all-time peak is NOT discarded, it is BANKED and RENAMED.
        // Losing the worst stall the process ever saw would be its own
        // dishonesty; the fix is to stop it wearing the name of a live
        // reading. `sinceBootMaxMs` says exactly what it is.
        const _live = { meanMs: nsToMs(h.mean), p50Ms: nsToMs(h.percentile(50)), p99Ms: nsToMs(h.percentile(99)), maxMs: nsToMs(h.max) };
        if (_live.maxMs > (this._elDelayAllTimeMaxMs || 0)) this._elDelayAllTimeMaxMs = _live.maxMs;
        elDelay = {
          ..._live,
          sinceBootMaxMs: this._elDelayAllTimeMaxMs || 0,
          windowMs: Date.now() - (this._elDelayWindowStart || (this._elDelayWindowStart = Date.now())),
        };
        // Reset AFTER reading so the next window starts clean. ⚠ Guarded:
        // a Node build without `reset()` keeps the old cumulative behaviour
        // rather than throwing inside the state build — but then `windowMs`
        // grows without bound, which is the honest signal that it did not roll.
        try { if (typeof h.reset === 'function') { h.reset(); this._elDelayWindowStart = Date.now(); } } catch { /* keep cumulative */ }
      }
      // GPU dispatch rate from the rolling timestamp window
      let gpuDispatchPerSec = 0;
      const dts = this._gpuDispatchTimestamps;
      if (Array.isArray(dts) && dts.length >= 2) {
        const span = (dts[dts.length - 1] - dts[0]) / 1000;
        if (span > 0) gpuDispatchPerSec = r2(dts.length / span);
      }
      // ── PAUSE-AWARE STALL DETECTION (2026-08-14) ──
      // D.3 put this check INSIDE `_gpuBatch`, which the tick never calls
      // while the main loop is paused — so it reported `batchStall: null`
      // while spikes sat frozen. Blind in exactly the case it existed for.
      // It lives here now, in the state builder, which always runs.
      //
      // And it splits two states that were indistinguishable from outside
      // and cost a wrong diagnosis (spikes frozen was read as "her neurons
      // stopped firing" when it was a designed pause):
      //   batchPaused — EXPECTED. The main tick deliberately returns early
      //     while the cortex owns the GPU for a cell's gate probe
      //     (brain-server.js `_probeGateActive`) or while the canonical
      //     sparse upload runs. Frozen spikes here are CORRECT.
      //   batchStall  — UNEXPLAINED. A donor is connected, nothing is
      //     paused, and completions have stopped anyway. This is the only
      //     one that means something is wrong.
      let _batchPaused = null;
      let _batchStall = null;
      try {
        const _donorLive = !!(this._gpuClient && this._gpuClient.readyState === 1);
        const _sinceOkMs = this._lastBatchOkMs ? (now - this._lastBatchOkMs) : 0;
        const _pauseReason = this._cortexUploadInFlight
          ? 'canonical-upload (donor ACKs own the message loop until it settles)'
          : (this.cortexCluster && this.cortexCluster._probeGateActive)
            ? 'probe-gate (cortex owns the GPU exclusively for this cell)'
            : null;
        if (_pauseReason) {
          _batchPaused = {
            reason: _pauseReason,
            sinceLastBatchMs: _sinceOkMs,
            cell: (this.cortexCluster && this.cortexCluster._currentCellKey) || null,
            expected: true,
          };
          // EM.4 — the ALWAYS-RUNS stale-clear. _gpuBatch's own clear can't
          // fire while the probe gate holds the tick (it isn't called), so a
          // batchStall object written just before the gate opened survived the
          // whole cell in `state.perf`, contradicting this pause-aware pair.
          if (this._perfStats && this._perfStats.batchStall) this._perfStats.batchStall = null;
          // PAUSE-END ANCHOR (2026-08-16, the 709s false alarm). Both stall
          // watchdogs measured from `_lastBatchOkMs` alone, so the FIRST check
          // after a long designed pause (the 12-min canonical upload) saw the
          // pre-pause anchor with the pause flag already cleared and screamed
          // ⛔ COMPUTE STALL before the first post-pause batch could complete.
          // This always-runs branch stamps the pause as it happens; both stall
          // checks measure from max(lastBatchOk, pauseSeen).
          this._designedPauseSeenMs = now;
        } else if (_donorLive && this._lastBatchOkMs
                   && (now - Math.max(this._lastBatchOkMs, this._designedPauseSeenMs || 0)) > 30000) {
          _batchStall = {
            stalledMs: _sinceOkMs,
            lastOkAt: this._lastBatchOkMs,
            donorBufferedMB: r1(((this._gpuClient.bufferedAmount || 0) / 1048576)),
            expected: false,
          };
        }
      } catch { /* telemetry must never break a broadcast */ }
      out.throughput = {
        stepTimeMs: r2(perf.stepTimeMs || 0),
        stepsPerSec: r2(perf.stepsPerSec || 0),
        eventLoopLagMs: this._lastEventLoopLagMs || 0,
        eventLoopDelay: elDelay,
        // LOOPSTARVE (2026-08-23) — the field the instant lag reading cannot
        // give you. `lateMsPerMin` is total loop lateness per minute and
        // `servicePct` the share of wall-clock actually serviced. Measured
        // live: 25-28s time-to-first-byte on a route that returns a cached
        // string, while eventLoopLagMs, the freeze watchdog and the
        // teach-chunk counter all read healthy — because each individual
        // stall was under every threshold and there were thousands of them.
        // ⛔ 2026-10-29 — `servicePct` ALONE CANNOT BE TRUSTED AND NOW SHIPS ITS
        // OWN EVIDENCE. The sampler used to bill a straddling block's lateness to
        // whichever window the timer woke up in, which produced `late 85.7s out of
        // the last 71s`: a NEGATIVE percentage that the clamp turned into a
        // confident "0% serviced". That accounting is fixed at the sampler (the
        // numerator and denominator now come from one measured span), and these
        // three fields are the cross-check — `spanMs` is the span the ratio was
        // actually taken over, so `lateMsPerMin > spanMs` is now a visible
        // impossibility instead of a silent clamp. `samples` and `worstGapMs`
        // answer the question the old warn ASSERTED rather than measured: a high
        // sample count with a sub-floor worst gap is genuinely "many short ones";
        // a worst gap of seconds is a few long blocks and a different hunt.
        loopStarve: {
          lateMsPerMin: (this._loopStarve && this._loopStarve.lastLateMs) | 0,
          servicePct: this._loopStarve && typeof this._loopStarve.lastPct === 'number'
            ? this._loopStarve.lastPct : null,
          spanMs: (this._loopStarve && this._loopStarve.lastSpanMs) | 0,
          samples: (this._loopStarve && this._loopStarve.lastSamples) | 0,
          worstGapMs: (this._loopStarve && this._loopStarve.lastWorstMs) | 0,
        },
        // GPUTEACH step-0 — the bound-Hebbian TEACH LANE, every stage counted
        // so "0 teach/min" can never lie again: enqueued (ops asked), flushed
        // frames/ops (ops that actually left), capFlushes (mid-slab forced
        // flushes that used to be SILENT DROPS), suppressedStale (pattern-lane
        // refusals), rangesSent (the batched range verb).
        boundHebbian: {
          enqueued: this._boundHebbianEnqueued | 0,
          flushedFrames: this._boundHebbianFlushedFrames | 0,
          flushedOps: this._boundHebbianFlushedOps | 0,
          capFlushes: this._boundHebbianCapFlushes | 0,
          suppressedStale: this._hebbianSuppressedStale | 0,
          laneRecoveries: this._patternLaneRecoveries | 0,   // times the card's regions were cleared to resume after a broken pattern
          rangesSent: this._hebbianRangesSent | 0,
          maskedSent: this._hebbianMaskedSent | 0,
        },
        // PROPBOUND.2 — the BOUND-PROPAGATE lane, split by which protocol it
        // actually took. `emptyMirror` is the fallback-to-CPU count and is the
        // number RHYTHM3S.1 needs: it is EXPECTED between teach writes (an idle
        // cortex has no resident pattern and refusing is correct) and becomes a
        // finding only when it stays high DURING a teach era — a comparison the
        // board can only make once the number exists. ⛔ `noMirrorObject` is
        // split out because a MISSING mirror is a wiring fault and would
        // otherwise hide behind the empty case, which is normal and constant.
        boundPropagate: this._boundPropStats
          ? {
              native: this._boundPropStats.native | 0,
              emptyMirror: this._boundPropStats.emptyMirror | 0,
              noMirrorObject: this._boundPropStats.noMirrorObject | 0,
              browserEmptyPre: this._boundPropStats.browserEmptyPre | 0,
              lastEmptyName: this._boundPropStats.lastEmptyName || null,
              lastEmptyAgeMs: this._boundPropStats.lastEmptyAt
                ? Math.max(0, Date.now() - this._boundPropStats.lastEmptyAt) : null,
            }
          : null,
        // ⛔ ONESHOT.1 — ONE-SHOT MEASUREMENTS, AS FIELDS RATHER THAN LINES.
        // Both of these existed ONLY in a console line, and both were missed
        // for the same reason: the ring caps at 500 lines and the walk fills it
        // in seconds (measured at ~55 lines/sec once SCALEWALK made definitions
        // ~40× faster — a 500-line ring became a NINE SECOND window). A number
        // you had to be watching for is not something this board can answer
        // with later, which is the whole job of the board.
        //   uplink   — a small RING, because the rate is not uniform: a 2.79GB
        //              matrix averages lower than a 48MB one, so the size
        //              travels with every entry and cannot be read apart.
        //   cpuProfile — the RHYTHM3S self-profile's ranked self-time table,
        //              which is how "what is eating the loop?" gets answered by
        //              the VM instead of by inference.
        uplink: Array.isArray(this._uplinkStats) && this._uplinkStats.length
          ? this._uplinkStats.slice(-8) : null,
        // GATEGPU — gate probes relocated to the donor: gpu = graded on the
        // card, refused = lane busy/no donor (CPU graded instead), nullAck =
        // dispatch sent but no currents came back (CPU graded instead).
        gateProbes: {
          gpu: this._gateProbeGpu | 0,
          refused: this._gateProbeRefused | 0,
          nullAck: this._gateProbeNullAck | 0,
        },
        // LOOPNAME.8 — freeze episodes as counted by the WATCHDOG THREAD, not by
        // the loop. `eventLoopDelay.maxMs` above is a since-boot high-water mark
        // from `perf_hooks` with no count and no recency: one 58s reading tells
        // you neither how many times it happened nor whether it was at boot. The
        // watchdog's numbers come from a thread that is still running during a
        // stall, so they exist even for a freeze the main loop never reported.
        // Reads straight out of the shared buffer — no message port, so this is
        // still truthful in a state snapshot built right after a recovery.
        loopFreeze: (() => {
          try {
            const s = this._loopWatchdogSlots;
            if (!s) return null;   // watchdog failed to start; say so by absence
            return { episodes: Number(Atomics.load(s, 2)), worstMs: Number(Atomics.load(s, 3)) };
          } catch { return null; }
        })(),
        gpuDispatchPerSec,
        gpuHits: perf.gpuHits || 0,
        // ⚠ `walkTickAcks` DELIBERATELY IS NOT HERE. It was here first, and that
        // was the bug: this `gpuHits` belongs to the `profiling` block, while
        // the one the dashboard reads as `state.perf.gpuHits` is assembled in
        // `_perfStats` (chat.js). Two fields with the same name in two objects,
        // and the copy that mattered published `undefined`. It now sits beside
        // its real sibling in `_perfStats`; this note stays so the next person
        // does not "helpfully" add it back here.
        gpuMisses: perf.gpuMisses || 0,
        totalSpikes: this._lastTotalSpikes || perf.totalSpikes || 0,
        phaseTimingMs: perf.phaseTimingMs || null,
        // TICK-GAP + SILENT-STALL (2026-08-14) — `batchTiming` is the
        // compute_batch send->reply stopwatch (round-trip, donor compute,
        // unaccounted remainder); `batchStall` is non-null ONLY when
        // completions have stopped while a donor is connected. The
        // 2026-08-14 freeze (spikes stuck for minutes, gpuHits frozen,
        // gpuMisses 0) was invisible precisely because neither existed.
        batchTiming: perf.batchTiming || null,
        batchPaused: _batchPaused,
        batchStall: _batchStall,
        // DEFRATE.1 — was `this._defLearnedTimestamps.length`: the wrong owner
        // (brain, never written) AND a count wearing a rate's name.
        defsLearnedPerHour: this._defsLearnedPerHour(),
        chatHebbianTurns: (this._chatTimeHebbianStats && this._chatTimeHebbianStats.turns) || 0,
        frameCount: this.frameCount || 0,
      };
    } catch (err) { out.throughput = { error: err.message }; }

    // ── network (WS byte/message totals + live rates + backpressure) ──
    try {
      const bytesInEver = this._netBytesInEver || 0;
      const bytesOutEver = this._netBytesOutEver || 0;
      if (!this._netRateBuffer) this._netRateBuffer = [];
      const nb = this._netRateBuffer;
      nb.push({ ts: now, in: bytesInEver, out: bytesOutEver });
      while (nb.length > 60) nb.shift();
      let bytesInPerSec = 0, bytesOutPerSec = 0;
      if (nb.length >= 2) {
        const o = nb[0]; const dt = (now - o.ts) / 1000;
        if (dt > 0) { bytesInPerSec = Math.max(0, r1((bytesInEver - o.in) / dt)); bytesOutPerSec = Math.max(0, r1((bytesOutEver - o.out) / dt)); }
      }
      let msgIn = 0, msgOut = 0;
      if (this.clients) for (const [, c] of this.clients) { msgIn += c.msgIn || 0; msgOut += c.msgOut || 0; }
      const pool = perf.gpuPool || {};
      out.network = {
        bytesInTotalMB: r2(bytesInEver / MB),
        bytesOutTotalMB: r2(bytesOutEver / MB),
        bytesInPerSecKB: r2(bytesInPerSec / 1024),
        bytesOutPerSecKB: r2(bytesOutPerSec / 1024),
        msgInTotal: msgIn,
        msgOutTotal: msgOut,
        wsPressure: (typeof this._getWsPressureState === 'function') ? this._getWsPressureState() : null,
        donorCount: pool.donorCount || 0,
        donorTotalVramMB: pool.totalVramMB || 0,
        aggGneuronsPerSec: r2(pool.aggGneuronsPerSec || 0),
      };
    } catch (err) { out.network = { error: err.message }; }

    // ── RAMHEAD — HOST-RAM HEADROOM, ON THE BOARD ──
    // RAMHEAD handed the brain the Forgejo reserve's slack (1.93x the neurons),
    // so "how close is this box to lock-up" stopped being a background question
    // and became the number that decides whether the growth was safe. The
    // checkpoint guard already DEFERS a save under pressure, but a protection
    // that fires silently is one nobody trusts — and this whole day has been
    // about boards that could not answer "is it working?". Free MB, the floor
    // it is measured against, and how many checkpoints have actually been
    // deferred, so the guard is visibly idle rather than merely assumed idle.
    try {
      const _os = require('os');
      const _freeMB = Math.floor(_os.freemem() / 1048576);
      const _totalMB = Math.floor(_os.totalmem() / 1048576);
      const _floor = process.env.DREAM_SAVE_MIN_FREE_MB !== undefined
        ? Number(process.env.DREAM_SAVE_MIN_FREE_MB) : 3072;
      // ONESHOT.1 — the self-profile's ranked table, published so "what is
      // eating the loop?" survives the console ring.
      out.cpuProfile = _cpuProfile;
      // PROFREARM.1 — the FIRST sample, kept so early-vs-steady is comparable.
      // ⚠ The first one is taken at +150s, which is NOT "the walk settled": the
      // canonical upload is often still running and every row is being
      // normalised for the first time. Read it as the boot picture, and read
      // `cpuProfile` (the latest) for how she actually runs.
      out.cpuProfileFirst = (this._cpuProfileFirst && Array.isArray(this._cpuProfileFirst.top))
        ? { at: this._cpuProfileFirst.at, sampledMs: this._cpuProfileFirst.sampledMs,
            top: this._cpuProfileFirst.top.slice(0, 6) }
        : null;
      out.hostRam = {
        freeMB: _freeMB,
        totalMB: _totalMB,
        usedPct: _totalMB > 0 ? Math.round(100 * (_totalMB - _freeMB) / _totalMB) : null,
        saveFloorMB: Number.isFinite(_floor) ? _floor : null,
        // headroom ABOVE the floor — the number that says how much margin the
        // guard is actually holding, which a raw free-MB reading cannot.
        headroomAboveFloorMB: Number.isFinite(_floor) ? (_freeMB - _floor) : null,
        underFloor: Number.isFinite(_floor) && _floor > 0 ? _freeMB < _floor : false,
        checkpointsDeferred: Number(this._ramGuardSkips) || 0,
        lastDeferAtFreeMB: (this._ramGuardLastFreeMB != null) ? this._ramGuardLastFreeMB : null,
        lastDeferAgoSec: this._ramGuardLastAt ? Math.round((now - this._ramGuardLastAt) / 1000) : null,
      };
    } catch (err) { out.hostRam = { error: err.message }; }

    // ── clients (per-connection health — client↔brain) ──
    try {
      const list = [];
      let admins = 0, viewers = 0, donors = 0, totalBytesIn = 0, totalBytesOut = 0, rttSum = 0, rttN = 0, maxBuffered = 0;
      // SYNCPARTIAL.7 / PARTMIRROR.4 — the DENOMINATORS. `df7HeldMatrices: 1`
      // and `21 compute batches · 0 teach ops` are both TRUE readings that look
      // like faults until you know they are 1-of-17 and 2-of-8. Work eligibility
      // is per-matrix (teach) and per-cluster (compute), so a row without its
      // denominator cannot answer "is it working?" — which is the whole family
      // of bug this batch closes.
      const _matrixTotal = (this._replicaMatrixRegistry && this._replicaMatrixRegistry.size) || 0;
      const _clusterTotal = (this.clusters && Object.keys(this.clusters).length) || 0;
      if (this.clients) {
        for (const [ws, c] of this.clients) {
          const isGPU = !!c.isGPU;
          const type = isGPU ? 'donor' : (c.mode === 'admin' ? 'admin' : 'viewer');
          if (type === 'admin') admins++; else if (type === 'donor') donors++; else viewers++;
          totalBytesIn += c.bytesIn || 0; totalBytesOut += c.bytesOut || 0;
          if (typeof c.rttMs === 'number') { rttSum += c.rttMs; rttN++; }
          const buffered = (ws && typeof ws.bufferedAmount === 'number') ? ws.bufferedAmount : 0;
          if (buffered > maxBuffered) maxBuffered = buffered;
          const tele = c.telemetry || null;
          // MIRRORID.5 — `gneuronsPerSec` IS A PERSISTENT DONOR-SIDE FIELD.
          // donor.rs:655 writes it only when a batch COMPLETES and it keeps its
          // last value forever, so a card that has stopped computing entirely
          // keeps displaying the rate it earned minutes ago. That is worse than
          // showing 0: it hid the negative-batchId bug (every mirrored batch
          // silently dropped, no donor ever computed) for HOURS, because the
          // only honest 0 on the board belonged to the one card that had never
          // been primary. A rate with no freshness is not a measurement.
          //
          // `stepsComputed` is the exact fix. Both donor backends increment it
          // ONLY on batch completion and never decrease within a session
          // (donor.rs:655 `s.steps_computed += _neurons * _substeps`,
          // compute.html:1501/1547), so its delta is proof-of-work — no
          // value-collision guessing like watching the float rate for change.
          // Sampled here, in the state builder, on the same pattern the net /
          // ws rate buffers already use.
          const _steps = (tele && Number(tele.stepsComputed)) || 0;
          if (isGPU) {
            if (c._stepsSeen === undefined) { c._stepsSeen = _steps; c._stepsAdvancedAt = _steps > 0 ? now : null; }
            else if (_steps > c._stepsSeen) { c._stepsSeen = _steps; c._stepsAdvancedAt = now; }
          }
          const _advancedAgoSec = (isGPU && c._stepsAdvancedAt)
            ? Math.round((now - c._stepsAdvancedAt) / 1000) : null;
          // 30s: comfortably longer than the ~5s telemetry cadence, short enough
          // that a stalled card is visible before anyone asks about it. A donor
          // that has NEVER advanced reads idle from the start — honestly, since
          // it has genuinely computed nothing.
          const _computeIdle = isGPU
            ? (_advancedAgoSec === null || _advancedAgoSec > 30) : null;
          // PARTMIRROR.4 — coverage is deliberate, not a fault. A 5.6GB card is
          // gpu_init'ed for the subset of clusters it fits, so its rate is
          // PROPORTIONALLY smaller because it is stepping less brain. Without
          // the fraction on screen the board reads that as a broken card.
          // Under the pool a card steps only the clusters it OWNS — the buffers
          // it was initialised for are not its work. Show ownership.
          const _own = (isGPU && this._clusterOwner instanceof Map && this._clusterOwner.size > 0)
            ? [...this._clusterOwner].filter(([, o]) => o === ws).map(([n]) => n) : null;
          const _cov = _own ? _own : ((isGPU && c.clusterCoverage instanceof Set)
            ? Array.from(c.clusterCoverage) : null);
          const _isPrimary = isGPU && ws === this._gpuClient;
          list.push({
            id: c.id,
            type,
            name: c.name || c.donorName || c.ualUser || null,
            ip: c.ip || '?',
            uptimeS: r1((now - (c.connectedAt || now)) / 1000),
            lastSeenS: r1((now - (c.lastSeen || now)) / 1000),
            rttMs: (typeof c.rttMs === 'number') ? c.rttMs : null,
            bytesInMB: r2((c.bytesIn || 0) / MB),
            bytesOutMB: r2((c.bytesOut || 0) / MB),
            msgIn: c.msgIn || 0,
            msgOut: c.msgOut || 0,
            bufferedKB: r1(buffered / 1024),
            gpuName: isGPU ? (c.gpuName || (tele && tele.gpuName) || null) : null,
            // v0.3.13 — the donor's announced binary version + whether the server
            // selected BINARY teach frames for it. Without these two fields the
            // BT.8 verification was guesswork: the lane symptoms said JSON but
            // nothing in the payload could say WHICH binary had registered.
            donorAppVersion: isGPU ? (c.donorAppVersion || null) : null,
            binaryTeach: isGPU ? !!(this._binTeachWs === ws && this._binTeachOk === true) : null,
            gneuronsPerSec: (isGPU && tele) ? r2(tele.gneuronsPerSec || 0) : null,
            // The rate above is a LAST-EARNED value, not a live one. These three
            // say whether it still means anything. Read them together or not at
            // all: `computeIdle: true` beside a healthy-looking Gn/s means the
            // card banked that number and then stopped.
            computeSteps: isGPU ? _steps : null,
            computeAdvancedAgoSec: _advancedAgoSec,
            computeIdle: _computeIdle,
            // TEACHMIRROR — THE OTHER LANE, and during the walk it is the ONLY
            // lane. `computeSteps` / `gneuronsPerSec` advance solely on
            // compute_batch completion; the curriculum sends Hebbian/propagate
            // frames instead, so a card teaching flat out reports zero on both
            // and `computeIdle` goes true. Live cost: an A6000 holding all 17
            // matrices and taking teach frames continuously rendered as
            // `idle (last 0Gn/s)`, and the row was read as a dead card.
            //
            // Counted server-side in `_sparseSendBinary` (we send the frames, so
            // the count is exact and needs no donor build). Read the two lanes
            // TOGETHER: compute-idle + teach-active = teaching, which is the
            // normal state of a walking brain, not a fault.
            teachOps: isGPU ? (Number(c.teachOps) || 0) : null,
            teachAdvancedAgoSec: (isGPU && c.teachOpsAt)
              ? Math.round((now - c.teachOpsAt) / 1000) : null,
            // One field the board can render without having to reason about the
            // pair. 30s matches the compute-lane staleness window above.
            workState: !isGPU ? null : (
              (c.teachOpsAt && (now - c.teachOpsAt) <= 30000) ? 'teaching'
                : (_computeIdle === false ? 'computing'
                  : ((Number(c.teachOps) || 0) > 0 || _steps > 0) ? 'idle' : 'no work yet')
            ),
            // F9 — WebGPU storage-binding cap + capability flag, so the dashboard can
            // show "GPU buffer too small for cortex matrix" instead of a mystery 0 Gn/s.
            maxBindMB: isGPU ? (Number(c.maxBindMB || (tele && tele.maxBindMB)) || null) : null,
            // ── PRIMARYFLOOR (2026-08-20) — "NEEDS X, CARD HAS Y", ON THE ROW ──
            //
            // Cost of not having this: a whole afternoon. An RTX 3090 was put in
            // as the donor, showed `bind 23.6GB`, `7/7 cl`, healthy telemetry and
            // a 30.1 Gn/s rate — and the walk silently never started, because
            // `brain-server.js:9361` refuses PRIMARY to any donor that cannot
            // hold the FULL running brain, and the matrices only ever upload to
            // the PRIMARY. The card joined as a replica, no primary existed, and
            // every visible field said fine. The brain KNEW the answer the whole
            // time and logged it exactly once, at register:
            //   "donor VRAM cannot hold the FULL running brain (needs ~25619MB)
            //    — NOT eligible for PRIMARY; joins as a (partial) replica."
            // 25,619 needed vs 24,124 held — short by 1.5GB.
            //
            // `runningFloorMB` was already published, but buried in the COMMUNITY
            // block, nowhere near the donor whose VRAM it disqualifies. A number
            // is only an instrument when it sits next to the thing it judges. So
            // the floor, the verdict and the SHORTFALL travel with the row —
            // `primaryShortfallMB` is the one that turns "why is nothing
            // happening" into "buy 1.5GB more card".
            //
            // Mirrors the server's own arithmetic (donatedMB cap when set, else
            // full card) so the row cannot disagree with the decision it reports.
            primaryFloorMB: isGPU ? (Number(this._runningFloorMB) || null) : null,
            primaryEligible: !isGPU ? null : (() => {
              const _floor = Number(this._runningFloorMB) || 0;
              const _vram = Number(c.gpuVramMB) || 0;
              const _held = (Number(c.donatedMB) > 0)
                ? (_vram > 0 ? Math.min(Number(c.donatedMB), _vram) : Number(c.donatedMB))
                : _vram;
              if (!(_floor > 0) || !(_held > 0)) return null;   // unknown, not "eligible"
              return _held >= _floor;
            })(),
            primaryShortfallMB: !isGPU ? null : (() => {
              const _floor = Number(this._runningFloorMB) || 0;
              const _vram = Number(c.gpuVramMB) || 0;
              const _held = (Number(c.donatedMB) > 0)
                ? (_vram > 0 ? Math.min(Number(c.donatedMB), _vram) : Number(c.donatedMB))
                : _vram;
              if (!(_floor > 0) || !(_held > 0) || _held >= _floor) return null;
              return _floor - _held;
            })(),
            bindIncapable: isGPU ? !!c._bindIncapable : false,
            // DF.7 SYNCGATE — has this donor's replica weight-sync PROVENLY completed?
            // A non-primary donor is only admitted to the work pool (and only allowed to
            // serve propagate reads) once this is true, because before the gate a donor
            // that joined mid-teach was handed Hebbian batches for matrices it did not
            // hold — the honest cause of a 0 Gn/s row. `primary` distinguishes "IS the
            // master, nothing to sync" from "replica still waiting for its weights", so
            // the Clients table can say which one a quiet card actually is.
            df7Primary: _isPrimary,
            // DONORKILL.2 — WHAT BREAKS IF YOU KILL THIS ONE. A pod list, the
            // Clients table and the leaderboard all showed a card without
            // showing it was THE master holding her weights; a spend-kill on a
            // primary took the walk to 0 teach/min, and the reasoning offered
            // BEFORE that irreversible press was wrong (`replicaCount: 0` was
            // read as "contributed nothing" when it meant "this card IS the
            // master"). The consequence now travels with the row, so it is
            // surfaced before the press instead of explained after it.
            pauseIfKilled: !isGPU ? null : (_isPrimary
              ? 'PRIMARY — this card is the master. Killing it pauses the walk'
                + ' (no compute substrate) until another donor is promoted and'
                + ' re-uploaded.'
              : 'replica — killing it drops its share of work; the walk'
                + ' continues on the primary.'),
            df7Synced: isGPU ? (_isPrimary ? true : !!c._df7Synced) : false,
            df7SyncedMatrices: isGPU ? (Number(c._df7SyncedMatrices) || 0) : 0,
            // INCREMENTAL — how many matrices this donor actually HOLDS right now. Work
            // eligibility is per-matrix, so this is the honest "how much can it do yet"
            // number; df7Synced only says whether a full pass has finished.
            df7HeldMatrices: isGPU ? ((c.heldMatrices instanceof Set) ? c.heldMatrices.size : 0) : 0,
            // The denominator that turns "holds 1" into "holds 1/17". A sync
            // once logged `1 matrices pushed` and `a FULL brain replica` ON THE
            // SAME LINE; a later one announced a full replica off `0/0`. A
            // fraction cannot tell that lie.
            // With her main matrix row-sliced, a card that is not the cortex owner
            // is meant to hold ONE matrix (its slice); the owner holds all of them.
            df7TotalMatrices: isGPU
              ? ((typeof this._intraSliceActive === 'function' && this._intraSliceActive() && ws !== this._gpuClient)
                ? ((this._intraSlices || []).some((s) => s.ws === ws) ? 1 : _matrixTotal)
                : _matrixTotal)
              : null,
            df7SyncedAgoSec: (isGPU && c._df7SyncedAt) ? Math.round((Date.now() - c._df7SyncedAt) / 1000) : null,
            // Cluster coverage — how much brain this card is actually stepping.
            // null coverage = full-coverage donor (every cluster).
            clusterCoverage: _cov,
            clusterCoverageCount: isGPU ? (_cov ? _cov.length : _clusterTotal) : null,
            clusterTotal: isGPU ? _clusterTotal : null,
            // FLAP — platform/backend telemetry so a red / 0-Gn/s donor's OS, compute backend,
            // driver, and compute-capability are visible in the Clients table instead of
            // reverse-engineered from logs (native donor reports these; browser donor → null).
            osPlatform: isGPU ? ((c.osPlatform || (tele && tele.osPlatform)) || null) : null,
            engineBackend: isGPU ? ((c.engineBackend || (tele && tele.engineBackend)) || null) : null,
            driverVersion: isGPU ? ((c.driverVersion || (tele && tele.driverVersion)) || null) : null,
            computeCapability: isGPU ? ((c.computeCapability || (tele && tele.computeCapability)) || null) : null,
            // health flag — RED only on a REAL per-client problem: genuinely stale
            // (90s+ silent), backed-up (>50 MB unsent), or high RTT that is NOT just the
            // server's own event-loop lag. RTT is measured off the heartbeat ping/pong, so
            // a blocked event loop during a heavy teach phase delays EVERY client's pong by
            // seconds → inflates everyone's RTT for ~30s. That's a SERVER condition, not a
            // client/donor fault, so high RTT only flags a client when the loop is healthy.
            // (Threshold 1s→2.5s so a normal blip never trips it.) Was false-flagging the
            // admin + donors red during teach.
            // Backpressure red at 300 MB (60% of the 500 MB drop threshold) — NOT 50 MB.
            // A high-latency / high-bandwidth-delay link (Starlink: satellite RTT + jitter +
            // bufferbloat + ~15s handover stalls) legitimately holds 10s-100s of MB in the
            // server's send buffer to that donor — that's the link draining, not a fault.
            // Only red when it climbs toward the point where frames start getting DROPPED
            // (500 MB → GPU-shadow divergence). Below that it's all still delivered, just queued.
            // BUSY-DONOR forgiveness (2026-07-09) — a donor whose send buffer
            // is DRAINED (<8MB) and which is actively computing
            // (gneuronsPerSec > 0) answers the heartbeat late because its
            // browser tab's MAIN THREAD is grinding GPU work — the WS pong is
            // serviced by that same busy thread. A hard-working solo donor
            // showed a permanent 3-5s RTT and a permanently RED row even after
            // the 64MB-parked-socket bug was fixed and its buffer sat at ZERO.
            // Busy ≠ broken: skip the RTT clause for such a donor; a genuinely
            // stale (90s+ silent) or backed-up (>300MB) one still flags.
            unhealthy: (() => {
              const busyDonor = isGPU && buffered < 8 * MB && ((tele && tele.gneuronsPerSec) || 0) > 0;
              return ((now - (c.lastSeen || now)) > 90000)
                || (typeof c.rttMs === 'number' && c.rttMs > 2500 && (this._lastEventLoopLagMs || 0) < 1000 && !busyDonor)
                || (buffered > 300 * MB);
            })(),
          });
        }
      }
      // sort unhealthy first, then by bytes (busiest), so the admin sees problems up top
      list.sort((a, b) => (b.unhealthy - a.unhealthy) || ((b.bytesInMB + b.bytesOutMB) - (a.bytesInMB + a.bytesOutMB)));
      const CAP = 24;
      out.clients = {
        total: list.length,
        admins, viewers, donors,
        totalConnectionsEver: this._totalConnectionsEver || 0,
        totalBytesInMB: r2(totalBytesIn / MB),
        totalBytesOutMB: r2(totalBytesOut / MB),
        avgRttMs: rttN > 0 ? r1(rttSum / rttN) : null,
        maxBufferedKB: r1(maxBuffered / 1024),
        unhealthyCount: list.filter(c => c.unhealthy).length,
        shown: Math.min(list.length, CAP),
        list: list.slice(0, CAP),
      };
    } catch (err) { out.clients = { error: err.message }; }

    // F9 — cortex GPU-upload status. When initGpu() failed to bind the cross-projection
    // matrices on the donor (e.g. a too-small WebGPU storage-binding cap), surface the
    // honest reason so the dashboard shows "GPU buffer too small for cortex matrix"
    // instead of leaving the operator to infer it from a 0-Gn/s / high-RTT row.
    try {
      const f = this._cortexUploadFailure;
      out.cortexUpload = f
        ? { failed: true, looksLikeBindingLimit: !!f.looksLikeBindingLimit, reason: String(f.reason || '').slice(0, 200), ageMs: Math.max(0, now - (f.ts || now)) }
        : { failed: false };
    } catch { out.cortexUpload = { failed: false }; }

    // ⭐ `READBACKEYE.1` — THE CHECKPOINT READBACK, MADE READABLE.
    // `SHADOWCOST.3` gave the donor a `readback_matrix_values` opcode so the
    // checkpoint finally holds the weights the GPU trained, and then published
    // NOTHING about whether it runs. On an hourly cadence the console line is
    // gone long before anyone asks (the ring serves the newest 500 of 2,000),
    // so with parity reading DRIFTING the one question that mattered — did the
    // hourly pull fire? — could not be answered from outside the box at all.
    // ⚠ `lastOkAgeMs` is the load-bearing field, not `lastOkAt`. MIRRORID.5's
    // rule: a persistent field with no freshness beside it gets quoted long
    // after it stopped being true, so the age travels WITH the value and a
    // never-run readback reads `null`, never a reassuring zero.
    try {
      const ok = this._lastReadbackOk || null;
      const bad = this._lastReadbackRefusal || null;
      const st = this._readbackStats || null;
      // ⛔ This used to recompute the gap with its own default of 3,600,000,
      // which drifted from the real gate (halved to 1,800,000) and published a
      // cadence the code no longer ran. It reads the gate's own value now;
      // null until the gate has run once, because a guess is worse than absent.
      const gapMs = Number.isFinite(this._readbackGapMs) ? this._readbackGapMs : null;
      out.readback = {
        // null (not 0) until one has actually completed — "never run" and
        // "ran just now" must not share a rendering.
        lastOkAgeMs: ok && ok.at ? Math.max(0, now - ok.at) : null,
        lastOkSecs: ok ? r2(ok.secs) : null,
        lastOkMB: ok ? r1(ok.bytes / 1048576) : null,
        lastOkMatrices: ok ? (ok.matrices | 0) : null,
        lastOkTrigger: ok ? String(ok.reason || '').slice(0, 60) : null,
        okCount: st ? (st.ok | 0) : 0,
        secsMax: st && st.secsMax ? r2(st.secsMax) : null,
        // The last NON-ROUTINE refusal, with its age — a stale reason with no
        // age is exactly the field CANSPEAK.8 had to be rebuilt to stop
        // reporting a months-old rejection as the current state.
        lastRefusal: bad ? String(bad.reason || '').slice(0, 120) : null,
        lastRefusalAgeMs: bad && bad.at ? Math.max(0, now - bad.at) : null,
        // Every reason counted, routine ones included, so "11 gap refusals per
        // hour" reads as the healthy cadence it is instead of looking like a
        // fault beside a single scary lastRefusal string.
        refusals: st && st.refusals ? { ...st.refusals } : {},
        gapMs,
        // ⛔ The verdict is DERIVED, never a stored flag: a flag set at boot
        // survives the thing it described. `overdue` is the field that says the
        // cadence has stopped without anyone having to do the subtraction.
        // null when the gap is not yet known — `null * 2` is NaN, and NaN
        // compares false, which would have read as a reassuring "not overdue".
        overdue: (ok && ok.at && gapMs != null) ? (now - ok.at) > (gapMs * 2) : null,
      };
    } catch (err) { out.readback = { error: err.message }; }

    // `WEIGHTLOSS.1` — the donor's OWN checkpoint: does the card keep a copy of
    // what it trains, and did it put one back? Ages travel with the values, and
    // a donor that never saved reads null, not zero.
    try {
      const dc = this._donorCheckpoint || null;
      out.donorCheckpoint = {
        saves: dc ? (dc.saves | 0) : 0,
        fails: dc ? (dc.fails | 0) : 0,
        lastSaveAgeMs: dc && dc.lastSave ? Math.max(0, now - dc.lastSave.at) : null,
        lastSaveMB: dc && dc.lastSave ? dc.lastSave.mb : null,
        lastSaveSecs: dc && dc.lastSave ? dc.lastSave.secs : null,
        lastError: dc && dc.lastError ? dc.lastError.error : null,
        lastRestoreAgeMs: dc && dc.lastRestore ? Math.max(0, now - dc.lastRestore.at) : null,
        lastRestoreCount: dc && dc.lastRestore ? dc.lastRestore.restored : null,
        lastRestoreSkipped: dc && dc.lastRestore ? dc.lastRestore.skipped : null,
      };
    } catch (err) { out.donorCheckpoint = { error: err.message }; }

    return out;
  },

  /**
   * Append a brain event to the ring buffer. Oldest events drop off
   * once the buffer fills. Callers supply:
   *   - type: short identifier ('plasticity', 'teach', 'gate', 'drug')
   *   - region: cortex sub-region the event anchors to ('motor', 'sem',
   *     'fineType', 'intra', or a cluster name). Dashboard uses this
   *     to place the popup on the correct part of the 3D brain.
   *   - label: short human-readable description (≤ 40 chars ideal)
   *   - detail: optional structured payload for operator debugging
   */
  pushBrainEvent(type, region, label, detail) {
    if (!this._brainEvents) return;
    this._brainEventSeq += 1;
    this._brainEvents.push({
      seq: this._brainEventSeq,
      ts: Date.now(),
      type: String(type || 'event'),
      region: region ? String(region) : null,
      label: String(label || ''),
      detail: detail || null,
    });
    if (this._brainEvents.length > this._brainEventCap) {
      this._brainEvents.splice(0, this._brainEvents.length - this._brainEventCap);
    }
    this._noteMomentCandidate(type, label, detail);
  },

  /**
   * ⭐ WHAT THE NEXT POP-UP WILL BE ABOUT — a word, never a sentence.
   *
   * A walk fires thousands of these a minute, so this runs on the hot path and
   * does nothing but keep one word and a kind: no composing, no formatting, no
   * allocation beyond the one small record. The composing happens later on a
   * paced tick (`_mindMomentTick`), because a line of hers costs a compose and a
   * compose does not belong in an event push.
   *
   * ⛔ An event carrying no content of HERS is not a moment and is dropped. That
   * is the rule that replaced a table of label → phrase: a phrase table only ever
   * covers the labels someone thought to put in it, and it puts words in her
   * mouth that are not hers. If a lesson sends no sample, nothing is shown.
   */
  _noteMomentCandidate(type, label, detail) {
    const d = detail || null;
    if (!d) return;
    let raw = null;
    if (typeof d.word === 'string' && d.word) raw = d.word;
    else if (typeof d.sample === 'string' && d.sample) raw = d.sample;
    else if (Array.isArray(d.sample) && d.sample.length) raw = String(d.sample[0] || '');
    else if (Array.isArray(d.missing) && d.missing.length) raw = String(d.missing[0] || '');
    if (!raw) return;
    // ⚠ A walk fires thousands of these a minute and the composer only reads one
    // every 25 s, so sampling more often than this buys nothing and costs a string
    // match per event. 250 ms keeps the candidate fresh to a quarter second — far
    // finer than the lane that consumes it — and drops most of the work on a busy
    // walk. "Cheap per call" times "thousands of calls" is how a hot path gets
    // expensive quietly.
    //
    // ⛔ THE GATE IS AFTER THE CONTENT CHECK, and my first version had it before:
    // an event carrying nothing of hers would have claimed the quarter-second
    // window and starved the content-bearing event behind it, so the pop-ups would
    // have thinned out for a reason nothing reported. A rate gate must only ever
    // be charged to work it actually did.
    const _now = Date.now();
    if (_now - (this._momentCandidateAt || 0) < 250) return;
    this._momentCandidateAt = _now;
    // ONE word for her to have in mind. The speaking state takes a word, so a
    // sample that is a whole sentence contributes its first real word.
    const m = String(raw).toLowerCase().match(/[a-z][a-z']{1,}/);
    if (!m) return;
    const kind = String(label || type || 'event').split(':')[0].trim().toLowerCase() || 'event';
    this._momentCandidate = { word: m[0], kind, course: (typeof d.course === 'string' && d.course) ? d.course : null, ts: Date.now() };
  },

  _recentBrainEvents() {
    if (!this._brainEvents || this._brainEvents.length === 0) return [];
    const cutoff = Date.now() - this._brainEventTTL;
    // Only return events still inside the TTL window — older entries
    // stay in the buffer for history but aren't live anymore.
    return this._brainEvents.filter(e => e.ts >= cutoff);
  },

  /**
   * Inject text input as cortex current (Wernicke's area).
   */
  /**
   * Update derived brain state after parallel step.
   * Arousal, valence, Ψ, coherence, motor — computed from cluster results.
   */
  /**
   * Offload one cluster's LIF computation to the GPU client.
   * Returns a promise that resolves when the GPU sends results back.
   */
  /**
   * Offload cluster LIF to GPU client via WebSocket.
   *
   * KEY DESIGN: GPU maintains its OWN voltage state. Server does NOT
   * send 1.28M floats every step. Server sends only:
   *   - init: full voltages (once, on first dispatch per cluster)
   *   - step: tonicDrive + noiseAmp (two numbers, not arrays)
   * GPU sends back: sparse spike indices only (~25K ints, not 1.28M)
   *
   * This cuts WebSocket traffic from ~10MB/step to ~100KB/step.
   */
  /**
   * T17.7 Phase B.4 — compute divergence between standalone
   * cortexCluster sub-region spike counts and main-cortex GPU
   * sub-region readback spike counts. Feeds divergence into the
   * cortex cluster's errorCorrection term via the cerebellum's
   * existing negative-feedback path.
   *
   * Just like left-right hemisphere gating, the brain doesn't
   * "error" — the brain has a center dedicated to error correction.
   * The brain
   * corrects mismatches biologically; we reuse its existing
   * cerebellum-driven correction rather than adding a strict
   * migration-abort gate on top.
   *
   * Ψ-modulated correction gain per the T17.7 architecture plan:
   *   cerebellumCorrectionGain = base · (1 + Ψ · k_Ψ)
   * Low Ψ → correction stays weak, tolerates divergence (fragmented
   * processing state). High Ψ → correction scales up, dampens
   * divergence hard (integrated global-workspace state). Mystery Ψ
   * woven into the equation per 'main equation mystery cant not have
   * it involved'.
   *
   * Stores divergence scalar on this._cortexDivergence so
   * getState broadcasts it as telemetry. Cerebellum error signal
   * augmentation happens in _updateDerivedState via the cached value.
   */
  _computeCortexDivergence(perCluster) {
    const cortexEntry = perCluster.cortex;
    // Capture GPU-reported per-region spike counts so getState can
    // surface them on `lang_*` pseudo-clusters. At biological scale
    // the CPU `cortexCluster.lastSpikes` shadow stays zero (GPU owns
    // the state) — without this capture the 3D brain viz shows
    // 0/N (0.00%) for every cortex sub-region even though the GPU
    // is actively firing millions of spikes across them.
    if (cortexEntry && cortexEntry.regionSpikes) {
      this._lastCortexRegionSpikes = cortexEntry.regionSpikes;
      this._lastCortexRegionSpikesAt = Date.now();
    }
    if (!cortexEntry || !cortexEntry.regionSpikes) {
      this._cortexDivergence = 0;
      this._cortexDivergenceByRegion = {};
      return;
    }
    if (!this.cortexCluster || !this.cortexCluster.regions || !this.cortexCluster.lastSpikes) {
      this._cortexDivergence = 0;
      this._cortexDivergenceByRegion = {};
      return;
    }
    const stand = this.cortexCluster;
    let totalDiff = 0;
    let totalSize = 0;
    // T17.7 Phase C follow-up — per-region divergence breakdown so
    // the operator can verify during K curriculum walk which specific region
    // drifted (letter vs phon vs sem vs motor). Without per-region
    // visibility, a cluster-wide scalar like 0.03 doesn't tell us
    // whether sem is dead-on but motor is drifting, or vice versa.
    // The breakdown surfaces where the equation is slipping.
    const perRegion = {};
    for (const [regName, mainSpikes] of Object.entries(cortexEntry.regionSpikes)) {
      const standReg = stand.regions[regName];
      if (!standReg) continue;
      // Count standalone spikes in this region.
      let standSpikes = 0;
      for (let i = standReg.start; i < standReg.end && i < stand.lastSpikes.length; i++) {
        if (stand.lastSpikes[i]) standSpikes++;
      }
      // Normalize both to firing rates (spike fraction) so different
      // slice sizes compare fairly — absolute counts would always show
      // divergence just from size differences between standalone and
      // main-cortex regions.
      const standLen = standReg.end - standReg.start;
      const mainLen = Math.floor(this.CLUSTER_SIZES.cortex * this._regionFraction(regName));
      const standRate = standLen > 0 ? standSpikes / standLen : 0;
      const mainRate = mainLen > 0 ? mainSpikes / mainLen : 0;
      const diff = Math.abs(standRate - mainRate);
      perRegion[regName] = {
        standRate: +standRate.toFixed(5),
        mainRate: +mainRate.toFixed(5),
        divergence: +diff.toFixed(5),
      };
      totalDiff += diff * mainLen;
      totalSize += mainLen;
    }
    // Divergence = weighted-mean absolute rate difference across regions.
    // Ranges [0, 1] — 0 = perfect match, 1 = one is saturated and
    // other is silent. Biologically-grounded: this IS the signal a
    // real cerebellum would see when cortex prediction diverges from
    // ground truth sensory input.
    this._cortexDivergence = totalSize > 0 ? totalDiff / totalSize : 0;
    this._cortexDivergenceByRegion = perRegion;
  },

  /**
   *  Phase 6 — Bounded state snapshot for dashboard display.
   * All values are aggregates / counts / capped-list. NO unbounded
   * enumeration. Caller broadcasts this in state.consciousness for dashboard
   * panels M.21/M.22/M.23/M.24 to render.
   *
   * Surfaces: dictionary API smoke test result + cache stats + K-vocab
   * coverage, K-wiring assertion, cortical microstructure (columns +
   * layer histogram + hub count + theta phase + gamma scale + Φ proxy),
   * GlobalWorkspace ignition snapshot (Baars 1988 GWT broadcast loop),
   * predictive-coding error state with 32-sample history (Friston 2010
   * free-energy principle), defs-learned-per-hour rolling rate.
   */

  /**
   * Collects the Full-Mind K Gate state from `curriculum._gateHistory`
   * for the state-broadcast envelope. The gate is the pass-instrument
   * for K closure per docs/TODO-full-syllabus.md §T16.5.b lines 1311-
   * 1389. Reads the `fullMindK` bucket of the gate history Map (probe
   * results keyed by probe ID + an `AGGREGATE` entry written by
   * `_aggregateFullMindK()` on each full run). Returns a flat
   * serializable object; `null` until the first probe lands.
   *
   * Shape:
   *   {
   *     byProbe: { 'RF-1': {score, thresholdHit, ts}, ... },
   *     aggregate: { pass, overallScore, substratePass, ... } | null,
   *     hasRun: bool,
   *   }
   */
  _collectFullMindKState() {
    const curriculum = this.curriculum;
    if (!curriculum || !curriculum._gateHistory) return null;
    const bucket = curriculum._gateHistory.get
      ? curriculum._gateHistory.get('fullMindK')
      : null;
    if (!bucket || typeof bucket.get !== 'function') return null;
    const byProbe = {};
    let aggregate = null;
    for (const [key, value] of bucket.entries()) {
      if (key === 'AGGREGATE') {
        aggregate = value && typeof value === 'object' ? { ...value } : null;
        continue;
      }
      byProbe[key] = value && typeof value === 'object'
        ? { score: value.score, thresholdHit: value.thresholdHit, ts: value.ts }
        : null;
    }
    const hasRun = Object.keys(byProbe).length > 0 || aggregate !== null;
    return { byProbe, aggregate, hasRun };
  },

  _getConsciousnessState() {
    const cortex = this.cortexCluster;
    const cacheStats = (cortex && typeof cortex.getDefinitionCacheStats === 'function')
      ? cortex.getDefinitionCacheStats() : null;

    // Diagnostic — one-shot log of consciousness-state inputs on first
    // call so operator can see WHY dashboard panels show zero. Per
    // 2026-06-17 live test: dashboard renders columns/L1-L6/hubs as 0
    // despite boot log claiming "lamination L1=19164" etc. This log
    // dumps the actual cortex state at first broadcast. Fires once
    // per process lifetime then self-disables.
    if (!this._consciousnessStateDiagLogged) {
      this._consciousnessStateDiagLogged = true;
      try {
        const cortexExists = !!cortex;
        const cortexName = cortex ? cortex.name : '(no cortex)';
        const cortexSize = cortex ? cortex.size : 0;
        const layerIdLen = (cortex && cortex.layerId) ? cortex.layerId.length : 'MISSING';
        const hubMaskLen = (cortex && cortex.hubMask) ? cortex.hubMask.length : 'MISSING';
        const numCols = (cortex && cortex.numColumns) || 'MISSING';
        const layerIdSample = (cortex && cortex.layerId) ? Array.from(cortex.layerId.slice(0, 20)) : 'MISSING';
        const hubMaskFirst20 = (cortex && cortex.hubMask) ? Array.from(cortex.hubMask.slice(0, 20)) : 'MISSING';
        const getDefStatsType = (cortex && typeof cortex.getDefinitionCacheStats === 'function') ? 'function' : 'MISSING';
        const cacheStatsJson = cacheStats ? JSON.stringify(cacheStats).slice(0, 200) : 'null';
        console.log(`[Brain] [DASHBOARD-DIAG] first _getConsciousnessState() call — cortex=${cortexExists} name=${cortexName} size=${cortexSize} layerId.length=${layerIdLen} hubMask.length=${hubMaskLen} numColumns=${numCols} getDefCacheStats=${getDefStatsType}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   layerId[0..19]=${JSON.stringify(layerIdSample)}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   hubMask[0..19]=${JSON.stringify(hubMaskFirst20)}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   cacheStats=${cacheStatsJson}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   _definitionTaughtWords.size=${(cortex && cortex._definitionTaughtWords) ? cortex._definitionTaughtWords.size : 'MISSING'}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   _kVocabPrefetched=${cortex ? cortex._kVocabPrefetched : 'MISSING'}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   thetaPeriod=${(cortex && cortex.thetaPeriod) || 'MISSING'}`);
        console.log(`[Brain] [DASHBOARD-DIAG]   _gammaLrScale=${(cortex && cortex._gammaLrScale) || 'MISSING'}`);
      } catch (err) {
        console.log(`[Brain] [DASHBOARD-DIAG] threw: ${err.message}`);
      }
    }
    // K-wiring assertion result (re-run to get fresh status).
    let kwiring = null;
    try {
      if (cortex && typeof cortex.assertKWiring === 'function') {
        // Cache result on cortex to avoid recomputing every dashboard tick
        if (!cortex._kWiringCache || (Date.now() - cortex._kWiringCache.ts) > 30000) {
          cortex._kWiringCache = { ...cortex.assertKWiring(), ts: Date.now() };
        }
        kwiring = cortex._kWiringCache;
      }
    } catch { kwiring = null; }
    // Layer histogram + hub count — CACHED ONCE (2026-08-17). These two
    // loops walked layerId (12M) + hubMask (12M) on EVERY call — 24M reads
    // ≈ the ENTIRE 245ms/call the getState section lap timers measured on
    // 'consciousness' (94% of the broadcast build, ~36% of wall-clock, the
    // event-loop backlog that taxed every teach yield). Both arrays are
    // STATIC after construction: lamination is assigned once and hubs are
    // deterministic-hash-seeded precisely so they persist — the counts can
    // never change while the process lives. Recompute only if the cortex
    // is regrown (size or array identity changes).
    let layerCounts = [0, 0, 0, 0, 0];
    let hubCount = 0;
    if (cortex && (cortex.layerId || cortex.hubMask)) {
      const cc = this._corticalCountsCache;
      if (cc && cc.layerIdRef === cortex.layerId && cc.hubMaskRef === cortex.hubMask) {
        layerCounts = cc.layerCounts;
        hubCount = cc.hubCount;
      } else {
        if (cortex.layerId) {
          for (let i = 0; i < cortex.layerId.length; i++) {
            const l = cortex.layerId[i];
            if (l < layerCounts.length) layerCounts[l] += 1;
          }
        }
        if (cortex.hubMask) {
          for (let i = 0; i < cortex.hubMask.length; i++) {
            if (cortex.hubMask[i]) hubCount += 1;
          }
        }
        this._corticalCountsCache = {
          layerIdRef: cortex.layerId || null,
          hubMaskRef: cortex.hubMask || null,
          layerCounts,
          hubCount,
        };
      }
    }
    // Definition-taught count (single number). The taught-set spans EVERY
    // grade's learned words — journey-wide by construction.
    const kvocabTaught = cortex && cortex._definitionTaughtWords
      ? cortex._definitionTaughtWords.size : 0;
    // FULL-JOURNEY DENOMINATOR (2026-08-17). The old hardcoded 2247 was
    // K's list size, but the numerator above already counted all grades —
    // the pair lied the moment the walk crossed a grade boundary (taught
    // once read 2,287 against "2,247 total"). Warm the real total once
    // (async — the state getter is sync); publish null until it lands so
    // the dashboard shows "still computing" instead of an invented number.
    // The real figure, re-measured 2026-09-05 when the lists moved to JSON:
    // 19 grade lists, 56,527 words summed, 19,340 unique (the AoA bands overlap
    // by design; a word taught once is taught). ⚠ The previous numbers here —
    // 49,921 / 18,017 — were stale by 6,606 and 1,323; the denominator is
    // computed at runtime from the lists themselves, so the comment drifted
    // while the value stayed correct.
    if (!this._defVocabJourneyWarm) {
      this._defVocabJourneyWarm = true;
      import('../../js/brain/grade-vocabulary.js')
        .then((m) => m.fullJourneyVocabularyStats())
        .then((s) => { this._defVocabJourneyTotal = s && s.unique ? s.unique : null; })
        .catch(() => { this._defVocabJourneyWarm = false; });   // retry on next state read
    }
    // Theta phase (single scalar in [0, 1]).
    const tickCounter = (cortex && cortex._tickCounter) || 0;
    const thetaPeriod = (cortex && cortex.thetaPeriod) || 167;
    const thetaPhase = (tickCounter % thetaPeriod) / thetaPeriod;
    return {
      // M.21 dictionary API
      // Boolean result of the boot dictionary smoke test. true = PASS,
      // false = FAIL, null = pending (not yet fired). Dashboard reads
      // === true / === false to color the API SMOKE TEST status panel.
      smokeTestPassed: typeof this._dictionarySmokeTestResult === 'boolean' ? this._dictionarySmokeTestResult : null,
      cache: cacheStats,
      kVocabPrefetched: cortex ? !!cortex._kVocabPrefetched : false,
      // Full K→PhD journey total (unique words across all 19 grade lists);
      // null until the one-time async warm completes — never an invented
      // stand-in number.
      kVocabTotal: this._defVocabJourneyTotal || null,
      // ⚠ THIS IS A COUNT OF WORDS, NOT OF DEFINITIONS, and it is paired with a
      //   word denominator. The dashboard labelled the pair "defs taught" and
      //   that was wrong in KIND, not by a little: `_definitionTaughtWords` is a
      //   Set keyed by word, so a word with 32 senses advances it by one.
      kVocabTaught: kvocabTaught,
      // WORDS SHE TOOK IN HERSELF — met in what was said to her (or asked
      // about by the person), looked up, and made hers; or asked about by HER
      // and told. Kept apart from the count above, which is words a lesson
      // handed her. `waitingToAsk` = words the dictionary had nothing for,
      // which she has yet to ask about.
      newWords: (() => {
        const m = cortex && cortex._newWordsTakenIn;
        let lookedUp = 0, asked = 0, doubted = 0, last = null;
        if (m instanceof Map) for (const [w, v] of m) {
          if (v && v.how === 'asked') asked++; else lookedUp++;
          if (v && v.doubted === true) doubted++;
          if (v && (!last || v.at > last.at)) last = { word: w, how: v.how, at: v.at };
        }
        const st = this._newWordStats || {};
        return {
          total: m instanceof Map ? m.size : 0, lookedUp, asked,
          // of those asked: an answer that weighed like words picked at random,
          // taken at a quarter and to be opened again when she meets the word
          doubted,
          waitingToAsk: Array.isArray(this._wordsToAskAbout) ? this._wordsToAskAbout.length : 0,
          // since this start: words noticed in what was said to her · refused as not English
          noticed: st.queued || 0, refused: st.refused || 0, last,
        };
      })(),
      // ⭐ THE ACTUAL NUMBER OF MEANINGS BOUND, cumulative, and deliberately
      //   WITHOUT a denominator — the journey's definition total is not knowable
      //   ahead of time, because how many senses a word has is only discovered
      //   by asking the dictionary (measured live: "set" 91, "take" 65, "old"
      //   32, "any" 10). Any "A of X" here would require inventing X.
      definitionSensesBound: (cortex && cortex._definitionSensesBound) || 0,
      // M.22 K-wiring assertion
      kwiring: kwiring ? { ok: kwiring.ok, gaps: (kwiring.gaps || []).slice(0, 5) } : null,
      // M.23 cortical microstructure
      numColumns: cortex ? cortex.numColumns || 0 : 0,
      columnSize: cortex ? cortex.columnSize || 0 : 0,
      layerCounts,
      hubCount,
      hubFraction: cortex && cortex.size ? (hubCount / cortex.size) : 0,
      thetaPhase,
      gammaScale: cortex ? (cortex._gammaLrScale || 1) : 1,
      phiProxy: this.phiProxy || 0,
      // ⚠ Φ CAN PIN AT ITS FLOOR AND `phiProxy` ALONE CANNOT SAY SO.
      // computePhi() is binary entropy of the spiking PROPORTION: it peaks
      // at p=0.5 and collapses as firing gets sparse, and H(0.01)=0.081 is
      // below the 0.1 floor Ψ applies. A pinned Φ reads as a healthy 0.1
      // forever. These two fields are what let the board answer "is Φ
      // actually modulating anything?" as a READ instead of an inference.
      //   phiState: 'live' | 'floored' | 'error' | 'unmeasured'
      phiRaw: (typeof this.phiRaw === 'number') ? this.phiRaw : null,
      phiState: this.phiState || 'unmeasured',
      // PHISCALE.1 — the ADAPTIVE reference Φ̂ is divided by, and the resulting
      // normalised value. Published together so the chain is legible as
      // raw → ref → normalised; a normaliser that only lived in the function
      // computing it would be a hidden number deciding a headline quantity.
      // ⚠ `phiScaleRef` climbing while `phiNorm` stays near 1.0 means the scale
      // is chasing her, not measuring her — worth seeing.
      phiScaleRef: (typeof this.phiScaleRef === 'number') ? this.phiScaleRef : null,
      phiNorm: (typeof this.phiNorm === 'number') ? this.phiNorm : null,
      // ── ENDO — the endocrine layer + the glands that drive it.
      // Rendered BY NAME, so every field below needs its row; a field with
      // no row ships dark no matter how correct it is.
      // ⛔ `null` here means the layer is ABSENT, which is a different claim
      // from "present and resting". Resting reports chemicals with real
      // levels; absent reports nothing at all.
      endocrine: this._endocrineSnapshot ? {
        chemicals: this._endocrineSnapshot.chemicals,
        chronicLoad: this._endocrineSnapshot.chronicLoad,
        stress: this._endocrineSnapshot.stress,
        // ⛔ BOARDPARITY.1 — THESE THREE WERE PRODUCED, READ BY THE PANEL, AND
        // NEVER FORWARDED. The same producer/consumer name failure as
        // `meanVoltage`, and it did not read as an empty row: the renderer
        // defaults `allostatic` to `{}`, so the load row rendered a healthy
        // `0.000/0.6 (restore α 0.0000)` for the one quantity that says whether
        // adversity is accumulating — a reassuring zero for a live number. The
        // cycle row was gated on the field's presence and so never drew at all
        // (phase, cycles elapsed, and the progesterone-withdrawal derivative
        // all invisible), and `puberty` rendered the literal `? (age ?)` with
        // its amber `unknown` branch unreachable — the branch that exists
        // specifically so an unread age cannot read as childhood.
        puberty: this._endocrineSnapshot.puberty,
        cycle: this._endocrineSnapshot.cycle,
        allostatic: this._endocrineSnapshot.allostatic,
        scheduledCount: this._endocrineSnapshot.scheduledCount,
        contributions: this._endocrineSnapshot.contributions,
        counters: this._endocrineSnapshot.counters,
        // Whether the NUCLEI were consulted this tick. Distinguishes "the
        // glands were quiet" from "the glands were never asked".
        glandsConsulted: this._endocrineSnapshot.glandsConsulted === true,
        glands: this._endocrineSnapshot.glands || null,
        nuclei: (this.glands && typeof this.glands.snapshot === 'function')
          ? this.glands.snapshot().nuclei : null,
        lastError: this._endocrineErr || null,
      } : null,
      // ── INTRO — the introspective drive, rendered BY NAME.
      // ⛔ `criteria` is the honest half: INTRO.10 demanded falsifiable
      // measures agreed BEFORE the build, and these are them — kinds
      // actually produced, repeats counted, the inward/outward split as
      // observed counts. A drive that has produced nothing reads
      // `unmeasured` on every one of them rather than a reassuring zero.
      introspection: (this.introspection && typeof this.introspection.snapshot === 'function')
        ? (() => {
            const s = this.introspection.snapshot();
            return {
              live: s.live,
              counters: s.counters,
              // Whether the rumination BOUND is currently holding her back —
              // visible, so "rumination is bounded" is a field read.
              rumination: s.rumination,
              criteria: s.criteria,
              lastArmed: this._lastIntrospectiveGap || null,
              // ⛔ Whether the SOURCE has anything in it. A starved source
              // must name itself — otherwise "no questions" reads as "she
              // just is not introspective right now" when the truth is that
              // nothing can reach her. That is the exact way the first cut
              // of this feature would have hidden.
              source: this._introEpisodeStats || { candidates: 0, state: 'unmeasured', at: null },
              lastError: this._introspectionErr || null,
            };
          })()
        : null,
      // Speech health: how much of what she was taught to say she already
      // says (`readout`), the reject-to-silence coherence-floor stats and the
      // best-of-N rerank stats.
      speechHealth: (() => {
        try {
          // ⛔ THE NUMBER THAT STOOD HERE WAS THE BOOT-TIME COPY. It sampled the
          // host's copy of the card-held sem → word_motor matrix, which the
          // card trained and the host never saw again: it read `meanAbs 0.0604 /
          // maxAbs 0.1` from the first minute of a walk to the last and reported
          // that as her speech margin.
          //
          // ⭐ What is published now is counted where speech is taught. Every
          // speech lesson asks "would she already say this word here?" before it
          // changes anything, so the share that was already right is a direct
          // read of how much of what she was taught she can say:
          //   taught        teach steps since boot
          //   saidAlready   of those, she already said the taught word
          //   corrections   weight changes made (0 when she was already right)
          //   pushes        "not this word, here" corrections
          //   says          words read off the readout (spoken or probed)
          // plus the table's size. Read once per broadcast; a few field copies.
          const sep = {};
          const _rd = cortex && cortex._speechReadout;
          if (_rd) {
            const s = _rd.summary();
            sep.readout = {
              taught: s.teaches,
              saidAlready: s.alreadyRight,
              saidAlreadyPct: s.teaches > 0 ? Number((100 * s.alreadyRight / s.teaches).toFixed(1)) : 0,
              corrections: s.corrections,
              pushes: s.pushes,
              says: s.says,
              taughtUnits: s.taughtUnits,
              units: s.units,
              weights: s.entries,                 // (unit, word) weights held — size follows what she learned
              moments: s.moments,                 // taught moments kept for rehearsal
              momentsSeen: s.momentsSeen,         // distinct moments ever taught
              rehearsed: s.rehearsed,             // old moments gone back over
              rehearsalFixes: s.rehearsalFixes,   // of those, how many a later lesson had disturbed
              megabytes: Number((s.bytes / 1048576).toFixed(1)),
            };
          }
          const cf = cortex && cortex._coherenceFloorStats;
          const rr = cortex && cortex._coherenceRerankStats;
          return {
            readout: sep.readout || null,
            coherenceFloor: cf ? { total: cf.total || 0, rejected: cf.rejected || 0, rejectRate: cf.total ? Number((cf.rejected / cf.total).toFixed(3)) : 0 } : null,
            rerank: rr ? { calls: rr.calls || 0, reranked: rr.reranked || 0 } : null,
          };
        } catch { return null; }
      })(),
      // GlobalWorkspace ignition snapshot (O.15) — current broadcast
      // label/value, ignition rate (broadcasts per tick), recent
      // history capped 8 most-recent entries. Surfaces whether GW
      // is actually firing or sitting subthreshold.
      workspace: this.globalWorkspace && typeof this.globalWorkspace.getStats === 'function'
        ? (() => {
            try {
              const s = this.globalWorkspace.getStats();
              const hist = Array.isArray(s.recentBroadcasts)
                ? s.recentBroadcasts.slice(-8)
                : (Array.isArray(this.globalWorkspace._ignitionHistory)
                    ? this.globalWorkspace._ignitionHistory.slice(-8) : []);
              return {
                currentLabel: s.currentBroadcast?.label || null,
                currentValue: s.currentBroadcast?.value || 0,
                ignitionRate: s.ignitionRate || 0,
                ignitions: s.ignitions || 0,
                ticksTotal: s.ticksTotal || 0,
                history: hist.map(h => ({
                  label: h.label || '',
                  value: typeof h.value === 'number' ? h.value : 0,
                })),
              };
            } catch { return null; }
          })()
        : null,
      // Predictive coding error state (O.16). lastError is the current
      // mean-abs spike error; history is the 32-sample ring buffer
      // already maintained by cluster.step() — exposed straight to
      // the dashboard for the sparkline trend.
      predictionError: cortex
        ? {
            last: cortex._lastPredictionError || 0,
            history: Array.isArray(cortex._predictionErrorHistory)
              ? cortex._predictionErrorHistory.slice(-32) : [],
          }
        : null,
      // Definition learning rate (O.18) — words/hour rolling rate
      // from the timestamps ring buffer populated by
      // _teachWordDefinition. Reads oldest + newest within the buffer
      // window to avoid edge bias.
      // DEFRATE.1 — the 114.19ek rolling-1hr computation now lives in ONE
      // place (`_defsLearnedPerHour`) and both consumers call it. This copy
      // was the CORRECT one; the profiling copy read the wrong owner and could
      // only ever report 0, which is precisely what two divergent copies of a
      // "simple" derivation buy you.
      defsLearnedPerHour: this._defsLearnedPerHour(),
      // M.24 _definitionTaughtWords counter (already in kVocabTaught above).
    };
  },

  /**
   * Bounded WS backpressure snapshot for the dashboard pressure panel.
   * Reads counters maintained by `_sparseSendBinary` (drops after
   * safety-timeout, successful drain absorbs, OS ENOBUFS bursts) plus
   * live `_gpuClient.bufferedAmount` and a rolling drops/sec rate.
   *
   * Drops/sec is computed from a 60-sample ring buffer of (ts, drops)
   * snapshots — current minus oldest divided by elapsed seconds. Cap
   * the buffer to keep memory bounded across long brain runs.
   */
  _getWsPressureState() {
    const now = Date.now();
    const ws = this._gpuClient;
    const bufferedAmount = (ws && typeof ws.bufferedAmount === 'number') ? ws.bufferedAmount : 0;
    const drops = this._wsDroppedCount || 0;
    const absorbs = this._wsAbsorbedCount || 0;
    const enobufs = this._wsEnobufsCount || 0;
    if (!this._wsRateBuffer) this._wsRateBuffer = [];
    const buf = this._wsRateBuffer;
    buf.push({ ts: now, drops });
    while (buf.length > 60) buf.shift();
    let dropRatePerSec = 0;
    if (buf.length >= 2) {
      const oldest = buf[0];
      const dt = (now - oldest.ts) / 1000;
      if (dt > 0) dropRatePerSec = Math.max(0, (drops - oldest.drops) / dt);
    }
    return {
      bufferedAmount,
      bufferedAmountMB: bufferedAmount / (1024 * 1024),
      // Source-of-truth: BUFFERED_AMOUNT_DROP_THRESHOLD inside
      // _sparseSendBinary. Mirrored here so the dashboard can render
      // the threshold line on the buffer-amount bar.
      thresholdMB: 500,
      drops,
      absorbs,
      enobufs,
      // TU.25.A — teach-Hebbian ops shed at the soft cap (fire-and-forget
      // frames dropped instantly under saturation instead of stacking the
      // buffer; CPU authoritative, shadow re-converges via auto-resync).
      sheds: this._wsShedCount || 0,
      // TU.28.2 — per-stream saturation attribution. patternSheds counts
      // teach-pattern JSON frames (write_spike_slice / write_current_slice /
      // clear_spike_region) dropped by the TU.28.1 gate — the stream that
      // previously had NO guard and grew the buffer to GB scale. mirrorSheds
      // counts replica-mirror frames skipped at a saturated replica socket.
      // Split out from `sheds` (hebbian ops) so the dashboard/public-state
      // shows WHICH stream is saturating at a glance.
      patternSheds: this._wsPatternShedCount || 0,
      // GPU-ONLY CONSEQUENCE (2026-08-15). A shed pattern frame is no longer
      // free: the bound-Hebbian dispatch reads its pre/post out of the very
      // buffer these frames write, so a shed marks the lane stale and the
      // dependent Hebbian is SUPPRESSED rather than fired on the previous
      // iteration pattern. This counter is the teaching that cost us - it
      // belongs on screen, not in a rate-limited console line.
      hebbianSuppressedStale: this._hebbianSuppressedStale || 0,
      patternLaneStale: !!this._patternLaneStale,
      mirrorSheds: this._wsMirrorShedCount || 0,
      dropRatePerSec,
      wsConnected: !!(ws && ws.readyState === 1),
      // GPU shadow dirty flag — read from cortexCluster._gpuShadowDirty,
      // the SINGLE flag the gpu_init re-confirm handler + /resync path
      // actually clear. The old read was a brain-level `_gpuShadowDirty`
      // that shed/drop paths set but NO code path ever cleared, so the
      // dashboard DIRTY banner latched ON after the first shed and the
      // manual Re-sync button appeared dead even when the re-upload
      // completed. Now DIRTY truthfully flips clean the moment the donor
      // re-confirms cortex gpu_init after a resync. Last drop timestamp
      // lets dashboard render "12s ago" / "no drops since boot" without
      // each panel computing its own.
      gpuShadowDirty: !!(this.cortexCluster && this.cortexCluster._gpuShadowDirty),
      lastDropTs: this._wsLastDropTs || 0,
      // RH.3r (v0.3.15) — per-frame-type outbound teach telemetry: frames +
      // bytes per SPRS type (t3 hebbian arrays, t7 spike writes, t8 current
      // writes, t9 clears, t12 repeats) plus the bytes repeat compression
      // avoided shipping. The wire river's composition is READ here now,
      // never again inferred from average message sizes.
      teachOutByType: this._teachOutByType || null,
      teachOutBytesSaved: this._teachOutBytesSaved || 0,
      repeatTeach: !!this._repeatTeachOk,
      // Broadcast pipeline profile (2026-08-17) — 10fps loop cost split
      // (state build vs stringify+send) so the event-loop backlog that
      // taxes every teach-chain yield is decomposed from the field.
      // + sections: cumulative ms per getState section (the lap timers) —
      // the per-call remainder is named here, never re-theorized.
      bcast: (this._bcastProf || this._gsSections)
        ? { ...(this._bcastProf || {}), sections: this._gsSections || null }
        : null,
    };
  },
};

module.exports = { SERVER_STATE_MIXIN, GRADE_LADDER, GRADE_AGE, normalizeGradeKey };
