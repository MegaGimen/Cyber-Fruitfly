// Convert the force-plate displacement estimate into a depression angle
// in the same geometry used by the room. No controller or trial is run.
import { readFileSync } from 'node:fs'
import { place } from '../unified/leg_surface.mjs'
import { bottom } from '../radial/contact.mjs'
import stance from '../radial/stance.json' with { type: 'json' }
import assert from 'node:assert/strict'
const file = (k) => JSON.parse(readFileSync(new URL(k, import.meta.url)))
const trace = file('../results/audit/phase15bb_plate.json')
const target = new URL('../thirst_circuit/femur.json', import.meta.url)
const pose = {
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
  jump: 0,
  groom: 0,
  pump: 0,
  t2: [...stance.rest, 0, 0, 0, 0],
}
const rig = place(pose, 0)
function level(i, angle) {
  pose.t2[4 + i] = angle
  place(pose, 0, rig)
  const z = Math.min(...rig.pads.filter((p) => p.leg === i + 2).map(bottom))
  pose.t2[4 + i] = 0
  return z
}
function solve(i, delta) {
  const base = level(i, 0)
  let lo = 0,
    hi = 1
  assert.ok(level(i, hi) < base - delta)
  for (let k = 0; k < 52; k++) {
    const mid = 0.5 * (lo + hi)
    if (level(i, mid) < base - delta) hi = mid
    else lo = mid
  }
  const x = 0.5 * (lo + hi)
  assert.ok(Math.abs(base - level(i, x) - delta) < 1e-12)
  return x
}
const { travelMM } = trace.primary
const samples = trace.sensitivity.map((x) => x.travelMM)
const angles = (v) => [solve(0, v), solve(1, v)]
const result = {
  source: trace.source,
  figure: 8,
  massMG: trace.massMG,
  travelMM,
  assumptions:
    'Symmetric movement from rest. Gravity and measured vertical reaction. No lift. Approximate the equivalent foot travel at a fixed hip by a single femoral depression. This is not a measured leg angle.',
  rad: angles(travelMM),
  minimum: angles(Math.min(...samples)),
  maximum: angles(Math.max(...samples)),
}
if (process.argv.includes('--check')) assert.deepEqual(file(target), result)
else console.log(JSON.stringify(result, null, 2))
