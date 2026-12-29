// Diagnose the end of a freely initiated meal. The snapshot time is
// selected retrospectively for causal interventions, never used by the fly.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, out, reference, t, span = '2500', series = 'standard'] = process.argv.slice(2)
const hash = () => createHash('sha256')
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const data = (k) => JSON.parse(readFileSync(resolve(reference, k)))
const state = data('state.json'),
  file = 'run_' + state.ms / 3600000 + 'h.json',
  report = data(file),
  row = report.rows[0]
const start = +t,
  to = start + +span
assert.ok(start % 10 === 0 && to % 10 === 0 && start >= 0 && to > start && to <= state.ms && !existsSync(out))
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const head = git('rev-parse', 'HEAD')
assert.ok(clean() && head.startsWith(state.gitHead) && report.gitHead === state.gitHead && !report.gitDirty)
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { saveCandidate, restoreCandidate } = await load('thirst_circuit/checkpoint')
const { scene } = await load('survival3/layout')
const cfg = scene(1, 1, state.mode)
assert.equal(cfg.seed, state.seed)
const make = () => ({ w: new CandidateRoom(structuredClone(cfg)), meta: {} })
const { abs, max, min, hypot } = Math
const primary = make(),
  main = primary.w,
  animal = main.flies[0]
const tag = 'branch-' + head + '-' + start
const targets =
  'GNG094 GNG228 GNG089 GNG015 GNG054 GNG252 GNG042 GNG588 GNG108 GNG458 DNge173 DNge174 DNg100 MN6 MN7 MN9'.split(
    ' ',
  )
const d = {
  gitHead: head,
  gitDirty: false,
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  source: hash()
    .update(readFileSync(resolve(reference, file)))
    .digest('hex'),
  start,
  to,
  ms: state.ms,
  mode: state.mode,
  seed: state.seed,
  series,
  scope:
    'Snapshot after real free motion, recorded with the original seed. Time chosen retrospectively. No intervention reaches the normal arm. Tether only constrains trunk translation and yaw. Other arms cut sensory currents, and change no pump or resource setting.',
  arms: {},
  initial: cfg,
  history: [],
}
const stock = (w) => w.food.reduce((s, v) => s + v.amount * 150, 0)
function snapshot(w) {
  const a = w.flies[0],
    b = a.brain,
    s = a.stimulus,
    q = a.jaw.last,
    c = a.thirstCandidate.circuit
  const closest = Math.min(...w.food.filter((f) => !f.pure).map((f) => hypot(a.x - f.x, a.y - f.y) - f.r))
  const x = {
    ms: w.ms,
    x: a.x,
    y: a.y,
    yaw: a.yaw,
    z: a.z,
    speed: a.speed,
    walk: b.legs.activity,
    gap: closest,
    foot: a.pads.last.hit.some((i) => i >= 0) ? 1 : 0,
    lab: max(...s.lipTouch),
    low: q?.low ?? null,
    post: q?.valve?.low ?? null,
    valve: q?.index >= 0 && q.valve?.hit.includes(q.index) ? 1 : 0,
    bristles: c.shafts?.active ?? 0,
    touch: max(...a.oral.bristle),
    legSweet: max(...c.gustation.tarsal),
    lipSweet: max(...c.gustation.sweet),
    throat: c.motif.sugar,
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    stock: stock(w),
    mouth: 150 * a.digest.volume,
    crop: 150 * a.digest.crop,
    body: a.thermal.water,
    energy: a.e,
    pressure: b.feeding.swallow,
    hinge: b.mouth.hinge,
    open: b.mouth.open,
    IPC: c.ipcActivity,
    BiT: c.bitActivity,
    acoustic: a.muscle.song,
    rest: c.sleepRest ?? 0,
  }
  for (const k of targets) x[k] = max(...c.g.byType.get(k).map((i) => c.v[i]))
  return x
}
const packed = (x) => Object.values(x).map((v) => (v === null ? null : +v.toPrecision(8)))
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d) + '\n')
  renameSync(out + '.part', out)
}
function interval(w, alter, at) {
  const a = w.flies[0],
    initial = snapshot(w),
    r = {
      alter,
      initial,
      physical: {},
      frames: [],
      first: {},
      last: {},
      duration: {},
      maxima: {},
      minima: {},
    }
  const { tether, ...cut } = alter
  Object.assign(w.cut, cut)
  if (tether) {
    const old = a.mech.integrate
    a.mech.integrate = function (...args) {
      old.apply(this, args)
      Object.assign(a, {
        x: initial.x,
        y: initial.y,
        yaw: initial.yaw,
        speed: 0,
        turn: 0,
        z: initial.z,
        vz: 0,
      })
      Object.assign(a.body, { vx: 0, vy: 0, rot: 0 })
    }
  }
  const h = hash()
  let prev = initial
  for (; w.ms < to; ) {
    w.step()
    const x = snapshot(w)
    assert.ok(a.alive && (!tether || (initial.x === a.x && initial.y === a.y && initial.yaw === a.yaw)))
    const draw = prev.stock - x.stock
    assert.ok(draw < 1e-8 || (x.lab && x.valve))
    for (const [k, v] of Object.entries(x))
      if (v !== null) {
        assert.ok(Number.isFinite(v), k)
        r.maxima[k] = max(r.maxima[k] ?? -Infinity, v)
        r.minima[k] = min(r.minima[k] ?? Infinity, v)
      }
    for (const [key, yes] of Object.entries({
      foot: x.foot,
      lab: x.lab,
      valve: x.valve,
      draw: draw > 1e-8,
      swallow: x.food + x.water > prev.food + prev.water + 1e-8,
      open: x.open > 0.05,
      nerve: x.MN9 > 0.05,
      walk: x.walk > 0.05,
    })) {
      if (yes) {
        r.first[key] ??= w.ms
        r.last[key] = w.ms
        r.duration[key] = (r.duration[key] ?? 0) + 10
      }
    }
    if (w.ms % at === 0 || w.ms === to) r.frames.push(packed(x))
    h.update(JSON.stringify(x))
    prev = x
  }
  r.end = prev
  r.digest = h.digest('hex')
  r.draw = initial.stock - prev.stock
  r.deltaFood = prev.food - initial.food
  r.deltaWater = prev.water - initial.water
  r.balance = abs(r.deltaFood + r.deltaWater + prev.mouth - initial.mouth - r.draw)
  assert.ok(r.balance < 1e-7 && w.maxError < 1e-7)
  return r
}
while (main.ms < start) {
  main.step()
  const x = snapshot(main)
  d.columns ??= Object.keys(x)
  if (main.ms % 200 === 0 || main.ms > start - 500) d.history.push(packed(x))
}
const bytes = saveCandidate(primary, tag)
d.snapshotHash = hash().update(bytes).digest('hex')
d.arms.intact = interval(main, {}, 10)
while (main.ms < state.ms) {
  main.step()
  if (main.ms % 100 === 0) d.history.push(packed(snapshot(main)))
}
d.checks = {
  meal: JSON.stringify(animal.stats.foodMeals) === JSON.stringify(row.foodMeals),
  water: JSON.stringify(animal.stats.waterMeals) === JSON.stringify(row.waterMeals),
  alive: animal.alive === row.alive,
  flight: animal.stats.flights === row.flights,
}
assert.ok(Object.values(d.checks).every(Boolean))
save()
const arms =
  series === 'state'
    ? {
        noBit: { BiT: true },
        noIPC: { IPC: true },
        noDSK: { dskReceptors: true },
        noStretch: { Piezo: true },
        noThroat: { noMalePharynx: true },
        noSugar: { taste: true },
        noLips: { labellar: true },
        noFeet: { tarsus: true },
        noMotionInhibition: { GNG458: true },
        noFdg: { Fdg: true },
      }
    : {
        held: { tether: true },
        noAfferents: { priorMouthTouch: true },
        oldUnit: { splitContacts: true },
        onlyBristles: { noPharynxCollaterals: true },
        onlyPharynx: { noLabellarCollaterals: true },
        no252: { touchWithout: 'GNG252' },
        no054: { touchWithout: 'GNG054' },
        no015: { touchWithout: 'GNG015' },
        no089: { touchWithout: 'GNG089' },
        allHair: { bundleBristles: true },
      }
for (const [label, arm] of Object.entries({ ...arms, rejoin: {} })) {
  const { w } = restoreCandidate(bytes, make, tag)
  const r = (d.arms[label] = interval(w, arm, 50))
  assert.deepEqual(r.initial, d.arms.intact.initial)
  save()
  console.log(label, r.draw, r.last.draw, r.last.foot, r.last.lab, r.end.gap, r.end.MN9)
  globalThis.gc?.()
}
d.checks.rejoin = d.arms.rejoin.digest === d.arms.intact.digest
d.gitDirty = !clean()
d.complete = true
d.integrity = !d.gitDirty && Object.values(d.checks).every(Boolean)
save()
assert.ok(d.integrity)
