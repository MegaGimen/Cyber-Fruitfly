// Counterfactual pulses after a visually initiated flight. Test-only
// currents enter the five annotated cells before their membrane update.
// The default controller never receives this assay or a landing label.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, out, mode = 'panel', extra = ''] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (file) => import(pathToFileURL(resolve(repo, file + '.mjs')))
const read = (file) => JSON.parse(readFileSync(resolve(repo, file + '.json')))
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const hash = () => createHash('sha256')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { diskLab } = await load('radial/disk')
const { project: P, types } = await load('motor/connect')
const { saveCandidate, restoreCandidate } = await load('thirst_circuit/checkpoint')
const db = read('thirst_circuit/landing_inputs')
const slots = (key, type) => db.groups[key].flatMap((k, j) => (db.cells[k][1] === type ? [j] : []))
const samples = [
  ['vpre', 'IN12B002'],
  ['local', 'IN06B019'],
  ['local', 'IN19A004'],
  ['relay', 'IN12A001'],
].map(([k, n]) => [k, n, slots(k, n)])
const bodies = db.groups.moon.map((k) => db.cells[k][0])
assert.deepEqual(bodies, [19175, 20010, 25153, 19457, 24357])
const dlm = [],
  dvm = []
types.ifm.forEach((v, i) => (v.startsWith('DLMn') ? dlm : dvm).push(i))
assert.equal(dlm.length, 10)
assert.equal(dvm.length, 14)
const { max, min, abs } = Math
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
const part = (v, indices) => indices.reduce((s, i) => s + v[i], 0) / indices.length
const dbhead = git('rev-parse', 'HEAD')
const outside = Object.fromEntries(
  extra
    .split(',')
    .filter(Boolean)
    .map((k) => [k, true]),
)
const make = () => ({ w: new CandidateRoom(diskLab({ rv: 20 }), { cut: { ...outside } }), meta: {} })
const d = {
  gitHead: dbhead,
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  mode,
  extra,
  bodies,
  scope:
    'Pulse and cut controls only, 1 s beginning 2 s after a visual disk starts. No mechanical load is placed on the fly. Current amplitude is in existing normalized input units, not the optogenetic intensity. Not a folding or touchdown test.',
  arms: {},
  checks: {},
}
assert.ok(!d.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d) + '\n')
  renameSync(out + '.part', out)
}
const base = make()
let first = null
for (let k = 0; k < 200; k++) {
  base.w.step()
  if (base.w.flies[0].thorax.air.total) first ??= base.w.ms
}
const tag = 'tarsus-' + dbhead,
  bytes = saveCandidate(base, tag)
const before = base.w.flies[0]
d.prefix = {
  flight: first,
  stroke: before.body.stroke,
  height: before.z,
  foot: before.mech.foot,
  digest: hash().update(bytes).digest('hex'),
}
const inputs = ['wingsIN', 'drive', 'boost', 'tect', 'restrict', 'dvmIN', 'swerve', 'raise']
function run({ pads = 0, current = 0, cut = {}, mask = 31 } = {}) {
  const { w } = restoreCandidate(bytes, make, tag)
  const a = w.flies[0],
    f = a.brain.wings,
    g = a.brain.environment.flight,
    p = a.body,
    h = a.thorax,
    t = a.thirstCandidate,
    q = t.wingPower
  const z = {
    pads,
    current,
    cut,
    mask,
    count: 0,
    pulse: 0,
    frames: [],
    means: {},
    peak: {},
    by710: null,
    firstQuiet: null,
    lateLarge: false,
  }
  let event = false
  const meter = hash(),
    motion = hash(),
    kernel = hash()
  const origin = h.feedback,
    link = P['contactIN>moon']
  h.feedback = function (fly, s, off) {
    origin.call(this, fly, s, off)
    if (event) for (let j = 0; j < 6; j++) if (pads & (1 << j)) s.pads[j] = 1
  }
  P['contactIN>moon'] = (x, y, weight) => {
    const v = link(x, y, weight)
    z.count++
    if (event) {
      z.pulse++
      for (let j = 0; j < y.length; j++) if (mask & (1 << j)) y[j] += current
    }
    return v
  }
  const parts = Object.fromEntries(inputs.map((k) => [k, new Float64Array(24)]))
  const old = Object.fromEntries(inputs.map((k) => [k, P[k + '>ifm']]))
  for (const k of inputs)
    P[k + '>ifm'] = (x, y, weight) => {
      const tmp = parts[k]
      tmp.set(y)
      const v = old[k](x, y, weight)
      for (let j = 0; j < 24; j++) tmp[j] = y[j] - tmp[j]
      return v
    }
  const scaleKey = ['early', 'afterRise', 'limit', 'after']
  let late = 0
  try {
    Object.assign(w.cut, cut)
    for (let j = 0; j < 200; j++) {
      event = j < 100
      for (const row of Object.values(parts)) row.fill(0)
      w.step()
      const ms = w.ms - 2000
      assert.equal(ms, (j + 1) * 10)
      const spikes = (ids) =>
        f.power.spikes.reduce((s, word) => s + ids.reduce((n, k) => n + ((word >>> k) & 1), 0), 0)
      const v = {
        ms,
        z: a.z,
        foot: a.mech.foot,
        sensor: mean(a.stimulus.pads),
        moon: mean(f.moon),
        DNp07: 0.5 * (f.land[0] + f.land[1]),
        DNp10: 0.5 * (f.land[2] + f.land[3]),
        upper: mean(g.upper),
        launch: mean(g.drive),
        boost: mean(f.boost),
        descending: mean(f.drive),
        primary: mean(q.relay),
        dlm: part(f.ifm, dlm),
        dvm: part(f.ifm, dvm),
        dSpike: spikes(dlm),
        vSpike: spikes(dvm),
        calcium: mean(p.calcium),
        stroke: p.stroke,
        freq: p.frequency,
        force: h.force,
        flight: h.air.total,
      }
      if (mode === 'hinge') {
        const x = q.hinge
        assert.ok(x, 'Missing hinge state')
        for (const key of ['iii1', 'iii3']) {
          v[key + 'L'] = x.rate[key][0]
          v[key + 'R'] = x.rate[key][1]
          v[key + 'LeftInput'] = x.input[key][0]
          v[key + 'RightInput'] = x.input[key][1]
        }
        v.newInput = x.extra.reduce((s, w) => s + abs(w), 0)
        v.lastInterval = x.intervals
        for (let k = 0; k < samples.length; k++) {
          const [name, kind, jj] = samples[k]
          if (name === 'local' && kind === 'IN06B019') v.axInhibitory = part(q.feedback.cells, jj)
        }
      }
      for (const [k, label, items] of samples)
        v[label] = part(
          k === 'relay' ? q.relay : k === 'local' ? q.feedback.cells : t.circuit.maintenance.vpre,
          items,
        )
      const charge = new Float64Array(24)
      for (const k of inputs) {
        v[k + 'DLM'] = part(parts[k], dlm)
        v[k + 'DVM'] = part(parts[k], dvm)
        for (let m = 0; m < 24; m++) charge[m] += parts[k][m]
      }
      for (let m = 0; m < 24; m++) charge[m] = f.buf.ifm[m] - charge[m]
      v.additionalDLM = part(charge, dlm)
      v.additionalDVM = part(charge, dvm)
      for (let x = 0; x < 5; x++) v['moon' + bodies[x]] = f.moon[x]
      d.columns ??= Object.keys(v)
      const group = scaleKey[ms <= 100 ? 0 : ms <= 700 ? 1 : ms <= 1000 ? 2 : 3]
      const summary = (z.means[group] ??= { n: 0 })
      summary.n++
      for (const [k, x] of Object.entries(v)) {
        assert.ok(Number.isFinite(x), k)
        z.peak[k] = max(z.peak[k] ?? -Infinity, x)
        summary[k] = (summary[k] ?? 0) + x
      }
      if (ms === 710) z.at710 = v
      if (ms >= 710 && ms <= 1000) late = max(late, p.stroke)
      if (p.stroke < 0.01) z.firstQuiet ??= ms
      if (z.firstQuiet !== null && p.stroke > 0.2) z.lateLarge = true
      if (ms % 50 === 0 || ms <= 100 || ms === 710)
        z.frames.push(Object.values(v).map((x) => +x.toPrecision(8)))
      kernel.update(JSON.stringify(v))
      meter.update(f.moon)
      meter.update(f.land)
      meter.update(f.ifm)
      meter.update(q.feedback.cells)
      motion.update(JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw, p.left, p.right, p.stroke, h.force]))
    }
  } finally {
    P['contactIN>moon'] = link
    for (const k of inputs) P[k + '>ifm'] = old[k]
  }
  for (const data of Object.values(z.means)) for (const k in data) if (k !== 'n') data[k] /= data.n
  z.by710 = late < 0.01
  z.maxStroke710to1000 = late
  z.neural = meter.digest('hex')
  z.trace = kernel.digest('hex')
  z.motion = motion.digest('hex')
  return z
}
const six = { pads: 63 }
const arms =
  mode === 'hinge'
    ? {
        sham: {},
        pads: six,
        strong: { current: 5 },
        noMoon: { ...six, cut: { moon: true } },
        cutByBody: { ...six, cut: { bodyIds: bodies } },
        noShared: { ...six, cut: { noSharedHinge: true } },
        noNew: { ...six, cut: { noNewAxillaryInputs: true } },
        noInhibitory: { ...six, cut: { IN06B019: true } },
        noInhibitoryId: { ...six, cut: { bodyIds: [801459, 801684] } },
        noIii1: { ...six, cut: { iii1: true } },
        noIii3: { ...six, cut: { iii3: true } },
        prior: { ...six, cut: { priorHinge: true } },
        quiet: { cut: { ifm: true } },
        repeat: six,
      }
    : mode === 'basic'
      ? { sham: {}, pads: six, strong: { current: 5 }, quiet: { cut: { ifm: true } }, repeat: six }
      : {
          sham: {},
          pads: six,
          fore: { pads: 3 },
          left: { pads: 21 },
          right: { pads: 42 },
          weak: { current: 0.25 },
          mid: { current: 1 },
          strong: { current: 5 },
          noMoon: { ...six, cut: { moon: true } },
          cutByBody: { ...six, cut: { bodyIds: bodies } },
          noWing: { ...six, cut: { airFeedback: true } },
          noRaise: { ...six, cut: { raiseToPower: true } },
          quiet: { cut: { ifm: true } },
          repeat: six,
        }
for (const [label, x] of Object.entries(arms)) {
  const arm = (d.arms[label] = run(x))
  console.log(
    label,
    arm.by710,
    arm.firstQuiet,
    ...['moon', 'IN12B002', 'IN06B019', 'upper', 'dlm', 'dvm', 'stroke'].map((k) =>
      arm.means.limit[k].toFixed(4),
    ),
  )
  save()
  globalThis.gc?.()
}
const a = d.arms
d.checks = {
  flight: first !== null && d.prefix.stroke > 0.2,
  clock: Object.values(a).every((x) => x.count === 200 && x.pulse === 100),
  repeat: ['motion', 'trace', 'neural'].every((k) => a.pads[k] === a.repeat[k]),
  positiveControl: a.strong.means.limit.moon > 0.99,
  sham: a.sham.means.limit.moon < 0.01,
}
d.outcome = {
  padStop: a.pads.by710,
  neuronStop: a.strong.by710,
  IFMStop: a.quiet.by710,
  recognition: a.noMoon ? a.noMoon.trace === a.cutByBody.trace : null,
  folding: null,
}
d.gitDirty = !clean()
d.integrity = !d.gitDirty && Object.values(d.checks).every(Boolean)
d.complete = true
save()
assert.ok(d.integrity)
