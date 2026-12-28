// A single calcium trace repeated across B1 reconstructions is one observation.
// The simulator receives only the signed particle-velocity waveform. No group
// labels, tuning curves or stimulus times are passed to neural code.
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import reference from './b1_observations.json' with { type: 'json' }
const opt = (k, f) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : f)
const root = resolve(opt('--source', '.')),
  path = opt('--out')
assert.ok(path && !existsSync(path), 'Use --out with a new filename')
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const load = (k) => import(pathToFileURL(resolve(root, k)).href)
const { ReproductiveCircuit } = await load('reproduction/oviposition.mjs')
const { bindHearing } = await load('thirst_circuit/hearing.mjs')
const db = JSON.parse(readFileSync(resolve(root, 'thirst_circuit/auditory.json')))
const { abs, max, sin, PI, sqrt } = Math
const sha = () => createHash('sha256')
const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length
const ranks = (x) => x.map((t) => 1 + x.filter((z) => z < t).length + (x.filter((z) => z === t).length - 1) * 0.5)
function corr(x, y) {
  const a = mean(x),
    b = mean(y)
  const prod = x.reduce((s, v, i) => s + (v - a) * (y[i] - b), 0)
  const sd = sqrt(x.reduce((s, v) => s + (v - a) ** 2, 0) * y.reduce((s, v) => s + (v - b) ** 2, 0))
  return sd > 0 ? prod / sd : null
}
const families = ['CB1078', 'CB1542', 'CB2162', 'CB3245', 'CB2364']
const groups = Object.fromEntries(
  families.map((t) => [t, db.groups.relay.flatMap((id, i) => (db.cells[id][1] === t ? [i] : []))]),
)
groups.B1 = [...groups.CB1078, ...groups.CB1542]
assert.equal(groups.B1.length, 26)
const records = {},
  checks = {},
  outcomes = {}
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  scope:
    'Baker et al. 2022 aggregate response profile. Empty virgin female receiver. 5 s pre, 4 s signal, 10 s post. Predicted responses average baseline-subtracted activity for 8 s starting at onset. Ranks and correlation are profile comparisons only, not a conversion of fluorescence to spikes. A 250 Hz 3-cycle pulse/4 mm/s peak is an approximation. No fitting to copulation.',
  measured: reference,
  candidateIds: groups.B1.map((i) => db.groups.relay[i]),
  records,
  checks,
  outcomes,
}
assert.ok(!report.gitDirty)
function save() {
  writeFileSync(path + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(path + '.part', path)
}
function observe(b, x) {
  const v = {
    joA: x.activity[0],
    joB: x.activity[1],
    vpoEN: mean(b.vpoEN),
    pC2: mean(b.pC2l),
    vpo: mean(b.vpo),
    aperture: b.aperture,
  }
  for (const k in groups) {
    const ix = groups[k]
    v[k] = ix.reduce((s, i) => s + x.rate.relay[i], 0) / ix.length
  }
  return v
}
function play(name, hz, ipi = 0, phase = 0) {
  const b = new ReproductiveCircuit()
  const s = {
    sound: 0,
    pressure: 0,
    alarm: 0,
    compliance: 0,
    siteSugar: 0,
    hunger: 0.3,
    uterinePressure: 0,
    terminalTouch: 0,
  }
  const fly = { brain: { banc: b }, stimulus: s, thirstCandidate: {} }
  bindHearing(fly)
  const x = fly.thirstCandidate.hearing
  const n = s.acoustic.length,
    sub = n / 10
  assert.ok(Number.isInteger(sub) && sub >= 1)
  const sampleRate = sub * 1000
  const baseline = {},
    response = {},
    peak = {},
    end = {}
  const signal = sha(),
    trace = sha()
  let ss = 0,
    ns = 0
  for (let k = -500; k < 1400; k++) {
    const on = k >= 0 && k < 400
    s.acoustic.fill(0)
    if (on)
      for (let j = 0; j < n; j++) {
        const tick = k * n + j
        const local = ipi ? tick % (ipi * sub) : tick
        const v = ipi && local >= 12 * sub ? 0 : 4 * sin((2 * PI * hz * local) / sampleRate + phase)
        ns++
        ss += v * v
        s.acoustic[j] = v
      }
    if (on) signal.update(new Uint8Array(s.acoustic.buffer))
    b.step(s, { sp: 0, load: 0 }, {}, 0.01)
    const raw = observe(b, x)
    for (const [key, v] of Object.entries(raw)) {
      assert.ok(Number.isFinite(v))
      if (k < 0) baseline[key] = (baseline[key] ?? 0) + v / 500
      if (k >= 0 && k < 800) {
        response[key] = (response[key] ?? 0) + (v - baseline[key]) / 800
        peak[key] = max(peak[key] ?? 0, v)
      }
      if (k >= 1300) end[key] = (end[key] ?? 0) + v / 100
    }
    trace.update(JSON.stringify(raw))
  }
  assert.equal(x.steps, 19000)
  const r = {
    hz,
    ipi,
    phase,
    sampleRate,
    signalRms: sqrt(ss / ns),
    baseline,
    response,
    peak,
    end,
    wave: signal.digest('hex'),
    trace: trace.digest('hex'),
  }
  records[name] = r
  console.log(
    name,
    sampleRate,
    ...[r.signalRms, response.B1, response.vpoEN, response.vpo, peak.aperture].map((z) => z.toFixed(6)),
  )
  save()
}
const tones = reference.tone_hz.values.map((f) => 'f' + f)
const pulses = reference.ipi_ms.values.map((k) => 'i' + k)
for (const f of [500, 800, 200, 300, 100]) play('f' + f, f)
play('quadrature500', 500, 0, PI / 2)
for (const v of reference.ipi_ms.values) play('i' + v, 250, v)
play('i79', 250, 79)
play('blank', 0)
play('repeat', 250, 36)
function assess(list, observed) {
  const columns = {}
  for (const label of ['B1', 'CB1078', 'CB1542']) {
    const values = list.map((k) => records[k].response[label])
    const peak = list[values.indexOf(max(...values))]
    columns[label] = {
      values,
      peak,
      pearson: corr(values, observed),
      spearman: corr(ranks(values), ranks(observed)),
    }
  }
  return columns
}
report.frequency = assess(tones, reference.tone_hz.observed)
report.ipi = assess(pulses, reference.ipi_ms.observed)
report.alternative79 = assess(
  pulses.map((k) => (k === 'i76' ? 'i79' : k)),
  reference.ipi_ms.observed,
)
checks.noAlias =
  records.f800.sampleRate > 1600 && tones.every((k) => abs(records[k].signalRms - 4 / sqrt(2)) < 1e-8)
checks.phase = abs(records.f500.signalRms - records.quadrature500.signalRms) < 1e-8
checks.blank = records.blank.peak.B1 === 0 && records.blank.peak.aperture === 0
checks.repeat = records.i36.wave === records.repeat.wave && records.i36.trace === records.repeat.trace
outcomes.frequencyPeak = report.frequency.B1.peak === 'f300'
outcomes.intervalPeak = report.ipi.B1.peak === 'i16'
outcomes.decreasing = pulses.slice(1).every((k, i) => records[k].response.B1 < records[pulses[i]].response.B1)
outcomes.receptivityPeak = pulses.every((k) => k === 'i36' || records.i36.response.vpo > records[k].response.vpo)
report.mechanism = Object.values(checks).every(Boolean)
report.allPassed = report.mechanism && Object.values(outcomes).every(Boolean)
assert.ok(clean() && report.gitHead === git('rev-parse', 'HEAD'))
report.complete = true
save()
console.log(checks, outcomes)
if (!report.allPassed) process.exitCode = 1
