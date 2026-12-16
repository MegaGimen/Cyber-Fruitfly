import assert from 'node:assert/strict'
import fs from 'node:fs'
import { World } from '../endocrine/life.mjs'
import { Compass } from './compass.mjs'
import { panorama } from './plume.mjs'
import { mean } from './connect.mjs'
const { PI, sin, cos, abs, atan2 } = Math
const wrap = (x) => atan2(sin(x), cos(x))
function clamp(cut = {}, heading = 0, wind = 0, north = 0, rotation = 0) {
  const cx = new Compass(),
    s = {}
  panorama(s, heading, north, -10 * cos(wind), -10 * sin(wind))
  for (let i = 0; i < 90; i++) cx.step(s, 0.2, cut)
  const response = cx.error
  // Retain the visual landmark frame, lose odor, and rotate the preparation.
  panorama(s, heading + rotation, north, -10 * cos(wind), -10 * sin(wind))
  for (let i = 0; i < 30; i++) cx.step(s, 0, cut)
  return [response, cx.error, cx.confidence]
}
const tables = {}
for (const key of [
  'intact',
  'EPG',
  'compassVision',
  'PFNa',
  'FB5AB',
  'hDeltaC',
  'hRelay',
  'FC2',
  'PFL3',
  'directGoal',
]) {
  const rows = (tables[key] = [])
  for (let i = 0; i < 16; i++) {
    const north = (PI * i) / 8
    const trial = (wind, rot) => clamp({ [key]: true }, 0, wind, north, rot)
    const l = trial(PI / 4, 0),
      r = trial(-PI / 4, 0),
      m = trial(0, PI / 4),
      n = trial(0, -PI / 4)
    rows.push({
      north,
      windL: l[0],
      windR: r[0],
      leftAfterLoss: m[1],
      rightAfterLoss: n[1],
      windSlope: l[0] - r[0],
      recall: n[1] - m[1],
    })
  }
  console.log(key, mean(rows.map((r) => r.windSlope)).toFixed(3), mean(rows.map((r) => r.recall)).toFixed(3))
}
const results = []
function test(seed, i, key, plume, energy = 0.82) {
  const w = new World(seed, 'empty')
  w.flies = []
  w.serial = 0
  const a = w.addFly(0, 0, 'M', 0, energy)
  const az = (PI * 2 * i) / 24,
    start = az + (i % 2 === 0 ? 0.92 : -0.92)
  a.yaw = start
  const offset = 0.4 + 3.3 * sin(1.7 * i)
  const cx = cos(az),
    cy = sin(az)
  const range = 29
  a.x = -cx * range * 0.5 + cy * offset
  a.y = -cy * range * 0.5 - cx * offset
  w.wind = -10 * cx
  w.windY = -10 * cy
  if (plume) w.addFood(cx * range * 0.5, cy * range * 0.5)
  w.cut = { [key]: true }
  const read = w.sense.bind(w)
  if (!plume)
    w.sense = (f) => {
      const s = read(f)
      s.left = s.right = w.t < 1.35 || w.t > 1.85 ? 0.21 : 0
      return s
    }
  let loss = 0,
    after = 0,
    hits = 0,
    first = null,
    peak = 0,
    along = 0
  const frames = plume ? 750 : 230
  for (let j = 0; j < frames; j++) {
    w.step()
    const err = abs(wrap(a.yaw - az))
    if (j >= 45 && j < 135) {
      loss += err
      hits += +(err < PI / 6)
    }
    if (j >= 135 && j < 185) after += err
    if (j === 134) along = a.x * cx + a.y * cy + range * 0.5
    peak = max(a.z, peak)
    if (a.foodIntake > 0.01) first ??= w.t
  }
  return {
    seed,
    az,
    key,
    energy,
    plume,
    angle: ((loss / 90) * 180) / PI,
    gapAngle: ((after / 50) * 180) / PI,
    facing: hits / 90,
    first,
    peak,
    along,
  }
}
const stats = {}
for (const [plume, energy] of [
  [false, 0.82],
  [true, 0.82],
  [false, 0.46],
  [true, 0.46],
])
  for (const key of ['intact', 'EPG', 'hDeltaC', 'FC2', 'PFL3', 'hRelay']) {
    const trials = []
    for (let i = 0; i < 24; i++) trials.push(test(120113 + i * 283, i, key, plume, energy))
    results.push(...trials)
    const score = {
      angle: mean(trials.map((r) => r.angle)),
      gap: mean(trials.map((r) => r.gapAngle)),
      faced: mean(trials.map((r) => r.facing)),
      along: mean(trials.map((r) => r.along)),
      fed: trials.filter((r) => r.first).length,
    }
    console.log(energy, plume, key, ...Object.values(score).map((v) => +v.toFixed(3)))
    stats[(energy < 0.5 ? 'low-' : '') + (plume ? 'plume' : 'uniform') + '-' + key] = score
  }
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/wind.json', import.meta.url),
    JSON.stringify({ tables, results, stats }, (k, v) => (typeof v === 'number' ? +v.toFixed(6) : v), 2) +
      '\n',
  )
assert(mean(tables.intact.map((x) => x.windSlope)) > 0.45)
assert(mean(tables.intact.map((x) => x.recall)) > 0.12)
assert(stats['uniform-intact'].angle < stats['uniform-EPG'].angle)
assert(stats['uniform-intact'].gap < stats['uniform-FC2'].gap)
