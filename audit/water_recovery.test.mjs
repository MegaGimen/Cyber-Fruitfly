import test from 'node:test'
import assert from 'node:assert/strict'
import { tasteState } from '../thirst_circuit/gustation.mjs'
import { enableTail } from '../thirst_circuit/water_tail.mjs'
import { recurrentWater, footHz } from '../thirst_circuit/water_recovery.mjs'
import { transduceWater } from '../thirst_circuit/water_transduction.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, x + ' differs from ' + y)
const unit = (legacy = false) => {
  const q = tasteState()
  enableTail(q)
  if (!legacy) recurrentWater(q)
  return q
}
const tick = (q, leg, lip, cut = {}, dt = 0.01) => transduceWater(q, 0, leg, lip, 1, dt, cut)
test('5b first second agrees with pooled W-cell controls, labellum keeps the measured waveform', () => {
  const a = unit(),
    b = unit(true)
  let spikes = 0
  for (let j = 0; j < 200; j++) {
    tick(a, 1, 1)
    tick(b, 1, 1)
    close(a.waterTerminals[2], b.waterTerminals[2])
    if (j < 100) spikes += a.waterTerminals[0]
  }
  close(spikes, (26 * 23 + 29 * 8 + 23 * 22 + 26 * 7 + 24 * 8) / (23 + 8 + 22 + 7 + 8))
  close(spikes, footHz)
})
test('one unloaded frame cannot restore a held W-cell. Both sides and organs retain separate histories.', () => {
  const a = unit()
  tick(a, 1, 0)
  const fresh = a.waterRelease[0]
  for (let j = 1; j < 500; j++) tick(a, 1, 0)
  tick(a, 0, 0)
  assert.equal(a.waterRelease[0], 0)
  assert.ok(a.wetFast[0] < 0.001 && a.wetSlow[0] < 0.01)
  tick(a, 1, 0)
  assert.ok(a.waterRelease[0] < fresh * 0.2)
  transduceWater(a, 1, 1, 0, 1, 0.01, {})
  close(a.waterRelease[1], fresh)
  close(a.wetFast[2], 1)
  close(a.wetSlow[2], 1)
  tick(a, 0, 0, {}, 60)
  assert.ok(a.wetFast[0] >= 0.95 && a.wetSlow[0] >= 0.95)
  tick(a, 1, 0)
  assert.ok(a.waterRelease[0] >= 0.95 * fresh && a.waterRelease[0] < fresh)
})
test('contact interruption variants, archived route and the water receptor lesion remain independently removable', () => {
  const a = unit(),
    b = unit(true),
    c = unit()
  for (let j = 0; j < 1500; j++) {
    const touch = +(j % 8 < 5)
    tick(a, touch, 1, { oldWetContacts: true })
    tick(b, touch, 1)
    tick(c, touch, 1, { ppk28: true })
    assert.deepEqual(a.waterRelease, b.waterRelease)
    assert.equal(c.waterRelease[0], 0)
  }
  const recover = (cut) => {
    const a = unit()
    for (let j = 0; j < 90; j++) tick(a, 1, 0, cut)
    tick(a, 0, 0, cut, 0.08)
    tick(a, 1, 0, cut)
    return a.waterRelease[0]
  }
  assert.ok(recover({ wetTwoMinute: true }) < recover({}))
  assert.ok(recover({}) < recover({ wetReverseKinetics: true }))
  assert.ok(recover({ wetReverseKinetics: true }) < recover({ immediateWaterRecovery: true }))
})
