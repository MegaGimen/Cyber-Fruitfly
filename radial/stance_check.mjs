// Rigid transform oracle, randomized poses, physical support and terminal order.
import { StanceRoom, Stance } from './stance.mjs'
import contacts from './stance.json' with { type: 'json' }
import { Terminal } from './ventral.mjs'
import { JumpMuscle } from '../motor/jump.mjs'
import { id, side } from '../motor/connect.mjs'
import { diskLab } from './disk.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { place } from '../unified/leg_surface.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const path = new URL('../results/unified/radial/rig.json', import.meta.url)
const { min, max, abs, sin, cos, hypot, PI } = Math
const w = new StanceRoom(diskLab()),
  [a] = w.flies
const base = skinPose(a),
  s = a.mech.stance
const round = (x) => +x.toPrecision(9)
let peak = 0,
  rig
function check(p, mode = s) {
  rig = place(p, 0.3, rig)
  mode.capture(rig, { z: p.z, yaw: p.yaw, mech: { clearance: p.z } })
  return mode
}
for (const [i, q] of contacts.tests.entries()) {
  const p = structuredClone(base)
  if (q.style === 'rest') p.t2.fill(0)
  p.t2[0] += q.twist
  p.t2[2] += q.twist
  check(p)
  for (const [x, y] of [
    [s.com, q.centre],
    [s.toes[0], q.pad[0]],
    [s.toes[1], q.pad[1]],
  ]) {
    peak = max(peak, abs(x.x - y[0]), abs(x.y - y[1]), abs(x.z - 1.31 - y[2]))
  }
}
console.log('round trip', peak)
assert.ok(peak < 1e-8)
const uni = []
for (const j of [0, 1]) {
  const t = new Terminal(),
    muscle = new JumpMuscle(),
    motor = [0, 0]
  motor[j] = 1
  muscle.support = 1
  muscle.pads = [1, 1]
  muscle.contract(t.twitch(motor))
  uni.push([id.jump[j], side.jump[j], ...muscle.spikes])
  assert.equal(muscle.spikes[side.jump[j]], 1)
  assert.equal(muscle.spikes[1 - side.jump[j]], 0)
  check(base)
  for (const foot of [0, 1]) {
    s.contact = [+(foot === 0), +(foot === 1)]
    assert.equal(
      s.transmitted({ yaw: 0, z: 0, mech: { clearance: 0 } }, muscle.spikes, 0, 0),
      +(foot === side.jump[j]),
    )
  }
}
let seed = +process.env.CYBER_STANCE_SEED || 58241
const initial = seed
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const target = process.argv.includes('--stress') ? 4096 : 768
const pairs = [],
  set = [],
  snap = []
let angleError = 0
for (let j = 0; j < target; j++) {
  const p = structuredClone(base)
  p.x = rand() * 84 - 42
  p.y = rand() * 40 - 20
  p.yaw = 2 * PI * (rand() - 0.5)
  const walk = rand(),
    turn = rand() * 2 - 1
  const theta = rand() * 2 * PI
  const reserve = rand()
  const air = j % 4 === 0 ? rand() : 0
  p.z = air * rand()
  p.jump = j % 7 === 0 ? 0.75 * rand() : 0
  p.wingL = air
  p.wingR = air
  p.turn = turn * 1.4
  p.pitch = 0.1 * rand()
  for (let k = 0; k < 6; k++) {
    p.leg[k] = theta + ([1, 2, 5].includes(k) ? PI : 0)
    p.leg[k + 6] = walk
    p.leg[k + 12] = 1 + 0.45 * turn * (k % 2 ? 1 : -1)
    p.leg[k + 18] = reserve
    p.leg[k + 26] = j % 5 === 0 ? rand() : 0
  }
  p.t2 = s.angles([rand() - 0.5, rand() - 0.5], walk, air)
  check(p)
  const before = s.depth.slice(),
    q = p.t2.slice()
  s.stanceSolver.solve(p, 0)
  check(p)
  for (let k = 0; k < 2; k++) {
    const after = s.depth[k]
    if (before[k] > 1e-7) assert.ok(abs(before[k] - after) < 1e-7)
    pairs.push([before[k], after])
    if (after < -1e-6) set.push({ j, k, before: round(before[k]), after: round(after), q })
  }
  if (j % 13 === 0) {
    const node = rig.transforms[0],
      h = node.q
    snap.push({
      angles: { ...rig.angles },
      root: [...node.x.toArray(), h.w, h.x, h.y, h.z],
      tips: s.toes.map((q) => q.toArray()),
      com: s.com.toArray(),
    })
  }
  const offset = s.offset.slice()
  p.yaw += 0.72
  check(p)
  for (let i = 0; i < 2; i++) angleError = max(angleError, abs(offset[i] - s.offset[i]))
  assert.ok(abs(hypot(...s.force.toArray()) - 1) < 1e-10)
}
const stats = (i) => ({
  n: pairs.filter((k) => k[i] < -1e-6).length,
  min: round(min(...pairs.map((k) => k[i]))),
})
const out = {
  initial,
  target,
  peak: round(peak),
  uni,
  angleError: round(angleError),
  raw: stats(0),
  corrected: stats(1),
  exceptions: set,
}
console.log(initial, target, out.raw, out.corrected, angleError)
assert.ok(angleError < 1e-7)
if (process.env.CYBER_POSE_SAMPLES) writeFileSync(process.env.CYBER_POSE_SAMPLES, JSON.stringify(snap))
if (!process.argv.includes('--stress') && initial === 58241) {
  if (process.argv.includes('--check')) assert.deepEqual(out, JSON.parse(readFileSync(path)))
  else writeFileSync(path, JSON.stringify(out) + '\n')
}
