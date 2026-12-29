// Causal comparison of a registered mechanical input and the former
// direct taste multiplier. No written neural activity, appetite or action.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, out, condition = 'dropHalf', seconds = '22', mask = '', initial = '0'] = process.argv.slice(2)
const ticks = +seconds * 100
assert.ok(out && !existsSync(out) && Number.isInteger(ticks) && ticks > 0)
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const { mean } = await load('motor/connect')
const cut = Object.fromEntries(
  mask
    .split(',')
    .filter(Boolean)
    .map((k) => [k, true]),
)
const hash = () => createHash('sha256')
const old = git('rev-parse', '--short', 'HEAD') === 'eaa1bb2'
const fixture = condition.startsWith('fixed')
const slide=condition.startsWith('fixedLate')
const cfg = prepare(fixture ? (condition.endsWith('Water') ? 'dropSip' : 'dropHalf') : condition)
if (fixture) {
  cfg.flies[0].sex = condition.startsWith('fixedLateM')?'M':'F'
  // External fixture distance only. Default retains the original
  // unreachable 3 mm control. Never move a drop during the trial.
  if(process.argv[8]!==undefined){
    const mm=Number(process.argv[8])
    assert.ok(mm>0&&Number.isFinite(mm))
    cfg.flies[0].x=-mm
  }
  if (condition.endsWith('100')) cfg.food[0].molarity = 0.1
  if (condition.endsWith('1000')) cfg.food[0].molarity = 1
}
const w = new CandidateRoom(cfg, { cut }),
  a = w.flies[0],
  b = a.brain,
  c = a.thirstCandidate.circuit,
  g = c.gustation
const q = a.digest,
  p = b.feeding,
  body = a.body,
  f = a.thermal.fluid
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  condition,
  ticks,
  cut,
  initial: cfg,
  preloadNL: +initial,
  fixture,
  scope:
    'Fixed preparations hold body position and yaw at the drop. Late clamps start after 500 ms independent of behavior. Initial sex and coordinates are recorded. Legs, mouth, sensory organs and nutrient transport remain active. This does not simulate the four-hour fasting protocol. Preload, if present, represents mechanical inflation only and does not deliver sugar or water. All other conditions retain free body motion.',
  complete: false,
  peak: {},
  first: {},
  last: {},
  frames: [],
  intervals: [],
  contactMS: 0,
  pumpMS: 0,
  waterMS: 0,
  sugarMS: 0,
  maxError: 0,
  maxCopyError: 0,
  highNL: 0,
  nearLimitMS: 0,
  ipcIntegral: 0,
  stretchMS: 0,
}
assert.ok(!d.gitDirty)
assert.equal(q.crop, 0)
q.crop = +initial / 150
if (fixture) {
  let { x, y, yaw } = a
  const original = a.mech.integrate
  a.mech.integrate = function (...args) {
    if(slide && w.ms===510){
      x=a.x; y=a.y; yaw=a.yaw; d.fixedPosition={x,y,yaw}
    }
    original.apply(this, args)
    if(slide&&w.ms<510)return
    Object.assign(a, { x, y, yaw, z: 0, vz: 0, turn: 0, speed: 0 })
    Object.assign(body, { vx: 0, vy: 0, rot: 0 })
  }
}
const { abs, max, min } = Math
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const neural = hash(),
  digest = hash(),
  path = hash(),
  read = hash()
let interval = null,
  prev = 0
for (let i = 0; i < ticks; i++) {
  const step = q.cavity.limitedSteps ?? 0
  w.step()
  const t = a.stimulus,
    cs = c.cropSensor,
    stats = a.stats
  const x = {
    ms: w.ms,
    lip: max(...t.lipTouch),
    pfoot: max(...(t.waterPads ?? [0])),
    labSugar: max(...g.sweet),
    footSugar: max(...g.tarsal),
    waterRelease: max(...g.waterRelease),
    mn9: c.mn9,
    mn4: c.mn4,
    open: b.mouth.open,
    pressure: p.swallow,
    entry: p.entry,
    IN1: mean(p.in1),
    CEM: mean(p.cem),
    oralNL: q.volume * 150,
    cropNL: q.crop * 150,
    food: stats.foodNL,
    water: stats.waterNL,
    draw: (cfg.food[0]?.units ?? w.food[0]?.initial ?? 0) * 150 - (w.food[0]?.amount ?? 0) * 150,
    ipc: mean(a.endocrine.ipc),
    insulin: a.h.insulin,
    akh: a.h.akh,
    bodyWater: a.thermal.water,
    energy: a.e,
    sugar: a.reserves.sugar,
    absorbedWater: f.absorbed,
    overflow: f.overflow,
    stored: q.stored,
    z: a.z,
    x: a.x,
    y: a.y,
    yaw: a.yaw,
    flights: stats.flights,
  }
  const gross = x.food + x.water
  const intake = gross - prev
  prev = gross
  if (x.lip > 0) d.contactMS += 10
  if (x.pressure > 0) d.pumpMS += 10
  if (x.labSugar > 0) d.sugarMS += 10
  if (x.waterRelease > 0) d.waterMS += 10
  if (q.cavity.limitedSteps > step) d.nearLimitMS += 10
  d.highNL = max(d.highNL, x.oralNL + x.cropNL)
  for (let k = 0; k < c.endoIpcLocal.length; k++) {
    const j = c.endoIpcLocal[k]
    d.maxCopyError = max(
      d.maxCopyError,
      abs(c.v[j] - a.endocrine.ipc[k]),
      abs(c.vMean[j] - a.endocrine.ipc[k]),
    )
  }
  const signal = {
    volume: cs?.volumeNL ?? 0,
    mechanical: cs?.distention ?? 0,
    opening: cs?.opening ?? 0,
    increment: cs ? mean(cs.increment) : 0,
    limitNL: q.cavity.storageNL ?? 374,
    limitedSteps: q.cavity.limitedSteps ?? 0,
  }
  if (signal.opening > 0) d.stretchMS += 10
  d.ipcIntegral += signal.increment * 0.01
  if (intake > 0) {
    if (!interval || w.ms - interval.lastMS > 1000) {
      interval = { firstMS: w.ms, lastMS: w.ms, swallows: 0, total: 0 }
      d.intervals.push(interval)
    }
    interval.lastMS = w.ms
    interval.swallows++
    interval.total += intake
  }
  const history = Object.values(x)
  digest.update(JSON.stringify(history))
  neural.update(JSON.stringify([w.ms, ...a.endocrine.ipc, ...g.waterRelease, ...g.sweet, c.mn9, mean(p.cem)]))
  path.update(JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw, x.food, x.water]))
  Object.assign(x, signal, { intake })
  for (const [key, u] of Object.entries(x)) {
    assert.ok(Number.isFinite(u), key)
    d.peak[key] = max(d.peak[key] ?? -Infinity, u)
    if (u > 0) {
      d.first[key] ??= w.ms
      d.last[key] = w.ms
    }
  }
  d.maxError = max(d.maxError, w.maxError)
  d.columns ??= Object.keys(x)
  const row = Object.values(x)
  read.update(JSON.stringify(row))
  if (
    i % 50 === 0 ||
    i === ticks - 1 ||
    [d.first.opening, d.first.lip, d.first.intake, d.first.limitedSteps].includes(w.ms)
  )
    d.frames.push(row.map((n) => +n.toPrecision(9)))
  if (i === ticks - 1) d.end = x
  if (w.ms % 10000 === 0) {
    save()
    console.log(w.ms, gross, x.cropNL, x.opening, signal.limitedSteps, d.maxError)
  }
}
d.previous = digest.digest('hex')
d.neural = neural.digest('hex')
d.path = path.digest('hex')
d.all = read.digest('hex')
d.identity = c.endoIpcLocal.map((i) => c.g.nodes[i].bodyId)
d.sensorSamples = c.cropSensor?.samples
d.checks = {
  version: clean() && git('rev-parse', 'HEAD') === d.gitHead,
  conservation: d.maxError < 1e-5,
  shared: d.maxCopyError === 0,
  clock: old || d.sensorSamples === ticks,
  hydraulic: d.highNL <= d.peak.limitNL + 1e-8,
  unique: new Set(d.identity).size === 16,
}
d.integrity = Object.values(d.checks).every(Boolean)
d.complete = true
save()
console.log(
  condition,
  d.checks,
  d.first.intake,
  d.last.intake,
  d.end.food,
  d.end.water,
  d.peak.cropNL,
  d.stretchMS,
  d.nearLimitMS,
)
if (!d.integrity) process.exitCode = 1
