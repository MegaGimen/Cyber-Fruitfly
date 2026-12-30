import test from 'node:test'
import assert from 'node:assert/strict'
import { Thorax } from '../motor/body.mjs'
import { family } from '../motor/flight.mjs'
import {
  forceReference,
  calciumAtFive,
  installFiber,
  detachFiber,
  tensionAt,
} from '../thirst_circuit/ifm_force.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { diskLab } from '../radial/disk.mjs'
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, a + ' vs ' + b)
const work = () => ({ body: new Thorax(), thirstCandidate: { wingPower: {} } })
test('Fiber tension at each independently reported pCa50 is half maximal, with the tabulated log slope', () => {
  for (const [name, k, h] of [
    ['static', 6.1, 2.62],
    ['stretchOne', 6.02, 2.53],
    ['stretchLarge', 5.88, 1.87],
  ]) {
    assert.deepEqual(forceReference[name], [k, h])
    const c = 10 ** (6 - k)
    close(tensionAt(c, name), 0.5)
    close(tensionAt(c / 2, name), 1 / (1 + 2 ** h))
    assert.equal(tensionAt(0, name), 0)
  }
})
test('Exactly five spikes per second reproduce the derived steady calcium reference. Isolated DLM or DVM cannot synthesize coactivation', () => {
  for (const parity of [0, 1]) {
    const mask = family.reduce((s, k, i) => s + ((k % 2 === parity ? 1 : 0) << i), 0)
    const a = work()
    const aggregate = new Float64Array(24)
    installFiber(a)
    for (let step = 0; step < 10000; step++) {
      a.body.millisecond(step % 200 ? 0 : mask, {}, 1, { hillIFMForce: true })
      if (step >= 9800) for (let j = 0; j < 24; j++) aggregate[j] += a.body.calcium[j]
      assert.equal(a.thirstCandidate.wingPower.fiber.readiness, 0)
    }
    for (let j = 0; j < 24; j++) close(aggregate[j] / 200, family[j] % 2 === parity ? calciumAtFive : 0)
  }
})
test('Only the applied tension differs. All pulse histories, groups and the disconnected control remain bit-identical', () => {
  const ref = work(),
    legacy = work(),
    experimental = work()
  installFiber(legacy)
  installFiber(experimental)
  const q = experimental.thirstCandidate.wingPower.fiber
  for (let j = 0; j < 2100; j++) {
    const ticks = j % 29 === 3 ? 1 << j % 24 : j % 181 < 2 ? 0x07148a : 0
    const u = { ps1L: 0.21, ps1R: 0.37, wingBrake: j % 239 === 0 ? 0.03 : 0 }
    ref.body.millisecond(ticks, u, 0.97, {}, 1.05)
    legacy.body.millisecond(ticks, u, 0.97, {}, 1.05)
    experimental.body.millisecond(ticks, u, 0.97, { hillIFMForce: true }, 1.05)
    assert.deepEqual(legacy.body.calcium, experimental.body.calcium)
    assert.deepEqual(ref.body.groups, experimental.body.groups)
    for (const k of ['x', 'v', 'fl', 'fr', 'beats', 'stroke', 'frequency', 'right', 'left'])
      assert.equal(ref.body[k], legacy.body[k])
    assert.ok(q.readiness >= 0 && q.readiness <= 1)
  }
  assert.equal(q.steps, 2100)
  assert.notEqual(experimental.body.stroke, ref.body.stroke)
  detachFiber(experimental)
  assert.ok(!Object.hasOwn(experimental.body, 'millisecond'))
})
test('Actual motor pulses and the 24 intracellular pools survive checkpointing', () => {
  const init = () => ({ w: new CandidateRoom(diskLab({ rv: 20 }), { cut: { hillIFMForce: true } }) })
  const a = init()
  for (let k = 0; k < 45; k++) a.w.step()
  const b = restoreCandidate(saveCandidate(a, 'muscles'), init, 'muscles')
  for (let k = 0; k < 14; k++) {
    a.w.step()
    b.w.step()
    const x = a.w.flies[0],
      y = b.w.flies[0]
    assert.deepEqual(x.thirstCandidate.wingPower.fiber, y.thirstCandidate.wingPower.fiber)
    assert.deepEqual(x.body.calcium, y.body.calcium)
    assert.deepEqual(x.brain.wings.power.spikes, y.brain.wings.power.spikes)
    assert.equal(x.body.stroke, y.body.stroke)
  }
  assert.ok(a.w.flies[0].thirstCandidate.wingPower.fiber.steps > 0)
})
test('Default preserves closed-loop looming takeoff; opt-in hillIFMForce fails closed-loop but succeeds open-loop', () => {
  const trace = []
  const wPrior = new CandidateRoom(diskLab({ rv: 20 }))
  const aPrior = wPrior.flies[0]
  const orig = aPrior.body.millisecond
  aPrior.body.millisecond = function (mask, u, rho, cut, tf) {
    trace.push({ mask, u: { ...u }, rho, tf })
    return orig.call(this, mask, u, rho, cut, tf)
  }
  for (let k = 0; k < 60; k++) wPrior.step()
  const priorActive = Array.from(aPrior.body.calcium).filter((v) => v > 0).length
  assert.ok(aPrior.z > 1.0, `default takeoff expected z > 1.0, got ${aPrior.z}`)
  assert.equal(priorActive, 24)

  const wHill = new CandidateRoom(diskLab({ rv: 20 }), { cut: { hillIFMForce: true } })
  const aHill = wHill.flies[0]
  for (let k = 0; k < 60; k++) wHill.step()
  const hillActive = Array.from(aHill.body.calcium).filter((v) => v > 0).length
  assert.ok(aHill.z < 0.3, `opt-in hillIFMForce closed-loop expected z < 0.3, got ${aHill.z}`)
  assert.ok(hillActive < 12, `opt-in hillIFMForce expected < 12 active fibers, got ${hillActive}`)

  const replay = work()
  installFiber(replay)
  let maxStroke = 0
  for (const frame of trace) {
    replay.body.millisecond(frame.mask, frame.u, frame.rho, { hillIFMForce: true }, frame.tf)
    if (replay.body.stroke > maxStroke) maxStroke = replay.body.stroke
  }
  assert.ok(maxStroke > 0.9, `opt-in hillIFMForce open-loop replay expected stroke > 0.9, got ${maxStroke}`)
})
