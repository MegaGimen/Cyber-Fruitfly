// Neural perturbation and downstream transport measurements. This file
// is never imported by the living room. All quantities in nL, nmol or s.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
const [repo, out, mode = 'isolated', seconds = '15', dose = '1000', mask = ''] = process.argv.slice(2)
assert.ok(out && !existsSync(out) && +seconds > 0 && +dose >= 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const head = git('rev-parse', 'HEAD')
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const { oralSenses } = await load('endocrine/feeding')
const { mean } = await load('motor/connect')
const { sample, deposit, split, checkTract } = await load('thirst_circuit/foregut')
const { mealNL } = await load('endocrine/hydration')
const reference = JSON.parse(readFileSync(resolve(repo, 'audit/cibarium_reference.json')))
const ref = JSON.parse(readFileSync(new URL('foregut_reference.json', import.meta.url)))
const total = Math.round(Number(seconds) * 100)
const cut = Object.fromEntries(
  mask
    .split(',')
    .filter(Boolean)
    .map((k) => [k, true]),
)
const cfgFor = (mm, zero = false) => {
  const cfg = prepare(mm === 0 ? 'dropSip' : 'dropHalf')
  cfg.flies[0].sex = 'M'
  cfg.food[0].molarity = mm / 1000
  if (zero) cfg.food[0].caloric = false
  return cfg
}
const d = {
  gitHead: head,
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  mode,
  seconds: total / 100,
  cut,
}
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
assert.equal(d.gitDirty, false)
const relax = (v, x, t) => v + (x - v) * -Math.expm1(-0.0005 / t)
function read(b) {
  return { StN6: mean(b.stn6), IN1: mean(b.in1), CEM: mean(b.cem), duct: b.entry }
}
function describe(values) {
  const summary = {}
  for (const k of ['StN6', 'IN1', 'CEM']) {
    const v = values.map((x) => (k === 'CEM' ? 0.84 - x[k] : x[k]))
    const peak = v.reduce((a, b) => Math.max(a, b), 0)
    const onset = v.findIndex((x) => x > peak * 0.5),
      imax = v.indexOf(peak)
    const stop = imax < 0 ? -1 : v.findIndex((x, j) => j > imax && x < peak * 0.5)
    summary[k] = {
      peak,
      rise: onset < 0 ? null : (onset + 1) / 100,
      peakSec: imax < 0 ? null : (imax + 1) / 100,
      widthSec: onset < 0 ? 0 : ((stop < 0 ? v.length : stop) - onset) / 100,
      censored: peak > 0 && stop < 0,
      timeAboveHalf10: v.slice(0, 1000).filter((x) => x > peak * 0.5).length / 100,
      area: v.reduce((u, x) => u + x, 0) / 100,
    }
  }
  return summary
}
function summary(xs) {
  return { first10: describe(xs.slice(0, 1000)), whole: describe(xs) }
}
const saveTrace = (v) => v.filter((r, i) => i % 10 === 0 || i === v.length - 1)
const prepareDose = (mm, noncaloric = false, cut = {}) => {
  const cfg = cfgFor(mm, noncaloric)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0],
    q = a.digest,
    f = w.food[0],
    t = q.cavity.tract,
    b = a.brain.feeding
  assert.ok(f.molarity === mm / 1000 && (!noncaloric || !f.nutrition))
  return { w, cfg, a, q, f, t, b }
}
// Isolated, matched delivery to the oesophagus. No extension, pressure or
// choice is measured here. The timing is fixed across all solutes.
function bolus(mm, zero, cut) {
  const { w, a, f, b, q, t } = prepareDose(mm, zero, cut)
  const s = {}
  const trace = []
  const amount = 20,
    rate = reference.main.intakeNLs.estimate
  const n = Math.round((100 * amount) / rate)
  for (let j = 0; j < total; j++) {
    q.foregut *= Math.exp(-0.01 / 0.14)
    for (let k = 0; k < 20; k++) {
      oralSenses(a, s)
      b.advance(s, 0, cut, relax)
      if (j < n) {
        const nl = amount / n / 20
        sample(t, f, nl)
        deposit(
          t,
          split(b.entry, cut),
          nl,
          nl * f.waterFraction,
          (nl * f.protein) / mealNL,
          (nl * f.nutrition * 0.042) / mealNL,
          1,
        )
        q.foregut += (nl * f.sweetness) / mealNL
      }
    }
    trace.push({
      ms: (j + 1) * 10,
      ...read(b),
      taste: q.foregut,
      entered: t.enteredNL,
      direct: t.directNL,
      sucrose: t.ingestedNMol,
    })
  }
  assert.ok(Math.abs(t.directNL + t.enteredNL - amount) < 1e-8)
  return {
    mM: mm,
    noncaloric: zero,
    cut,
    deliveredNL: amount,
    exposureSec: n / 100,
    entered: t.enteredNL,
    direct: t.directNL,
    sucrose: t.ingestedNMol,
    ...summary(trace),
    frames: saveTrace(trace),
    hash: sha()
      .update(JSON.stringify(trace.map(({ taste, StN6, IN1, CEM, duct }) => [taste, StN6, IN1, CEM, duct])))
      .digest('hex'),
  }
}
// Add current to the six cells' existing input channels in this assay
// only. The CEM membranes, entry, pump motions and volumes are computed
// normally. The water-path output buffer must not be mutated.
function activation(w, b) {
  const wet = b.aqueous,
    prior = wet.sample,
    stim = new Float64Array(b.in1.length + b.cem.length)
  wet.sample = function (cut) {
    const v = prior.call(this, cut)
    if (w.ms <= 1000 || w.ms > 7000) return v
    assert.equal(v.length, stim.length)
    stim.set(v)
    for (let i = b.in1.length; i < stim.length; i++) stim[i] += 1
    return stim
  }
}
function fixture(w, a) {
  const old = a.mech.integrate
  let pose
  a.mech.integrate = function (...args) {
    if (w.ms === 510) pose = { x: a.x, y: a.y, yaw: a.yaw }
    old.apply(this, args)
    if (!pose) return
    Object.assign(a, pose, { z: 0, vz: 0, turn: 0, speed: 0 })
    Object.assign(a.body, { vx: 0, vy: 0, rot: 0 })
  }
}
function window(traces, lo, hi) {
  const xs = traces.filter((s) => s.ms > lo * 1000 && s.ms <= hi * 1000)
  if (!xs.length) return null
  const duration = xs.length / 100
  const v = { duration }
  for (const k of ['CEM', 'IN1', 'StN6', 'duct', 'lip', 'MN9'])
    v[k] = xs.reduce((sum, r) => sum + r[k], 0) / xs.length
  for (const k of ['swallowed', 'routed', 'bypassed', 'taken'])
    v[k + 'NLs'] = xs.reduce((sum, r) => sum + r[k], 0) / duration
  return v
}
function run() {
  const { w, cfg, a, f, b, q, t } = prepareDose(Number(dose), mode === 'sweetControl', cut)
  d.initial = cfg
  d.scope =
    'Intact oral pump. The held preparations immobilize the trunk after 0.5 s. The optical condition adds a current for seconds 1–7. No muscle, aperture, swallowed volume or position target is written into the nervous system.'
  assert.ok(['held', 'free', 'optical', 'sweetControl'].includes(mode))
  if (mode !== 'free') fixture(w, a)
  if (mode === 'optical') activation(w, b)
  const trace = [],
    timeseries = sha(),
    path = sha()
  let last = 0,
    direct = 0,
    entered = 0,
    taken = 0
  for (let j = 0; j < total; j++) {
    w.step()
    const h = a.thermal.fluid
    const r = {
      ms: w.ms,
      ...read(b),
      MN9: a.thirstCandidate.circuit.mn9,
      lip: Math.max(...a.stimulus.lipTouch),
      open: a.brain.mouth.open,
      swallowPressure: b.swallow,
      water: a.thermal.water,
      energy: a.e,
      food: a.stats.foodNL,
      pure: a.stats.waterNL,
      swallowed: q.cavity.totalTransferredNL - last,
      routed: t.enteredNL - entered,
      bypassed: t.directNL - direct,
      taken: t.takenNL - taken,
      entered: t.enteredNL,
      direct: t.directNL,
      mouth: q.volume * mealNL,
      crop: q.crop * mealNL,
      cropWater: t.cropWaterNL,
      availableWater: h.gut - t.cropWaterNL,
      absorbedWater: h.absorbed,
      oralNMol: t.oralNMol,
      ingestedNMol: t.ingestedNMol,
      cropNMol: t.cropNMol,
      intestineNMol: t.intestineNMol,
      absorbedNMol: t.absorbedNMol,
      safety: q.cavity.limitedSteps,
    }
    for (const [k, v] of Object.entries(r)) assert.ok(Number.isFinite(v), k)
    trace.push(r)
    timeseries.update(JSON.stringify(r))
    path.update(JSON.stringify([a.x, a.y, a.z, a.yaw]))
    last += r.swallowed
    direct = t.directNL
    entered = t.enteredNL
    taken = t.takenNL
    if (j % 500 === 499) console.log(w.ms, last.toFixed(4), entered.toFixed(4), direct.toFixed(4), t.maxError)
  }
  d.motion = path.digest('hex')
  d.all = timeseries.digest('hex')
  d.start = trace.find((v) => v.swallowed > 0)?.ms ?? null
  d.last = trace.findLast((v) => v.swallowed > 0)?.ms ?? null
  d.lipFrames = trace.filter((v) => v.lip > 0).length
  d.during = window(trace, 1, 7)
  d.after = window(trace, 7, 13)
  d.match = ref.cem.map((r) => ({
    animal: r.animal,
    window: r.windowSec,
    during: window(trace, 7 - r.windowSec, 7),
    after: window(trace, 7, 7 + r.windowSec),
  }))
  d.trace = saveTrace(trace)
  d.crop = { ...t }
  d.end = trace.at(-1)
  d.summary = summary(trace)
  d.maxError = w.maxError
  d.integrity =
    checkTract(a) < 1e-5 &&
    w.maxError < 1e-5 &&
    Math.abs((f.initial - f.amount) * mealNL - t.takenNL) < 1e-6 &&
    Math.abs(last - entered - direct) < 1e-6 &&
    Math.abs(t.takenNMol - t.takenNL * (f.nutrition ? f.molarity : 0)) < 1e-6
}
if (mode === 'isolated') {
  d.scope =
    'Isolated oesophageal dose, 20 nL spread over time at the independent capillary reference rate. Zero pharyngeal distension. No free action or drinking claim. Amplitudes are normalized states, not GCaMP.'
  const arms = (d.arms = {})
  for (const mm of [0, 100, 500, 1000]) arms[mm] = bolus(mm, false, {})
  arms.noCalories = bolus(1000, true, {})
  arms.noGr = bolus(1000, false, { Gr43a: true })
  arms.noInterneuron = bolus(1000, false, { IN1: true })
  arms.restore = bolus(1000, false, {})
  const high = arms[1000],
    low = arms[100]
  d.outcome = {
    differentConcentrations: high.hash !== low.hash,
    longerCEM: high.whole.CEM.widthSec > low.whole.CEM.widthSec,
    longerIN1: high.whole.IN1.widthSec > low.whole.IN1.widthSec,
    moreStorage: high.entered > low.entered,
    lessWithoutIN1: high.entered > arms.noInterneuron.entered,
  }
  d.integrity =
    arms.noGr.whole.StN6.peak === 0 &&
    arms.noInterneuron.whole.IN1.peak === 0 &&
    arms.restore.hash === high.hash &&
    Math.abs(high.sucrose - 20) < 1e-7 &&
    Math.abs(low.sucrose - 2) < 1e-7 &&
    arms.noCalories.sucrose === 0
} else run()
assert.ok(clean() && git('rev-parse', 'HEAD') === head)
d.complete = true
save()
console.log('integrity', d.integrity, d.outcome ?? [d.last, d.end.entered, d.end.direct])
if (!d.integrity) process.exitCode = 1
