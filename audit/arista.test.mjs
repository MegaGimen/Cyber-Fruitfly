import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acousticRate,
  acousticPerMs,
  receiverState,
  mechanicalStep,
  transduceSound,
  receiverHz,
  quality,
} from '../thirst_circuit/arista.mjs'
const tau = 2 * Math.PI
const dt = 1 / acousticRate
test('sampled solution agrees with an independent numerical integration of the receiver', () => {
  const state = receiverState()
  const w = tau * receiverHz
  let pos = 0,
    speed = 0
  for (let step = 0; step < 500; step++) {
    const air = Math.sin(0.38 * step) + Math.cos(0.17 * step)
    const accel = (x, v) => ((air - v) * w) / quality - w * w * x
    const h = dt / 16
    for (let k = 0; k < 16; k++) {
      const ax = speed,
        av = accel(pos, speed)
      const bx = speed + (h * av) / 2,
        bv = accel(pos + (h * ax) / 2, bx)
      const cx = speed + (h * bv) / 2,
        cv = accel(pos + (h * bx) / 2, cx)
      const dx = speed + h * cv,
        dv = accel(pos + h * cx, dx)
      pos += (h * (ax + 2 * bx + 2 * cx + dx)) / 6
      speed += (h * (av + 2 * bv + 2 * cv + dv)) / 6
    }
    mechanicalStep(state, air)
    assert.ok(Math.abs(state.velocity - speed) < 1e-9 && Math.abs(state.displacement - w * pos) < 1e-9)
  }
})
function tone(hz, phase = 0) {
  const s = receiverState(),
    wave = new Float64Array(acousticPerMs)
  let inPower = 0,
    outPower = 0,
    joB = 0
  for (let ms = 0; ms < 1100; ms++) {
    for (let i = 0; i < wave.length; i++) wave[i] = Math.sin(tau * hz * (ms * wave.length + i) * dt + phase)
    const x = transduceSound(s, wave, 0, {})
    if (ms >= 100) {
      inPower += x
      outPower += s.velocity * s.velocity
      joB += s.current[1]
    }
  }
  return { inPower, outPower, joB }
}
test('no loss of a 500 Hz tone at zero phase and no alias of 800 Hz into 200 Hz', () => {
  const low = tone(200),
    high = tone(800),
    v = tone(500),
    q = tone(500, Math.PI / 2)
  for (const estimate of [low, high, v, q]) assert.ok(Math.abs(estimate.inPower - acousticRate * 0.5) < 1e-7)
  assert.ok(v.joB > 0 && q.joB > 0 && low.joB > high.joB)
  const peak = tone(receiverHz)
  assert.ok(peak.outPower > low.outPower && peak.outPower > high.outPower)
})
test('receiver relaxes without input and has no source of spontaneous motion', () => {
  const s = receiverState()
  for (let i = 0; i < 10; i++) assert.equal(mechanicalStep(s, 0), 0)
  mechanicalStep(s, 1)
  const energy = () => s.displacement ** 2 + s.velocity ** 2
  for (let i = 0; i < 640; i++) {
    const e = energy()
    mechanicalStep(s, 0)
    assert.ok(energy() <= e)
  }
  assert.ok(energy() < 1e-24)
})
