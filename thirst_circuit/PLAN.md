# Thirst Solo Local Neural-Circuit Feasibility Plan

## Core Principle

Keep neurophysiology (real MaleCNS cell identities, directed synapse counts, internal feedback, predicted neurotransmitters, estimated physiological efficacies, membrane potentials, time constants, synaptic depletion, and receptor modulation) and body/environment physics (humidity, odor, mechanics, contact valves, water/energy conservation). Remove artificial behavioral decision formulas rather than renaming them, re-tuning them, or hiding them in sensors or muscles.

## Scope of Phase 1 (Isolated Trial Directory)

Phase 1 runs in `thirst_circuit/` without modifying `integrated/room.mjs`, `endocrine/brain.mjs`, `motor/water.mjs`, `motor/periphery.mjs`, or `habitat/sense.mjs`. The published `fec83df` baseline remains untouched for exact comparison.

### Retired Artificial Decision Formulas (Targeted in Phase 1)

| Priority | Location | Old Formula | Status in Phase 1 Candidate |
|---|---|---|---|
| 1 Feeding/Drinking | `integrated/room.mjs` | `b.rawMN9 = Math.max(b.rawMN9, state.spikeDrive)` | Isolated & replaced |
| 1 Feeding/Drinking | `endocrine/brain.mjs` `oral()` | `sugarGain = 1 - s.biT**2`, `fire(this.hunger + 0.48*this.mn - ...)`, `acceptance = drive²/(drive² + 0.24²)`, `waterDrive + sugarDrive` | Isolated & replaced |
| 1 Feeding/Drinking | `motor/water.mjs` | `17 * foot` direct tarsal water injection into MN9/MN4 | Isolated & replaced |
| 2 Hygrotaxis/Exploration | `motor/periphery.mjs` | `(8 + 110 * janu / (0.06 + moist)) * opponent`, `exp(-3.5 * (food + goal + janu))` explore suppression | Isolated & replaced |
| 2 Tarsal Sugar Turn | `motor/periphery.mjs` + `endocrine/brain.mjs` | `1.45 * m.sugarTurn` hunger-independent lateral steering | Isolated & replaced |

### Still Unreplaced Legacy Dependencies (Explicitly Deferred to Priorities 3–4)

- Priority 3: wall avoidance (`wallR - wallL`), forward/brake locomotor formulas, flight initiation/wing recruitment, gait lookup.
- Priority 4: mushroom-body memory steering (`recall`), sleep/rest competition (`rest`), P1 courtship weighting, reproductive gating.

## Strict Signal Separation in Recorders

Every recorder separates three distinct quantities:
1. **Real spiking counts** from the MaleCNS local graph (`a.palate.primary.counts`, `total`, efferent MN9/MN4/MN6/MN7/MN8 spikes).
2. **Reduced physiological / endocrine states** (`s.thirst`, `a.endocrine.isn`, `s.biT`, `a.h.insulin`, `a.h.akh`, `b.hunger`, `b.gustatory`, `s.humidity`, `s.tarsal`, `s.waterFoot`, `s.waterLips`, `s.sweet`).
3. **Legacy artificial decision readouts** (`1 - biT**2`, `fire(hunger...)`, `acceptance`, `17 * foot`, `m.janu`, `m.turn`, `1.45 * m.sugarTurn`, `m.explore`).

## Falsification Criteria

1. Baseline recorder must reproduce `fec83df`:
   - `thirstSolo` (seed 4119, 60 s): `nearMs = [0, 51440, 0]`, first tarsal sugar at `3520 ms`, `3378` positive tarsal sugar steps, `0` lip hits, `0` intake, end `bodyWater ≈ 0.58983`.
   - `thirstSolo_oralBiT0` (10 s short window, no water taste input): peak `mn ≈ 0.00462`, `0` lip hits.
2. Any candidate circuit must pass:
   - **No shortcut**: realistic water-vapor evaporation from juice (no zero-evaporation flag), no timeout turns, no dish-specific logic.
   - **Bypass-leakage test**: scrambling all retired formula outputs yields bit-identical trajectories, neural counts, and intake.
   - **Conservation**: `w.maxError < 1e-5` and body-water mass balance `< 1e-5 nL`.
   - **Cut/reconnection**: cutting key sensory/neural projections alters the expected intermediate signal; reconnecting restores bit-identical output.
   - **Honest generalization**: report all outcomes (including failures, non-triggers, deaths, and latency) on 10 fresh held-out seeds, alternative layouts, sucrose concentration sweep, and hunger × thirst grid without post-hoc retuning.
