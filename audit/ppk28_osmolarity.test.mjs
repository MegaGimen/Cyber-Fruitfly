import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom, ppk28Response } from '../thirst_circuit/candidate.mjs'
import { tasteState } from '../thirst_circuit/gustation.mjs'
import { enableTail } from '../thirst_circuit/water_tail.mjs'
import { recurrentWater } from '../thirst_circuit/water_recovery.mjs'
import { transduceWater } from '../thirst_circuit/water_transduction.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { prepare } from '../integrated/scenes.mjs'

test('ppk28Response is hypo-osmotic and strictly silenced at hyperosmotic >= 0.4 M; priorPpk28Tail preserves legacy tail', () => {
  assert.equal(ppk28Response(0), 1)
  assert.equal(ppk28Response(-0.1), 1)
  assert.ok(ppk28Response(0.08) > ppk28Response(0.1))
  assert.ok(ppk28Response(0.1) > ppk28Response(0.2))
  assert.ok(ppk28Response(0.2) > 0)
  assert.equal(ppk28Response(0.4), 0)
  assert.equal(ppk28Response(0.5), 0)
  assert.equal(ppk28Response(1.0), 0)
  assert.equal(ppk28Response(0, { ppk28: true }), 0)
  assert.equal(ppk28Response(0, { taste: true }), 0)
  for (const m of [0.08, 0.2, 0.4, 0.5, 1.0]) {
    const legacy = 1 / (1 + (m / 0.08) ** 2)
    assert.ok(Math.abs(ppk28Response(m, { priorPpk28Tail: true }) - legacy) < 1e-12)
  }
})

test('20 s exposure to 1.0 M sucrose does not falsely deplete wetFast/wetSlow; priorPpk28Tail reproduces depletion', () => {
  const mk = () => {
    const q = tasteState()
    enableTail(q)
    recurrentWater(q)
    return q
  }
  const clean = mk()
  const legacy = mk()
  const rClean = ppk28Response(1.0)
  const rLegacy = ppk28Response(1.0, { priorPpk28Tail: true })
  assert.equal(rClean, 0)
  assert.ok(rLegacy > 0)
  for (let k = 0; k < 2000; k++) {
    transduceWater(clean, 0, rClean, rClean, 1, 0.01, {})
    transduceWater(legacy, 0, rLegacy, rLegacy, 1, 0.01, { priorPpk28Tail: true })
  }
  // Falling edge triggers dryInterval() which transfers elapsed wetTotalMs into wetFast/wetSlow.
  transduceWater(clean, 0, 0, 0, 1, 0.01, {})
  transduceWater(legacy, 0, 0, 0, 1, 0.01, { priorPpk28Tail: true })
  for (let i = 0; i < 4; i++) {
    assert.equal(clean.wetFast[i], 1)
    assert.equal(clean.wetSlow[i], 1)
  }
  assert.ok(legacy.wetFast[0] < 0.5, `expected legacy wetFast depletion, got ${legacy.wetFast[0]}`)
})

test('thirstSolo 4119 (35 s) recovers real lip water contact and pure-water drinking without losing sugar intake', () => {
  function run(cut) {
    const cfg = prepare('thirstSolo')
    cfg.seed = 4119
    const w = new CandidateRoom(cfg, { cut })
    const a = w.flies[0]
    let waterLipMs = 0
    for (let k = 0; k < 3500; k++) {
      w.step()
      if (Math.max(...a.stimulus.waterLips) > 0.05) waterLipMs += 10
    }
    return { waterNL: a.stats.waterNL, foodNL: a.stats.foodNL, waterLipMs }
  }
  const fixed = run({})
  const legacy = run({ priorPpk28Tail: true })
  assert.ok(fixed.waterLipMs > 200, `expected waterLipMs > 200, got ${fixed.waterLipMs}`)
  assert.ok(fixed.waterNL > 2, `expected waterNL > 2, got ${fixed.waterNL}`)
  assert.ok(fixed.foodNL > 40, `expected foodNL > 40, got ${fixed.foodNL}`)
  assert.equal(legacy.waterNL, 0)
  assert.equal(legacy.waterLipMs, 0)
})

test('Live oral-fluid state survives checkpoint save/restore bit-identically during active drinking', () => {
  const init = () => ({ w: new CandidateRoom(prepare('pool')) })
  const a = init()
  for (let k = 0; k < 22; k++) a.w.step()
  const fa = a.w.flies[0], ca = fa.thirstCandidate.circuit
  assert.ok(ca.motif.volumeNL > 0, `expected motif.volumeNL > 0 at 220ms, got ${ca.motif.volumeNL}`)
  assert.ok(fa.stats.waterNL > 0, `expected waterNL > 0 at 220ms, got ${fa.stats.waterNL}`)

  const b = restoreCandidate(saveCandidate(a, 'oral-fluid'), init, 'oral-fluid')
  const fb = b.w.flies[0], cb = fb.thirstCandidate.circuit
  for (let k = 0; k < 20; k++) {
    a.w.step()
    b.w.step()
    assert.deepEqual(ca.v, cb.v)
    assert.equal(ca.motif.volumeNL, cb.motif.volumeNL)
    assert.equal(fa.stats.waterNL, fb.stats.waterNL)
    assert.equal(fa.brain.mouth.hinge, fb.brain.mouth.hinge)
    assert.deepEqual(fa.brain.mouth.lab, fb.brain.mouth.lab)
  }
})
