import test from 'node:test'
import assert from 'node:assert/strict'
import { positionFemur } from '../thirst_circuit/jump_pose.mjs'
import { place } from '../unified/leg_surface.mjs'
import { bottom } from '../radial/contact.mjs'
import { Stance } from '../radial/stance.mjs'
import { JumpMuscle } from '../motor/jump.mjs'
import { tdtContraction } from '../thirst_circuit/tdt.mjs'
import calibration from '../thirst_circuit/femur.json' with { type: 'json' }
const pose = (s) => ({
  x: 0,
  y: 0,
  z: 0,
  turn: 0,
  pitch: 0,
  yaw: 0,
  leg: new Float32Array(32),
  wingL: 0,
  wingR: 0,
  hinge: 0,
  jump: 1,
  groom: 0,
  pump: 0,
  t2: s.angles([0, 0], 0, 0),
})
const depth = (p, j) =>
  Math.min(
    ...place(p, 0)
      .pads.filter((q) => q.leg === j + 2)
      .map(bottom),
  )
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' ' + y)
test('archived bilateral shank bias lifts both feet, actual unilateral TDT shortens only same-side clearance', () => {
  const s = new Stance()
  const m = { tdt: new JumpMuscle(), stance: s, clearance: 0 }
  const a = { z: 0, yaw: 0, mech: m }
  const base = pose(s)
  const rest = pose(s)
  rest.jump = 0
  for (let side = 0; side < 2; side++) {
    assert.ok(depth(base, side) > 0.8)
    close(depth(rest, side), 0)
    m.tdt.activation.fill(0)
    m.tdt.activation[side] = 1
    const p = pose(s)
    positionFemur(p, m, {})
    close(p.jump, 0)
    close(depth(p, side), -calibration.travelMM)
    close(depth(p, 1 - side), 0)
    close(p.t2[6], 0)
    close(p.t2[7], 0)
    s.constrain(p, a)
    close(depth(p, side), 0)
    close(depth(p, 1 - side), 0)
    const old = pose(s)
    positionFemur(old, m, { oldTdtPose: true })
    assert.deepEqual(old, base)
  }
})
test('motor activity cannot move a denervated muscle, free muscle can contract independently of ground contact', () => {
  const s = new Stance()
  for (const blocked of [false, true]) {
    const m = { tdt: new JumpMuscle(), stance: s, foot: 0 }
    const kick = tdtContraction({}, m, { twitch: [1, 0], capacity: 1 }, blocked, 0.01, 0.98462147)
    assert.equal(kick, 0)
    const p = pose(s)
    positionFemur(p, m, {})
    assert.equal(p.t2[5], 0)
    assert.equal(p.t2[4] > 0, !blocked)
    assert.equal(p.jump, 0)
  }
})
