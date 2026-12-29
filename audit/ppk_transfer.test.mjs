import test from 'node:test'
import assert from 'node:assert/strict'
import { UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { terminalFit } from '../thirst_circuit/ppk_transfer.mjs'
import { transduceWater } from '../thirst_circuit/water_transduction.mjs'
import results from './ppk_terminal_time.json' with { type: 'json' }
const close = (x, y, e = 1e-10) => assert.ok(Math.abs(x - y) < e, x + ' differs from ' + y)
const unit = () => new UnifiedLocalCircuit().gustation
const tick = (q, l, r, cut = {}, side = 0) =>
  transduceWater(q, side, l, r, 1, 0.01, { ppkOptical: true, ...cut })
test('Fitted release keeps the measured number of impulses over 2 s without changing the electrode or opposite side', () => {
  for (const [cut, ref] of [
    [{}, results.major],
    [{ terminalBoundary: true }, results.boundary.at(-1)],
  ]) {
    const a = unit(),
      p = unit()
    let dose = 0,
      raw = 0
    for (let j = 0; j < 200; j++) {
      tick(a, 0, 1, cut)
      tick(p, 0, 1, { directPpk: true })
      close(a.waterTerminals[2], p.waterTerminals[2])
      const i = Math.floor(j / 20)
      close(a.waterTerminals[2] * 100, results.electrodeHz[i])
      close(a.labellarOutput[0] * 100, ref.fixedDoseHz[i], 1e-7)
      close(a.waterRelease[0], a.labellarOutput[0])
      assert.equal(a.waterRelease[1], 0)
      dose += a.waterRelease[0]
      raw += p.waterRelease[0]
    }
    close(dose, raw)
    assert.ok(ref.fixedDoseHz[0] < results.electrodeHz[0] && ref.fixedDoseHz[9] > results.electrodeHz[9])
  }
})
test('A foot does not inherit labellar saturation. A dry interval has no optical tail and does not renew either ending.', () => {
  const x = unit(),
    y = unit()
  for (let i = 0; i < 557; i++) {
    tick(x, 1, 0)
    tick(y, 1, 0, { directPpk: true })
    close(x.waterRelease[0], y.waterRelease[0])
    tick(x, 0, 1, {}, 1)
  }
  tick(x, 0, 0, {}, 1)
  assert.equal(x.waterRelease[1], 0)
  assert.equal(x.labellarOutput[1], 0)
  tick(x, 0, 1, {}, 1)
  assert.ok(x.waterRelease[1] > 0 && x.waterRelease[1] < terminalFit(results.electrodeHz[0] / 100, {}))
  for (const cut of [{ taste: true }, { ppk28: true }]) {
    tick(x, 1, 1, cut)
    assert.equal(x.waterRelease[0], 0)
    assert.equal(x.labellarOutput[0], 0)
  }
})
test('Dose is monotone, does not invent a response to zero, and has independent receptor and bath controls', () => {
  for (const cut of [{}, { terminalBoundary: true }, { sparsePpk: true }]) {
    let prev = -1
    const fresh = unit()
    for (let j = 0; j <= 100; j++) {
      const q = unit()
      tick(q, 0, j / 100, cut)
      assert.ok(q.waterRelease[0] > prev)
      if (!j) assert.equal(q.waterRelease[0], 0)
      prev = q.waterRelease[0]
    }
    fresh.ppkGain = 1.5
    tick(fresh, 0, 1, cut)
    close(fresh.waterRelease[0], 1.5 * prev)
  }
})
