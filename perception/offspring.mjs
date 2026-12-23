// Replays branch only from the deposited egg. The nursery is otherwise empty.
import { SensesRoom } from './room.mjs'
import { EmergenceRoom } from '../emergence/room.mjs'
import { release } from './scenes.mjs'
import { develop, day, hour } from '../unified/time.mjs'
import { daytime } from '../physiology/sleep.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const growth = process.argv.includes('--growth')
const baseline = new URL('../results/unified/perception/offspring.json', import.meta.url).pathname
const path = growth
  ? new URL('../results/unified/emergence/offspring.json', import.meta.url).pathname
  : baseline
const old = growth ? JSON.parse(readFileSync(baseline)) : null
const Room = growth ? EmergenceRoom : SensesRoom
const tmp = process.env.CYBER_EGG ?? path + '.partial'
const check = process.argv.includes('--check')
const seed = (k) =>
  createHash('sha256')
    .update('cyber-egg-rearing-v1/' + k)
    .digest()
    .readUInt32BE(0)
const cases = [340171, ...Array.from({ length: 24 }, (_, i) => seed(i + 1))]
assert.equal(new Set(cases).size, cases.length)
function run(key) {
  const cfg = release('orchardEgg')
  assert.equal(cfg.seed, 340171)
  cfg.seed = key
  const w = new Room(cfg)
  const egg = w.brood[0],
    start = w.ms
  const snapshot = structuredClone(egg)
  assert.ok(w.flies.length === 0 && egg.stage === 0 && egg.elapsed === egg.age && egg.age === 0.01)
  while (egg.stage < 5) {
    const delta = Math.min(hour * 1000, Math.max(1, Math.ceil(1000 * (egg.span - egg.elapsed))))
    w.ms += delta
    w.t = w.ms / 1000
    w.light = daytime(w.t)
    develop(w, delta / 1000)
    assert.ok(w.ms - start < day * 40000)
  }
  const results = {
    seed: key,
    initial: snapshot,
    from: start,
    until: w.ms,
    history: structuredClone(egg.history),
    stage: egg.stage,
  }
  if (egg.stage !== 5) {
    assert.ok([7, 8].includes(egg.stage) && w.flies.length === 0)
    return results
  }
  const a = w.flies[0],
    p = a.sleep.phase
  assert.equal(a.age, 0)
  assert.equal(a.brain.feeding.aqueous.digest, a.digest)
  assert.ok(a.brain.environment.moisture && a.rival.skin.channel && a.optics)
  assert.ok(Math.abs(p - (w.t % day)) < 1e-6)
  const child = { sex: a.sex, clock: p, firstMeal: null, firstWater: null, samples: [] }
  if (growth) {
    const d = a.deployment
    assert.ok(d && d.r > 0.3 && d.r < 0.38)
    child.wing = {
      record: d.record,
      shape: d.shape,
      ratio: d.r,
      end: d.end,
      maxForce: 0,
      maxIsolated: 0,
      fullWingEstimate: 0,
      pulses: 0,
    }
  }
  let distance = 0
  for (let j = 1; j <= 3000; j++) {
    const x = a.x,
      y = a.y,
      z = a.z
    w.step()
    if (growth) {
      const d = child.wing
      assert.equal(a.deployment.r, d.ratio)
      d.maxForce = Math.max(d.maxForce, a.mech.wingForce)
      d.maxIsolated = Math.max(d.maxIsolated, a.deployment.isolated)
      d.fullWingEstimate = Math.max(d.fullWingEstimate, a.deployment.fullForce)
      d.pulses += a.thorax.pulses
    }
    const d = Math.hypot(a.x - x, a.y - y, a.z - z)
    distance += d
    if (a.stats.foodNL > 0) child.firstMeal ??= j * 10
    if (a.stats.waterNL > 0) child.firstWater ??= j * 10
    assert.ok(w.maxError < 1e-5 && Number.isFinite(distance))
    if (j % 500 === 0)
      child.samples.push([
        j * 10,
        a.x,
        a.y,
        a.z,
        a.e,
        a.thermal.water,
        a.stats.foodNL,
        a.stats.waterNL,
        a.thorax.air.total,
        a.alive,
      ])
  }
  Object.assign(child, {
    elapsed: a.age,
    distance,
    error: w.maxError,
    alive: a.alive,
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    flights: a.thorax.air.total,
  })
  results.child = child
  return results
}
const data = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(data) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [i, k] of cases.entries()) {
  if (!data[i]) {
    assert.ok(!check)
    data.push(run(k))
    save(tmp)
  }
  const r = data[i]
  assert.equal(r.seed, k)
  if (old) {
    const { child: ref, ...a } = old[i]
    const { child: alt, ...b } = r
    assert.deepEqual(b, a)
    assert.equal(alt?.sex, ref?.sex)
    assert.equal(alt?.clock, ref?.clock)
    if (alt) {
      assert.equal(alt.elapsed, ref.elapsed)
      assert.ok(Math.abs(alt.wing.maxIsolated - alt.wing.fullWingEstimate * alt.wing.ratio ** 4) < 1e-8)
    }
  }
  assert.deepEqual(r.initial, data[0].initial)
  assert.equal(r.history[0].age, r.initial.span)
  if (check && (i === 0 || process.argv.includes('--all'))) assert.deepEqual(r, run(k))
  console.log(i, k, r.stage, (r.until - r.from) / 36e5, r.child?.sex, r.child?.food, r.child?.water)
}
assert.equal(data.length, 25)
if (!check) save(path)
