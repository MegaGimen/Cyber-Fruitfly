// Observe the chamber, never use stock or measured success to affect its motion.
import { release } from '../perception/scenes.mjs'
import { EmergenceRoom } from '../emergence/room.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
import { build, placeMouth } from './placement.mjs'
import { contacts, oldDisplay, sensorLevel } from './wet.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../results/unified/labella/', import.meta.url).pathname
const full = process.argv.includes('--contact')
const LipRoom = full ? (await import('./room.mjs')).LipRoom : null
const target = root + (full ? 'transfer.json' : 'audit.json'),
  tmp = process.env.CYBER_LIPS ?? target + '.partial'
const check = process.argv.includes('--check'),
  brief = process.argv.includes('--brief')
const order = ['pool', 'fruit', 'screen', 'thirstSolo', 'hungrySolo', 'orchardSolo']
const columns = [
  't',
  'toe',
  'mouth',
  'under025',
  'drawnContact',
  'draw',
  'swallowed',
  'lowest',
  'predictedZ',
  'rostrumRad',
  'pump',
  'hinge',
  'left',
  'right',
  'bolus',
  'gulp',
]
const round = (x) => +x.toFixed(8) + 0
function touching(x) {
  return x.some((v) => v >= 0)
}
function run(key, seed, steps, scheme) {
  const cfg = release(key)
  cfg.seed = seed
  const w = full ? new LipRoom(cfg, { scheme }) : new EmergenceRoom(cfg),
    [a] = w.flies
  assert.equal(w.flies.length, 1)
  const rig = build()
  const trace = []
  let volume = 0,
    unmet = 0,
    float = 0,
    covered = 0,
    swallow = 0,
    low = Infinity,
    peak = -Infinity,
    after = 0
  const first = {}
  const t = { toe: 0, wet: 0, under: 0, render: 0, draw: 0, swallow: 0 }
  for (let i = 0; i < steps; i++) {
    const pose = skinPose(a),
      p = placeMouth(pose, rig)
    const now = contacts(p, w.food),
      visual = contacts(p, w.food, full ? sensorLevel : oldDisplay)
    const height = Math.max(0.015, 0.68 - 0.77 * a.proboscis - 0.1 * a.brain.brake * a.mech.foot) + a.z
    const u = w.food.map((q) => q.amount)
    const before = a.stats.waterNL + a.stats.foodNL
    w.step()
    assert.ok(a.alive && w.maxError < 1e-5)
    const s = a.stimulus
    const lip = +s.lipTouch.some(Boolean)
    if (full) {
      assert.equal(lip, +touching(now))
      for (const j of [0, 1]) {
        const k = now[j],
          v = w.food[k]
        assert.equal(s.lipTouch[j], +(k >= 0))
        assert.equal(s.waterLips[j], k >= 0 ? v.aqueous : 0)
      }
      if (a.jaw.last) {
        assert.deepEqual(a.jaw.last.hit, now)
        assert.equal(a.jaw.last.at, w.ms - 10)
        assert.ok(Math.abs(p.low - a.jaw.last.low) < 1e-9)
      } else assert.ok(!lip)
    }
    const foot = +(s.tarsal.some(Boolean) || s.waterFoot > 0)
    const delta = a.stats.waterNL + a.stats.foodNL - before
    const draw = w.food.map((f, j) => (u[j] - f.amount) * mealNL)
    const pulled = draw.reduce((a, b) => a + b, 0)
    const fresh = pulled > 1e-9
    for (const [j, q] of draw.entries()) {
      if (q <= 1e-9) continue
      assert.ok(lip)
      if (!now.includes(j)) unmet += q
      if (!visual.includes(j)) float += q
      if (now.includes(j)) covered += q
    }
    volume += pulled
    swallow += delta
    if (!lip) after += delta
    low = Math.min(low, p.low)
    const stage = {
      toe: foot,
      wet: lip,
      under: +touching(now),
      render: +touching(visual),
      draw: +fresh,
      swallow: +(delta > 1e-9),
    }
    for (const [k, n] of Object.entries(stage))
      if (n) {
        first[k] ??= w.ms
        t[k] += 10
      }
    peak = Math.max(peak, p.direction)
    if (i < 100 || w.ms % 100 === 0 || (first.draw && Math.abs(first.draw - w.ms) <= 1000))
      trace.push(
        [
          w.ms,
          foot,
          lip,
          +touching(now),
          +touching(visual),
          pulled,
          delta,
          p.low,
          height,
          p.direction,
          pose.pump,
          pose.hinge,
          pose.labL,
          pose.labR,
          pose.bolus,
          pose.gulp,
        ].map(round),
      )
  }
  assert.ok(Math.abs(volume - unmet - covered) < 1e-5)
  assert.ok(Math.abs(swallow - a.stats.waterNL - a.stats.foodNL) < 1e-5)
  if (full) {
    assert.equal(unmet, 0)
    assert.equal(float, 0)
  }
  const end = [
    a.x,
    a.y,
    a.z,
    a.e,
    a.thermal.water,
    a.stats.foodNL,
    a.stats.waterNL,
    a.thorax.air.total,
    a.thorax.landed,
  ]
  return {
    key,
    seed,
    ...(full ? { scheme } : {}),
    ms: w.ms,
    end: end.map(round),
    volume,
    unmet,
    float,
    covered,
    swallow,
    after,
    low,
    peak,
    first,
    t,
    trace,
  }
}
const data = check
  ? JSON.parse(readFileSync(target))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : { columns, rows: [] }
assert.deepEqual(data.columns, columns)
function save(p) {
  writeFileSync(p + '.tmp', JSON.stringify(data) + '\n')
  renameSync(p + '.tmp', p)
}
const sweep = []
for (const seed of [4119, 105821, 271723, 891211])
  for (const scheme of full ? ['support', 'outline', 'servo'] : ['old'])
    for (const k of order) sweep.push([k, seed, scheme])
for (const [j, [k, seed, scheme]] of sweep.entries()) {
  if (brief && j >= 3) break
  if (!data.rows[j]) {
    assert.ok(!check)
    data.rows.push(run(k, seed, brief ? 100 : 1200, scheme))
    if (!brief) save(tmp)
  }
  const o = data.rows[j]
  assert.equal(o.key, k)
  assert.equal(o.seed, seed)
  if (full) assert.equal(o.scheme, scheme)
  if (check && (!j || process.argv.includes('--all'))) assert.deepEqual(run(k, seed, 1200, scheme), o)
  console.log(
    j,
    k,
    seed,
    scheme,
    ...[o.volume, o.unmet, o.float, o.swallow, o.low].map(round),
    o.first.wet,
    o.first.under,
    o.first.render,
  )
}
if (!brief) {
  assert.equal(data.rows.length, sweep.length)
  if (!check) save(target)
}
