import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { build, placeMouth } from '../labella/placement.mjs'
import { motion } from './link.mjs'
import { bristles, lobes, BristleField, rate } from './receiver.mjs'
import { effectors, types } from '../sap/domain.mjs'
import { side } from '../motor/connect.mjs'
import angle from './angle.json' with { type: 'json' }
import rates from './rates.json' with { type: 'json' }
const folder = new URL('../results/unified/bristle/', import.meta.url)
const path = new URL('joint_check.json', folder)
const spec = JSON.parse(readFileSync(new URL('pose.json', folder)))
const raw = JSON.parse(readFileSync(new URL('motor.json', folder)))
const base = {
  alive: true,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  turn: 0,
  pitch: 0,
  wingL: 0,
  wingR: 0,
  pump: 0,
  hinge: 0,
  labL: 0,
  labR: 0,
  gulp: 0,
  bolus: 0,
}
function pose(stimulus, sideKey, cut = {}) {
  const demand = Float64Array.from(
    effectors,
    (id, j) => +(types[id] === stimulus && (sideKey == null || side.proboscis[j] === sideKey)),
  )
  const drive = motion(demand, cut)
  const q = { ...base, lipPitch: drive.bend, labL: drive.lab[0], labR: drive.lab[1] }
  const r = placeMouth(q)
  const read = (i) => {
    const v = r.sides[i].points[spec.distal[i]]
    return [v.x - r.head.x.x, r.head.x.z - v.z]
  }
  const a = read(0),
    b = read(1),
    mean = a.map((x, j) => (x + b[j]) / 2)
  const [x, y] = spec.selected.base
  const dist = Math.hypot(mean[0] - x, mean[1] - y)
  const turn = Math.atan2(mean[1] - y, mean[0] - x)
  return { q, a, b, mean, dist, turn, low: r.low }
}
const rest = pose(''),
  ext = pose('MN6'),
  spread = pose('MN7')
assert.equal(bristles.length, 40)
assert.equal(lobes.filter(Boolean).length, 17)
assert.equal(rate(0), 0)
for (const [x, y] of rates) assert.equal(rate(x), y)
assert.equal(rate(300), rate(12))
for (const i of [0, 1]) {
  const left = pose('MN6', i),
    other = pose('MN7', i)
  assert.deepEqual(left[i ? 'a' : 'b'], rest[i ? 'a' : 'b'])
  assert.deepEqual(other[i ? 'a' : 'b'], rest[i ? 'a' : 'b'])
  assert.notDeepEqual(left[i ? 'b' : 'a'], rest[i ? 'b' : 'a'])
  assert.notDeepEqual(other[i ? 'b' : 'a'], rest[i ? 'b' : 'a'])
}
assert.deepEqual(pose('MN8'), rest)
assert.deepEqual(pose('MN6', null, { MN6: true }), rest)
assert.deepEqual(pose('MN7', null, { MN7: true }), rest)
assert.deepEqual(spread.q.lipPitch, rest.q.lipPitch)
assert.ok(ext.q.labL === 0 && ext.q.labR === 0)
const ratio = ext.dist / rest.dist,
  delta = ext.turn - rest.turn
assert.ok(Math.abs(ratio - raw.bars[2][1]) < 1e-6, ratio)
assert.ok(Math.abs(delta - spec.selected.turn) < 1e-6, delta)
for (const [r, obs] of [
  [rest, 'before'],
  [ext, 'active'],
])
  for (let j = 0; j < 2; j++) assert.ok(Math.abs(r.mean[j] - spec.selected[obs][j]) < 1e-6)
const fields = [0, 1, 2, 4, 8, 12, 'surface']
const probe = { amount: 10, x: 0, y: 0, r: 4 }
const mouth = { ...rest.q, z: -rest.low + 0.12 }
for (const k of fields) {
  const a = new BristleField(1, k)
  for (const i of [0, 1]) {
    const hits = [-1, -1]
    hits[i] = 0
    a.update(mouth, hits, [probe])
    for (let j = 0; j < bristles.length; j++) if (lobes[j] !== i) assert.equal(a.hz[j], 0)
    if (k !== 'surface') assert.equal(a.active, k ? (i ? 17 : 23) : 0)
    a.update(mouth, hits, [probe], true)
    assert.equal(a.active, 0)
    a.update(mouth, hits, [{ ...probe, amount: 0 }])
    assert.equal(a.active, 0)
  }
  a.update(null, [-1, -1], [])
  assert.equal(a.active, 0)
}
const result = { ratio, delta, rest, ext, spread, angle }
const txt = JSON.stringify(result) + '\n'
if (process.argv.includes('--check')) assert.equal(txt, readFileSync(path, 'utf8'))
else writeFileSync(path, txt)
console.log('reach', ratio, 'delta', delta, 'heights', rest.low, ext.low, spread.low)
