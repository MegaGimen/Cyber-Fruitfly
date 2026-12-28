// The isolated retina is presented with the same images under each
// intervention. Keep unconnected existing afferents at rest. No movement
// is simulated in this preparation. Test free dyads independently.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { anatomy, decode } from '../radial/motion.mjs'
import { advanceFrontal, frontalState } from '../thirst_circuit/frontal_vision.mjs'
import { sampleMotion, freshVisual } from '../thirst_circuit/retinal_motion.mjs'
import graph from '../thirst_circuit/frontal_network.json' with { type: 'json' }
import fields from '../thirst_circuit/frontal_fields.json' with { type: 'json' }
import registry from './frontal_registry.json' with { type: 'json' }
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const out = opt('--out')
assert.ok(out && !existsSync(out))
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  complete: false,
  harness: createHash('sha256')
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  scope:
    'Matched retinal fields with no scene labels. Only 66 new cells are free in this isolated preparation. The three shared LoVP18 currents are delivered to their existing input port but the 3 cells and all other previous cells are clamped silent. Outputs below are new synaptic contributions, not actions.',
  checks: {},
  rows: {},
  readout: {},
}
const { abs, max, cos, PI, sin, asin, atan2 } = Math
const vec = (k) => new Float64Array(graph.sizes[k])
const { left, rays } = anatomy
const deg = PI / 180
const xy = Array.from(left, (_, i) => [atan2(rays[3 * i + 1], rays[3 * i]) / deg, asin(rays[3 * i + 2]) / deg])
const fieldGroups = [...new Set(graph.inputs.map((v) => v[4]))]
function geometry() {
  const t = registry.filter((x) => x.type === 'LoVP92')
  const source = new Set()
  let error = 0,
    minCoverage = 1
  for (const eye of fields.eyes) {
    const raw = decode(eye.weights)
    const w = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
    let k = 0
    for (const cell of eye.targets) {
      let norm = 0
      for (const [id, type, axis] of eye.sources) {
        assert.ok(['L1', 'L2', 'L3'].includes(type))
        assert.equal(+left[axis], +(cell[3] === 'L'))
        source.add(id)
        norm += abs(w[k] + w[k + 1] + w[k + 2] + w[k + 3])
        k += 4
      }
      assert.ok(cell[4] > 0)
      error = max(error, abs(cell[4] - norm))
    }
    assert.equal(w.length, k)
  }
  for (const row of registry)
    minCoverage = Math.min(minCoverage, row.unsigned / (row.unsigned + row.unregistered))
  const duplicates = graph.inputs.filter((e) => e[0] === 'middle')
  report.readout.geometry = {
    sources: source.size,
    minCoverage,
    error,
    shared: duplicates.map((x) => x[3]),
    meanAbsoluteAzimuth: t.reduce((v, r) => v + abs(r.azimuth), 0) / t.length,
  }
  report.checks.frontRegistration =
    t.length === 13 && registry.length === 59 && source.size === mCount() && error < 1e-7
  report.checks.noDuplicateOwner =
    duplicates.length === 3 && duplicates.every((x) => !graph.newCells.some((n) => n[0] === x[2]))
  report.checks.noDuplicateEdge =
    new Set(
      Object.values(graph.edges)
        .flat()
        .map((x) => x[4] + '>' + x[5]),
    ).size === 3132
}
function mCount() {
  return fields.eyes.reduce((s, e) => s + e.sources.length, 0)
}
function series(name, mode, cut = {}) {
  const q = frontalState(),
    m = freshVisual(),
    px = new Float64Array(left.length)
  const a = {
    brain: { lc: vec('lc') },
    reproductive: { engagement: { engage: vec('engage') } },
    optics: { camera: { pixels: px } },
    thirstCandidate: {
      objectMotion: m,
      launch: { rate: vec('launch') },
      court: { front: q, convergence: { membrane: vec('middle') }, vis: vec('vis'), pc: vec('pc') },
    },
  }
  const ids = cut.bodyIds ? new Set(cut.bodyIds) : null
  const images = createHash('sha256'),
    hash = createHash('sha256')
  const group = () => Object.fromEntries(fieldGroups.map((t) => [t, 0]))
  const r = {
    mode,
    cut,
    peak: group(),
    negative: group(),
    maxRate: group(),
    maxVoltage: group(),
    summary: [],
    maxMiddle: 0,
    maxEngage: 0,
    spikes: {},
    maxFrontal: 0,
    maxRaw: 0,
  }
  const peak = (rows) => rows.reduce((u, v) => max(abs(v), u), 0)
  const values = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
  for (let j = 0; j < 110; j++) {
    const x = mode === 'reverse' ? 100 - 2 * j : 2 * j - 100
    for (let i = 0; i < px.length; i++) {
      const [u, v] = xy[i]
      const match =
        mode === 'screen' ||
        (mode === 'disk' && cos(u * deg) * cos(v * deg) > cos(25 * deg)) ||
        (mode === 'side' && cos((u - 90) * deg) * cos(v * deg) > cos(25 * deg)) ||
        (mode === 'floor' && abs(v + 40) <= 25) ||
        ((mode === 'motion' || mode === 'reverse') && abs(u - x) < 15 && abs(v) < 40)
      px[i] = match && j >= 10 && j < 90 ? 0.05 : 0.65
    }
    images.update(values(px))
    advanceFrontal(a, cut, ids)
    sampleMotion(m, px, cut)
    hash.update(values(q.transfer)).update(values(q.current)).update(values(q.local))
    for (const target of Object.values(q.output)) hash.update(values(target))
    r.maxMiddle = max(r.maxMiddle, peak(q.output.middle))
    r.maxEngage = max(r.maxEngage, peak(q.output.engage))
    r.maxFrontal = max(r.maxFrontal, peak(q.local))
    r.maxRaw = max(r.maxRaw, peak(q.transfer))
    for (let i = 0; i < graph.inputs.length; i++) {
      const [owner, k, , , t] = graph.inputs[i]
      const u = q.transfer[i]
      r.peak[t] = max(r.peak[t], u)
      r.negative[t] = Math.min(r.negative[t], u)
      if (owner === 'local') {
        r.maxRate[t] = max(r.maxRate[t], q.local[k])
        r.maxVoltage[t] = max(r.maxVoltage[t], q.spikes.vm[k])
      }
    }
    if ((j + 1) % 5 === 0)
      r.summary.push([
        (j + 1) * 10,
        peak(q.transfer),
        peak(q.local),
        peak(q.output.middle),
        peak(q.output.engage),
      ])
  }
  for (let i = 0; i < graph.newCells.length; i++) {
    const t = graph.newCells[i][2]
    r.spikes[t] = (r.spikes[t] ?? 0) + q.spikes.total[i]
  }
  r.image = images.digest('hex')
  r.digest = hash.digest('hex')
  assert.ok(Number.isFinite(r.maxEngage + r.maxFrontal + r.maxRaw + r.maxMiddle))
  report.rows[name] = r
  console.log(
    name,
    r.peak.LoVP92.toFixed(3),
    r.peak.LoVP18.toFixed(3),
    r.maxFrontal.toFixed(3),
    r.maxEngage.toFixed(3),
  )
  return r
}
geometry()
const a = series('darkDisk', 'disk')
const s = series('side', 'side'),
  b = series('blank', 'blank'),
  l = series('bar', 'motion'),
  r = series('opposite', 'reverse')
series('floor', 'floor')
const w = series('flash', 'screen'),
  d = series('lightOff', 'screen', { blind: true }),
  f = series('motionOff', 'motion', { motionNull: true })
const t = series('tm', 'disk', { TmY21: true }),
  m = series('dm', 'disk', { Dm3: true }),
  both = series('both', 'disk', { TmY21: true, Dm3: true })
const cut = series('lobula', 'screen', { LoVP18: true })
const bodyIds = graph.inputs.filter((e) => e[4] === 'LoVP18').map((e) => e[3])
const byId = series('byID', 'screen', { bodyIds }),
  block = series('column', 'screen', { L1: true, L2: true, L3: true })
const again = series('restore', 'screen')
Object.assign(report.checks, {
  firstRegistration: a.peak.LoVP92 > 0 && a.negative.LoVP92 < 0,
  blank: b.maxRaw === 0 && b.maxEngage === 0,
  blind: d.maxRaw === 0 && d.maxEngage === 0 && w.image === d.image,
  noLamina: block.maxRaw === 0 && block.maxEngage === 0,
  motionNull: f.maxRaw === 0 && l.image === f.image,
  distinctFields: r.digest !== l.digest && a.digest !== s.digest,
  removeTmY21: a.image === t.image && abs(a.peak.LoVP92 - t.peak.LoVP92) > 1e-8,
  removeDm3: a.image === m.image && a.digest !== m.digest && t.digest !== both.digest,
  sharedMask: cut.digest === byId.digest && cut.maxRate.LoVP18 === 0 && w.image === byId.image,
  restore: w.digest === again.digest,
})
report.readout.referenceAzimuth = xy.reduce((s, a) => s + abs(a[0]), 0) / xy.length
report.readout.frontBias = report.readout.geometry.meanAbsoluteAzimuth < report.readout.referenceAzimuth
report.readout.frontSpecificity = max(a.peak.LoVP92, -a.negative.LoVP92) > max(s.peak.LoVP92, -s.negative.LoVP92)
report.readout.newContactSignal = w.maxEngage > 0 && cut.maxEngage < w.maxEngage
report.readout.movingFrontRecruitment = l.maxRate.LoVP92 > 0 || r.maxRate.LoVP92 > 0
report.integrity = Object.values(report.checks).every(Boolean)
report.allPassed =
  report.integrity &&
  report.readout.frontBias &&
  report.readout.frontSpecificity &&
  report.readout.newContactSignal &&
  report.readout.movingFrontRecruitment
report.complete = true
assert.equal(git('rev-parse', 'HEAD'), report.gitHead)
writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
console.log(report.checks, report.readout)
if (!report.allPassed || report.gitDirty) process.exitCode = 1
