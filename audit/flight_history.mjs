// Reconstruct an old, active segment prospectively. A different controller
// is only permitted a fresh animal with copied scene and bodily initial
// conditions. Its scores cannot be added to the earlier continuous run.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Deserializer } from 'node:v8'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [repo, out, tag = '29.5', mode = 'body', duration = '60', mask = ''] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const sha = () => createHash('sha256')
const slurp = (k) => readFileSync(k)
function archive(tag) {
  const p = new URL('../results/audit/survival-phase15/normal-' + tag + '/', import.meta.url)
  const header = JSON.parse(slurp(new URL('state.json', p)))
  const blob = slurp(new URL(header.name, p)),
    raw = gunzipSync(blob.subarray(64))
  assert.equal(sha().update(raw).digest('hex'), blob.subarray(0, 64).toString())
  const des = new Deserializer(raw)
  des.readHeader()
  const x = des.readValue(),
    pack = x.payload
  assert.equal(x.tag, header.tag)
  function see(u) {
    if (u == null || u.ref == null) return u
    const item = pack.items[u.ref]
    if (item.kind === 'ta') return item.view
    if (item.kind === 'arr') return item.items.map(see)
    if (item.kind === 'obj') return Object.fromEntries(item.fields)
    return item.kind
  }
  const w = see(see(pack.root).w),
    a = see(w.flies)[0],
    s = see(a.stats),
    t = see(a.thermal),
    air = see(see(a.thorax).air)
  assert.equal(w.ms, header.ms)
  assert.equal(+tag * 3600000, w.ms)
  const position = { x: a.x, y: a.y, z: a.z, yaw: a.yaw, sex: a.sex, energy: a.e, water: t.water }
  const resources = see(w.food).map((f) => ({
    x: f.x,
    y: f.y,
    r: f.r,
    amount: f.amount,
    pure: f.pure,
    waterFraction: f.waterFraction,
  }))
  return {
    header,
    blob,
    hash: sha().update(blob).digest('hex'),
    position,
    resources,
    exposure: {
      flights: air.total,
      starts: see(air.starts),
      light: w.light,
      foodNL: s.foodNL,
      waterNL: s.waterNL,
    },
  }
}
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { restoreCandidate } = await load('thirst_circuit/checkpoint')
const { scene } = await load('survival3/layout')
const { mean, types } = await load('motor/connect')
const start = archive(tag),
  h = start.header
const cut = Object.fromEntries(
  mask
    .split(',')
    .filter(Boolean)
    .map((k) => [k, true]),
)
const ticks = +duration * 100
assert.ok(Number.isInteger(ticks) && ticks > 0)
const cfg = scene(1, 1, h.mode)
assert.equal(cfg.seed, h.seed)
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: sha()
    .update(slurp(new URL(import.meta.url)))
    .digest('hex'),
  condition: mode,
  source: h.gitHead,
  sourceHash: start.hash,
  sourceMs: h.ms,
  position: start.position,
  resources: start.resources,
  cut,
  ticks,
  complete: false,
  first: {},
  peaks: {},
  perSecond: [],
  starts: [],
  errors: {},
  live: 0,
  DLM: 0,
  DVM: 0,
  scope:
    'history resumes the archived full state, including its own restoration limitations. body starts a new animal with only copied position, time, energy, hydration and resource layout. No neural or motor state is transplanted. No assigned action or new visual stimulus.',
}
assert.ok(!d.gitDirty && h.mode === 'normal')
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
let w
if (mode === 'history') {
  assert.ok(d.gitHead.startsWith(h.gitHead))
  const state = restoreCandidate(
    start.blob,
    () => ({ w: new CandidateRoom(structuredClone(cfg)), meta: {} }),
    h.tag,
  )
  w = state.w
  Object.assign(w.cut, cut)
  d.restored = true
} else {
  assert.ok(['body', 'geometry', 'needs', 'empty'].includes(mode))
  assert.equal(start.position.z, 0)
  cfg.initialMs = h.ms
  // All these exposures are over before the next scheduled event.
  assert.ok(!cfg.events?.some((e) => e.at * 1e3 > h.ms && e.at * 1e3 <= h.ms + ticks * 10))
  cfg.events = []
  if (mode !== 'needs') {
    const { x, y, z, yaw } = start.position
    Object.assign(cfg.flies[0], { x, y, z, yaw })
  }
  if (mode !== 'geometry')
    Object.assign(cfg.flies[0], { energy: start.position.energy, water: start.position.water })
  assert.equal(cfg.food.length, start.resources.length)
  for (const [i, f] of cfg.food.entries())
    Object.assign(f, start.resources[i], { initial: start.resources[i].amount, removed: 0 })
  if (mode === 'empty') cfg.food = []
  d.initial = cfg.flies[0]
  w = new CandidateRoom(cfg, { cut })
}
assert.equal(w.ms, h.ms)
const a = w.flies[0],
  b = a.brain,
  f = b.wings,
  p = a.body,
  g = b.environment.flight,
  t = a.thorax
assert.equal(w.light, start.exposure.light)
const { max, abs } = Math
const state = sha(),
  actuation = sha(),
  trajectory = sha()
const first = t.air.total
const priorCount = a.mech.tdt.spikes.slice()
// A saved flight list is a 120-entry ring. A discarded time is
// unobservable, not a recorded absence of flight.
const future = mode === 'history' && +tag >= 29.5 && +tag <= 30 ? archive('30.5').exposure : null
const result = future?.starts
let writes = 0,
  peakSuppressed = 0
if (cut.silenceTonic) {
  assert.ok(d.gitHead.startsWith('524c0f7') && Object.hasOwn(f, 'tonic'))
  // Whole-scalar ablation in the old experimental arm only.
  // Leave every chemical projection, sensory signal and muscle intact.
  Object.defineProperty(f, 'tonic', {
    get() {
      return 0
    },
    set(v) {
      writes++
      peakSuppressed = Math.max(peakSuppressed, v)
    },
  })
}
let previous = first
for (let i = 0; i < ticks; i++) {
  w.step()
  const dt = w.ms - h.ms
  let dlm = 0,
    dvm = 0
  for (let k = 0; k < 10; k++)
    for (let j = 0; j < 24; j++)
      if ((f.power.spikes[k] >> j) & 1) types.ifm[j].startsWith('DLM') ? dlm++ : dvm++
  d.DLM += dlm
  d.DVM += dvm
  const s = {
    dt,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    water: a.thermal.water,
    energy: a.e,
    AKH: a.h.akh,
    wake: a.sleep.wake,
    OA: g.oa,
    start: g.driveMean,
    upper: mean(g.upper),
    tension: mean(f.jump),
    GF: mean(f.gf),
    long: mean(f.long),
    moon: mean(f.moon),
    land: mean(f.land),
    drive: mean(f.drive),
    boost: mean(f.boost),
    IFM: max(...f.ifm),
    power: b.power,
    stroke: p.stroke,
    force: a.mech.wingForce,
    ground: a.mech.foot,
    impulse: a.mech.stance.impulse,
    DLM: dlm,
    DVM: dvm,
    flights: t.air.total - first,
    air: +t.air.airborne,
    sugar: a.stats.foodNL,
    drink: a.stats.waterNL,
  }
  const row = Object.values(s)
  d.columns ??= Object.keys(s)
  for (const [k, v] of Object.entries(s)) {
    assert.ok(Number.isFinite(v), k)
    d.peaks[k] = max(d.peaks[k] ?? -Infinity, v)
    if (v > 0) d.first[k] ??= dt
  }
  if (s.air) d.live += 10
  d.errors.balance = max(d.errors.balance ?? 0, w.maxError)
  if (!i || dt % 1000 === 0 || dt === d.first.stroke || dt === d.first.impulse || previous !== t.air.total)
    d.perSecond.push(row.map((u) => +u.toPrecision(9)))
  if (previous !== t.air.total) {
    d.starts.push({ confirmed: dt, record: t.air.first })
    previous = t.air.total
  }
  state.update(JSON.stringify([dt, ...g.drive, ...f.drive, ...f.ifm]))
  actuation.update(JSON.stringify([dt, ...f.jump, ...f.power.spikes, ...a.mech.tdt.spikes]))
  trajectory.update(JSON.stringify(row))
  if (dt % 10000 === 0) {
    save()
    console.log(dt, s.flights, d.DLM, d.DVM, d.peaks.z)
  }
}
if (result) {
  d.earlierStarts = result.filter((k) => k * 10 >= h.ms && k * 10 < w.ms)
  d.referenceCoversExposure = (result.length < 120 || result[0] * 10 < h.ms) && w.ms <= 30.5 * 3600000
  d.identicalStarts =
    d.referenceCoversExposure && !Object.keys(cut).length
      ? JSON.stringify(d.earlierStarts) === JSON.stringify(d.starts.map((v) => v.record))
      : null
}
if (cut.silenceTonic) {
  assert.ok(writes > 0)
  d.suppressed = { writes, peakSuppressed }
}
d.pulses = a.mech.tdt.spikes.map((v, i) => v - priorCount[i])
d.neural = state.digest('hex')
d.motor = actuation.digest('hex')
d.physical = trajectory.digest('hex')
d.integrity =
  clean() && git('rev-parse', 'HEAD') === d.gitHead && d.errors.balance < 1e-5 && w.ms === h.ms + 10 * ticks
d.complete = true
save()
console.log(mode, d.integrity, d.pulses, d.peaks.flights, d.live, d.DLM, d.DVM, d.peaks.z, d.identicalStarts)
if (!d.integrity) process.exitCode = 1
