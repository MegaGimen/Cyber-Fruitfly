// Unregistered short free-movement checks. Never included in 48-hour grades.
import { preparation } from './install.mjs'
import { target } from '../habitat/world.mjs'
import { environment, sample, summary } from '../habitat/daily.mjs'
import { integrate } from '../habitat/facility.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const file = new URL('../results/survival3/transfer.json', import.meta.url)
const test = process.argv.includes('--check')
const methods = {
  prior: { noSacculus: true, noPharynx: true },
  current: {},
  antennae: { noPharynx: true },
  pump: { noSacculus: true },
  noIR: { cut: { hygro: true } },
  noWaterTaste: { cut: { ppk28: true } },
}
const rows = []
function run(angle, initial, arm, seed, near) {
  const opt = methods[arm]
  const make = () => {
    const cfg = integrate({
      seed,
      control: 'normal',
      env: { temperature: 24, humidity: 42 },
      boxes: [],
      events: [],
      flies: [{ x: 0, y: 0, yaw: angle, energy: 0.65, water: initial }],
      food: [target(near ? 0 : 15, 0, { water: true })],
    })
    const w = preparation(cfg, opt)
    Object.assign(w.cut, opt.cut)
    return w
  }
  const w = make()
  const file = arm + '/' + seed + '/' + initial + '/' + angle
  const h = createHash('sha256')
  const a = w.flies[0]
  const res = {
    angle,
    initial,
    arm,
    seed,
    near,
    firstFoot: null,
    firstLip: null,
    firstDrink: null,
    pharynx: 0,
    waterNL: 0,
    end: [],
    distance: 0,
  }
  let extra
  const end = near ? 4000 : 15000
  while (w.ms < end) {
    const dt = w.stepUntil(environment(w, end))
    const s = a.stimulus
    if (s.waterFoot) res.firstFoot ??= w.ms
    if (s.waterLips.some(Boolean)) res.firstLip ??= w.ms
    if (a.stats.waterNL > 0) res.firstDrink ??= w.ms
    const gate = a.brain.feeding.aqueous
    if (gate?.instant) {
      res.pharynx = Math.max(res.pharynx, gate.instant)
      if (arm === 'current' && near && !extra) {
        extra = restoreTree(saveTree(w, file), make, file)
        assert.equal(extra.flies[0].brain.feeding.aqueous.digest, extra.flies[0].digest)
        assert.ok(extra.flies[0].brain.feeding.aqueous.instant > 0)
      }
    }
    assert.ok(w.maxError < 1e-5 && a.alive && dt > 0)
    h.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.z,
        a.thermal.water,
        a.stats.waterNL,
        a.e,
        a.brain.hunger,
        a.brain.mn,
        a.digest.volume,
      ]),
    )
  }
  if (extra) {
    while (extra.ms < end) extra.stepUntil(environment(extra, end))
    assert.deepEqual(sample(w), sample(extra))
    assert.deepEqual(summary(w), summary(extra))
  }
  res.restored = !!extra
  res.waterNL = a.stats.waterNL
  res.end = [a.x, a.y, a.z]
  res.distance = a.mech.travel
  res.hash = h.digest('hex')
  if (arm === 'noWaterTaste' || initial === 0.94) assert.equal(a.stats.waterNL, 0)
  return res
}
for (const near of [true, false])
  for (const d of [0.64, 0.94])
    for (const [seed, angle] of [
      [32653, 0.4],
      [58619, -0.4],
    ]) {
      const results = Object.keys(methods).map((k) => run(angle, d, k, seed, near))
      rows.push(...results)
      console.log(near, d, seed, ...results.map((q) => q.waterNL.toFixed(4)))
    }
assert.equal(rows.length, 48)
assert.ok(rows.some((q) => q.restored && q.waterNL > 0))
if (test) assert.deepEqual(rows, JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(rows, null, 2) + '\n')
