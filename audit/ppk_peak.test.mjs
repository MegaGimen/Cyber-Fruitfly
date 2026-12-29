import assert from 'node:assert/strict'
import test from 'node:test'
import { UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { transduceWater } from '../thirst_circuit/water_transduction.mjs'
import { terminalFit } from '../thirst_circuit/ppk_transfer.mjs'
import parameters from '../thirst_circuit/ppk_transfer.json' with { type: 'json' }
import bins from '../dew/bins.json' with { type: 'json' }
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, x + ' vs ' + y)
const tick = (q, p, l, cut) => transduceWater(q, 0, p, l, 1, 0.01, cut)
test('A single peak reference preserves maximum labellar stimulation. It cannot prolong a dry stimulus or alter any receptor bin.', () => {
  const r0 = Math.max(...bins.corrected)
  for (const edge of [false, true]) {
    const cut = { onsetPpk: true, terminalBoundary: edge }
    const k = edge ? parameters.edgeHz : parameters.halfFrequencyHz
    const x = new UnifiedLocalCircuit().gustation,
      y = new UnifiedLocalCircuit().gustation
    let dose = 0,
      raw = 0
    for (let i = 0; i < 200; i++) {
      tick(x, 0, 1, cut)
      tick(y, 0, 1, { directPpk: true })
      near(x.waterTerminals[2], y.waterTerminals[2])
      const r = bins.corrected[Math.floor(i / 20)]
      near(x.waterTerminals[2], r / 100)
      near(x.waterRelease[0], (r * (k + r0)) / (k + r) / 100)
      assert.ok(100 * x.waterRelease[0] <= r0 + 1e-10)
      dose += x.waterRelease[0]
      raw += r / 100
    }
    assert.ok(dose > raw)
    near(dose / 20, bins.corrected.reduce((s, r) => s + (r * (k + r0)) / (k + r), 0) / 100)
    tick(x, 0, 0, cut)
    assert.equal(x.waterRelease[0], 0)
    tick(x, 0, 1, { ...cut, ppk28: true })
    assert.equal(x.waterRelease[0], 0)
    near(terminalFit(r0 / 100, cut), r0 / 100)
  }
})
test('Total peak-referenced input and its sparse-fiber alternative use no terminal drive after removal and never modify tarsal current', () => {
  for (const sparsePpk of [true, false]) {
    const q = new UnifiedLocalCircuit().gustation,
      u = new UnifiedLocalCircuit().gustation
    const cut = { onsetPpk: true, sparsePpk }
    for (let k = 0; k < 250; k++) {
      tick(q, 1, 0, cut)
      tick(u, 1, 0, { directPpk: true })
      near(q.waterRelease[0], u.waterRelease[0])
    }
    tick(q, 0, 0.25, cut)
    near(q.waterRelease[0], sparsePpk ? 0.25 * terminalFit(0.5442, cut) : terminalFit(0.5442 * 0.25, cut))
    tick(q, 0, 0, cut)
    assert.equal(q.waterRelease[0], 0)
  }
})
