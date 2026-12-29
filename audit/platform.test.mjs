import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { diskLab } from '../radial/disk.mjs'
import { attachPlatform, beginSurface, platformHeight, relativeFlight } from '../thirst_circuit/platform.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + ' vs ' + y)
function construct(height, params = {}, rv = 20) {
  const w = new CandidateRoom(diskLab({ rv }))
  if (height != null) attachPlatform(w, height, params)
  return { w }
}
test('Independent apparatus has exactly the same trajectory before, during and after the 1 s hold', () => {
  const { w } = construct(19)
  const s = w.flies[0].mech.stage
  for (const [ms, h] of [
    [0, 0],
    [2000, 0],
    [2500, 9.5],
    [3000, 19],
    [3400, 19],
    [4000, 19],
    [4500, 9.5],
    [5000, 0],
  ])
    close(platformHeight(s, ms), h)
  for (let i = 0; i < 550; i++) beginSurface(s, 0.01)
  close(s.travel, 38)
  assert.equal(s.level, 0)
  assert.equal(s.velocity, 0)
  const fake = { z: 6, vz: 5 }
  const relative = relativeFlight(fake, { base: 2, velocity: 1 })
  assert.equal(relative.z, 4)
  assert.equal(relative.vz, 4)
  assert.equal(fake.z, 6)
})
test('Zero travel and no platform yield identical mechanics, contact sampling and flight', () => {
  const a = construct().w,
    b = construct(0).w
  for (let i = 0; i < 73; i++) {
    a.step()
    b.step()
    const sample = (w) => {
      const x = w.flies[0]
      return [
        x.x,
        x.y,
        x.z,
        x.vz,
        x.yaw,
        x.mech.clearance,
        x.mech.foot,
        ...x.thorax.pads,
        ...x.brain.wings.moon,
        ...x.brain.wings.ifm,
        x.body.stroke,
        x.stats.flights,
      ]
    }
    assert.deepEqual(sample(a), sample(b))
  }
  assert.ok(a.flies[0].stats.flights > 0)
})
test('The floor cannot pull. A supported non-flying animal follows a rising and falling surface with non-negative reaction. Checkpoint reproduces motion.', () => {
  const make = () => construct(2, { at: 0, ramp: 260, hold: 120 }, 80)
  const x = make()
  const tick = (trial) => {
    const w = trial.w
    w.step()
    const a = w.flies[0],
      s = a.mech.stage
    assert.ok(a.z >= s.level - 1e-12 && s.impulse >= 0)
    close(a.z - s.level, a.mech.clearance)
    assert.equal(a.stats.flights, 0)
    assert.equal(s.elapsed, w.ms)
    return [a.x, a.y, a.z, a.vz, s.level, s.velocity, s.impulse, ...a.thorax.pads, ...a.brain.wings.moon]
  }
  for (let j = 0; j < 21; j++) tick(x)
  const y = restoreCandidate(saveCandidate(x, 'platform'), make, 'platform')
  let encountered = false
  for (let k = 0; k < 50; k++) {
    const a = tick(x)
    assert.deepEqual(a, tick(y))
    if (a[4] > 1.9 && a[6] > 0) encountered = true
  }
  assert.ok(encountered)
  close(x.w.flies[0].mech.stage.travel, 4)
})
