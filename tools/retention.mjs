// Recreate the *failed development* preparation to the single diagnostic
// instant. No saved state or result here can enter a survival cohort.
// Usage: node tools/retention.mjs /path/to/checkout-at-0d5256c
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Fluctuation } from '../motor/reorient.mjs'
import { Habitat as Updated } from '../habitat/world.mjs'
import { revision as candidate } from '../habitat/checkpoint.mjs'
const legacy = (file) => import(pathToFileURL(resolve(process.argv[2], 'habitat', file + '.mjs')))
const { Habitat } = await legacy('world')
const { revision, resume, freeze } = await legacy('checkpoint')
const { environment, advance, H } = await legacy('daily')
const { development } = await legacy('layout')
const id = 119531,
  start = 21 * H
const cfg = development(id, 'normal')
assert.equal(revision.slice(0, 8), 'a8a2a243')
const self = async () => {
  const w = new Habitat(cfg)
  advance(w, start)
  return freeze(w)
}
const old = process.env.CYBER_OWN_DEBUG_CHECKPOINT
const save = old ? await readFile(old) : await self()
const { abs, min, max, hypot } = Math
const rows = []
const baseline = ['intact', 'smell', 'Janu', 'hygro', 'hygroOpponent', 'taste', 'NPFR', 'BiT', 'DM5']
const out = new URL('../results/habitat/development/retention.json', import.meta.url)
for (const arm of [...baseline, 'localVapour', 'fluctuation', 'combined', 'intactAgain']) {
  const w = resume(save, cfg),
    a = w.flies[0],
    s = a.stimulus
  assert.equal(w.t, start)
  if (arm === 'combined' || arm === 'localVapour') w.cfg.localVapour = true
  if (arm === 'combined' || arm === 'fluctuation') a.brain.tonicNoise = new Fluctuation(id, a.id)
  if (baseline.includes(arm) && arm !== 'intact') {
    w.cut = { ...w.cut, [arm]: true }
    w.dark = { ...w.cut, blind: true }
  }
  const step =
    baseline.includes(arm) || arm === 'intactAgain'
      ? Habitat.prototype.stepUntil
      : Updated.prototype.stepUntil
  const r = {
    arm,
    initial: a.thermal.water,
    baselineFood: a.stats.foodNL,
    baselineWater: a.stats.waterNL,
    near: 0,
    wet: 0,
    lips: 0,
    tarsal: 0,
    swallowed: 0,
    count: 0,
    minFood: 100,
    maxFood: 0,
    minWater: 100,
    firstExit: null,
    rot: 0,
    angular: 0,
    dist: a.mech.travel,
  }
  while (w.t < start + 120 && a.alive) {
    const h = w.t
    step.call(w, environment(w, min((start + 120) * 1000, w.ms + 500)))
    const dt = w.t - h
    const ds = hypot(a.x - 25, a.y + 11),
      dw = hypot(a.x - 34, a.y - 18)
    r.near += dt * (ds < 6.8)
    r.wet += dt * (dw < 6.8)
    r.lips += dt * (max(...s.lipTouch) > 0.1)
    r.tarsal += dt * (max(...s.tarsal) > 0.1)
    r.swallowed += dt * (a.intake > 0)
    r.rot += dt * a.turn
    r.angular += dt * abs(a.turn)
    r.minFood = min(r.minFood, ds)
    r.maxFood = max(r.maxFood, ds)
    r.minWater = min(r.minWater, dw)
    r.count++
    if (ds > 10) r.firstExit ??= w.t - start
  }
  r.food = a.stats.foodNL - r.baselineFood
  r.water = a.stats.waterNL - r.baselineWater
  r.dist = a.mech.travel - r.dist
  r.final = a.thermal.water
  r.time = w.t - start
  console.log(
    arm,
    ...[r.firstExit, r.near, r.lips, r.tarsal, r.food, r.water, r.maxFood, r.minWater, r.dist].map((x) =>
      x === null ? '-' : +x.toFixed(2),
    ),
  )
  rows.push(r)
}
assert.deepEqual({ ...rows.at(-1), arm: 'intact' }, rows[0])
await writeFile(out, JSON.stringify({ revision, candidate, cfg, start, rows }) + '\n')
