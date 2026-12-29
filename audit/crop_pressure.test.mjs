import test from 'node:test'
import assert from 'node:assert/strict'
import {
  distention,
  senseCrop,
  ipcInflation,
  oldStretch,
  hydraulicLimit,
} from '../thirst_circuit/crop_pressure.mjs'
import { UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { mean } from '../motor/connect.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' ' + y)
const group = {
  glucose: 0.5,
  isn: new Float64Array(4),
  prwIn: new Float64Array(1),
  prw: new Float64Array(4),
  ipc: new Float64Array(16),
}
const load = (volume, cuts = {}) => {
  const c = new UnifiedLocalCircuit(),
    endo = structuredClone(group)
  c.initEndocrine(endo)
  const a = { digest: { crop: volume / 150 }, thermal: { fluid: {}, water: 0.94 }, h: { akh: 0.5 } }
  for (let i = 0; i < 200; i++) c.stepEndocrine(a, endo, cuts)
  for (let k = 0; k < 16; k++) {
    const i = c.endoIpcLocal[k]
    assert.equal(c.v[i], c.vMean[i])
    assert.equal(c.v[i], endo.ipc[k])
  }
  close(c.ipcActivity, mean(endo.ipc))
  assert.equal(c.cropSensor.samples, 200)
  return { v: c.ipcActivity, curr: c.cropSensor.opening, rates: endo.ipc }
}
test('the mechanical response and independent hydraulic limit are not the meal-size sigmoid', () => {
  for (const v of [0, 100, 133, 180, 200]) {
    assert.equal(distention(v), 0)
    assert.equal(oldStretch({ native: true, crop: v / 150 }, {}), 0)
  }
  assert.ok(oldStretch({ native: true, crop: 133 / 150 }, { oldCropGate: true }) > 0.4)
  close(distention(225), 0.5)
  close(distention(250), 1)
  close(distention(300), 1)
  assert.equal(hydraulicLimit(), 374)
  assert.equal(hydraulicLimit({ lowStorage: true }), 339)
  assert.equal(hydraulicLimit({ highStorage: true }), 409)
  assert.equal(load(300, { highStorage: true }).v, load(300, { lowStorage: true }).v)
})
test('the same 16 registered cells read input; lesion, subgroup range and recovery', () => {
  const v = load(0),
    p = load(225),
    peak = load(250),
    ko = load(250, { Piezo: true }),
    off = load(250, { IPC: true })
  assert.ok(v.v < p.v && p.v < peak.v)
  close(peak.curr, 6.5 / 20.5)
  assert.deepEqual(v.rates, ko.rates)
  assert.deepEqual(v.rates, load(250, { ipcStretch: true }).rates)
  assert.deepEqual(v.rates, load(250, { oldCropGate: true }).rates)
  assert.equal(off.v, 0)
  assert.ok(load(250, { sixPiezoIPC: true }).v < peak.v && load(250, { sevenPiezoIPC: true }).v > peak.v)
  assert.deepEqual(peak.rates, load(250).rates)
  const focal = load(250, { bodyIds: [10758] })
  assert.equal(focal.rates[0], 0)
  assert.deepEqual(focal.rates.slice(1), peak.rates.slice(1))
})
test('sensor does not write the taste, hormone, supply or behaviour variables', () => {
  const q = { samples: 0, increment: new Float64Array(16) }
  const a = {
    digest: { crop: 250 / 150 },
    stimulus: { waterLips: [1, 0], sweetLips: [0, 1] },
    h: { insulin: 0.17 },
    drive: { leg: 0 },
  }
  const original = structuredClone(a)
  senseCrop(q, a, {})
  const x = ipcInflation(q, 5, 0.4)
  close(x, 0.4 + q.opening * 0.6)
  assert.deepEqual(a, original)
})
