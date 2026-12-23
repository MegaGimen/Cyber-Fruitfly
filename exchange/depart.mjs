// Matched 1 h replays of an original non-caloric sweet-source control.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { manifest } from '../survival3/trial.mjs'
import { preparation } from '../survival3/install.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
const arms = [
  'intact',
  'refill',
  'withoutHunger',
  'withoutAKHR',
  'withoutBoth',
  'withoutNoise',
  'withoutOA',
  'restore',
]
const mode = process.argv.find((v) => arms.includes(v))
assert.ok(mode)
const H = 3600000,
  start = H,
  id = '2-01-sweetOnly'
const short = process.argv.includes('--short'),
  check = process.argv.includes('--check')
const end = short ? start + 300000 : 2 * H
const dir = new URL('../results/', import.meta.url).pathname
const base = JSON.parse(readFileSync(dir + 'survival3/' + id + '.json'))
const seal = await manifest()
const def = seal.cases.find((q) => q.id === id)
assert.deepEqual(base.cfg, def.cfg)
const signature = createHash('sha256')
  .update(JSON.stringify([seal.revision, def]))
  .digest('hex')
assert.equal(signature, base.signature)
const setup = () => ({ w: preparation(def.cfg), trace: [], book: [{ events: [], exposure: [0, 0] }] })
const p = process.env.CYBER_SWEET_SOURCE
const { w } = p ? restoreTree(readFileSync(p), setup, signature) : setup()
const original = new Map(base.trace.map((v) => [Math.round(1000 * v.second), v]))
const state = () => JSON.parse(JSON.stringify(sample(w)))
while (w.ms < start) {
  w.stepUntil(environment(w, start))
  if (w.ms % 300000 === 0) assert.deepEqual(state(), original.get(w.ms))
}
assert.equal(w.ms, start)
assert.deepEqual(state(), original.get(w.ms))
const [a] = w.flies,
  b = a.brain,
  f = b.environment.flight
const from = state(),
  source = w.food.filter((t) => !t.pure)
assert.ok(source.every((t) => t.nutrition === 0))
const pre = source.reduce((q, v) => q + v.amount, 0)
assert.ok(pre > 0)
let extra = 0
if (mode === 'refill') {
  for (const v of source)
    if (v.amount > 0) {
      // Corresponding increase in material supplied and currently present.
      const dose = v.initial
      v.initial += dose
      v.amount += dose
      extra += dose
    }
}
const nominal = [f.hunger, f.noise, f.threshold]
if (['withoutHunger', 'withoutBoth'].includes(mode)) f.hunger = 0
if (mode === 'withoutNoise') f.noise = 0
if (['withoutAKHR', 'withoutBoth', 'withoutOA'].includes(mode)) {
  const before = f.afferents
  const modified = mode === 'withoutOA'
  f.afferents = function (brain, s, cut) {
    const x = brain.akhr
    try {
      if (!modified) brain.akhr = 0
      return before.call(this, brain, s, modified ? { ...cut, OA: true } : cut)
    } finally {
      brain.akhr = x
    }
  }
}
const bins = [],
  flights = []
const init = () => ({
  from: w.ms,
  t: 0,
  n: 0,
  air: 0,
  walk: 0,
  ready: 0,
  present: 0,
  contact: 0,
  oa: 0,
  akhr: 0,
  hunger: 0,
  drive: 0,
  stroke: 0,
  minimum: Infinity,
  maximum: -Infinity,
})
let q = init(),
  empty = null
const initialCost = { basal: a.reserves.basal, walking: a.reserves.walking, stroke: a.reserves.stroke }
const manifestState = () => ({
  air: a.thorax.air.total,
  e: a.e,
  w: a.thermal.water,
  pos: [a.x, a.y, a.z],
  alive: a.alive,
  meal: a.stats.foodNL,
  water: a.stats.waterNL,
})
const costs = () =>
  Object.fromEntries(Object.keys(initialCost).map((k) => [k, 4.1 * (a.reserves[k] - initialCost[k])]))
const initial = manifestState()
const exact = mode === 'intact' || mode === 'restore'
console.log(mode, id, pre, extra, nominal, initial)
while (w.ms < end && a.alive) {
  const u = a.thorax.air.total
  const supply = source.some((t) => t.amount > 0)
  const ready = f.ready
  const dt = w.stepUntil(environment(w, end))
  assert.ok(w.maxError < 1e-5)
  q.t += dt
  q.n++
  q.air += dt * +a.thorax.air.airborne
  q.walk += dt * +(a.physical.support && a.speed > 1)
  q.present += dt * +supply
  q.contact += dt * +(a.stimulus.sweet > 0)
  if (!supply) empty ??= w.ms - dt
  q.ready += dt * ready
  q.oa += dt * f.oa
  q.drive += dt * f.driveMean
  q.akhr += dt * b.akhr
  q.hunger += dt * b.hunger
  q.stroke += dt * a.body.stroke
  q.minimum = Math.min(q.minimum, f.evidence)
  q.maximum = Math.max(q.maximum, f.evidence)
  if (a.thorax.air.total > u)
    flights.push({
      at: w.ms,
      supply,
      x: a.x,
      y: a.y,
      temperature: a.thermal.thorax,
      e: a.e,
      h: b.hunger,
      ak: b.akhr,
      OA: f.oa,
      threshold: f.threshold,
      drive: f.driveMean,
      evidence: f.evidence,
      alarm: b.alarm,
    })
  if (w.ms % 300000 === 0 || w.ms === end || !a.alive) {
    if (exact) assert.deepEqual(state(), original.get(w.ms))
    assert.equal(w.ms - q.from, q.t)
    bins.push({ ...q, until: w.ms, costs: costs(), state: manifestState() })
    console.log(w.ms / 1000, empty, flights.length, a.e, costs().stroke)
    q = init()
  }
}
const last = manifestState()
assert.equal(last.air - initial.air, flights.length)
if (exact && !short) assert.equal(last.air, 46)
const record = {
  id,
  signature,
  mode,
  start,
  stop: w.ms,
  pre,
  extra,
  nominal,
  initial,
  empty,
  last,
  flights,
  bins,
  costs: costs(),
  maxError: w.maxError,
}
assert.ok(!JSON.stringify(record).includes('NaN'))
for (const r of bins)
  for (const [k, v] of Object.entries(r)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k)
const file = dir + 'unified/exchange/launch-' + mode + '.json'
if (check) {
  const data = JSON.parse(readFileSync(file))
  if (short) {
    assert.deepEqual(record.initial, data.initial)
    assert.deepEqual(record.bins[0], data.bins[0])
  } else assert.deepEqual(record, data)
} else if (!short) {
  if (mode === 'restore') {
    const other = JSON.parse(readFileSync(dir + 'unified/exchange/launch-intact.json'))
    assert.deepEqual({ ...record, mode: 'intact' }, other)
  }
  writeFileSync(file + '.tmp', JSON.stringify(record) + '\n')
  renameSync(file + '.tmp', file)
}
