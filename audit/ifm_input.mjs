// Passive whole-animal recording and a separate, disconnected current
// clamp. The latter never writes to the intact preparation or its RNG.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
const [repo, out, condition = 'depleted', seconds = '22', lesion = ''] = process.argv.slice(2)
const ticks = +seconds * 100
assert.ok(repo && out && !existsSync(out) && Number.isInteger(ticks) && ticks > 0)
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const sha = () => createHash('sha256')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const { scene } = await load('survival3/layout')
const { MembraneBank, weakGap } = await load('motor/dlm')
const { id, types, side } = await load('motor/connect')
const book = JSON.parse(readFileSync(resolve(repo, 'motor/projections.json')))
const cut = Object.fromEntries(
  lesion
    .split(',')
    .filter(Boolean)
    .map((k) => [k, true]),
)
const cfg = ['depleted', 'open', 'normal'].includes(condition) ? scene(1, 1, 'normal') : prepare(condition)
if (condition === 'depleted' || condition === 'open') cfg.food = []
if (condition === 'depleted') Object.assign(cfg.flies[0], { energy: 0.38, water: 0.72 })
const w = new CandidateRoom(cfg, { cut }),
  a = w.flies[0],
  f = a.brain.wings,
  m = f.power,
  upper = a.brain.environment.flight
const reference = 0.10875 // Hürkey, Supplementary Table 4, HOM/SNL model, nA. Not a measured in-vivo threshold.
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  condition,
  ticks,
  cut,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  scope:
    'Native sensory trajectories followed by a separate step-current comparison in a disconnected membrane bank. Reference 108.75 pA is a model operating point, not an in-vivo threshold. Voltage sampled at 10 ms boundaries. Events counted at 1 ms.',
  referencePA: 1000 * reference,
  cells: [],
  maxError: 0,
  first: {},
  peak: {},
  signals: [],
  count: { DLM: 0, DVM: 0 },
  flightMS: 0,
}
assert.ok(!d.gitDirty)
const flat = []
for (const key of ['DLM', 'DVM']) {
  const positions = Array.from(id.ifm.keys())
    .filter((i) => types.ifm[i].startsWith(key))
    .sort((x, y) => side.ifm[x] - side.ifm[y])
  for (const [site, i] of positions.entries()) {
    const cell = {
      key,
      body: book.cells[id.ifm[i]][0],
      name: types.ifm[i],
      side: side.ifm[i],
      site,
      slot: i,
      atPeakMs: 0,
      pAPeak: 0,
      postPeak: 0,
      onsetPeak: 0,
      vmPeak: -Infinity,
      aboveMS: 0,
      longestMS: 0,
      spikes: 0,
      first: null,
    }
    d.cells.push(cell)
    flat.push({ cell, bank: key === 'DLM' ? m.dlm : m.elevator.bank, run: 0 })
  }
}
assert.equal(flat.length, 24)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const digest = sha()
const { abs, max } = Math
for (let n = 0; n < ticks; n++) {
  w.step()
  const q = {
    ms: w.ms,
    leg: upper.legSignal,
    raised: upper.wingSignal,
    voluntary: upper.driveMean,
    OA: upper.oa,
    GFC: max(...f.gfc),
    PSI: max(...f.psi),
    giant: max(...f.gf),
    tect: max(...f.tect),
    restrict: max(...f.restrict),
    flightDN: max(...f.drive),
    DLMpA: 0,
    DVMpA: 0,
    DLMmV: -Infinity,
    DVMmV: -Infinity,
    DLMspike: 0,
    DVMspike: 0,
    tonic: max(...f.ifm),
    burst: max(...f.onset),
    power: a.brain.power,
    stroke: a.body.stroke,
    force: a.mech.wingForce,
    z: a.z,
    flights: a.thorax.air.total,
  }
  for (const u of flat) {
    const { cell: c, bank } = u,
      { key, slot: i, site: j } = c
    const pa = 1000 * bank.current[j],
      vm = bank.state[j]
    if (pa > c.pAPeak) {
      c.pAPeak = pa
      c.atPeakMs = w.ms
      c.atPeak = { tonic: f.ifm[i], burst: f.onset[i], vm }
    }
    c.postPeak = max(c.postPeak, f.ifm[i])
    c.onsetPeak = max(c.onsetPeak, f.onset[i])
    c.vmPeak = max(c.vmPeak, vm)
    if (bank.current[j] >= reference) {
      c.aboveMS += 10
      u.run += 10
      c.longestMS = max(c.longestMS, u.run)
    } else u.run = 0
    for (let h = 0; h < 10; h++)
      if ((m.spikes[h] >> i) & 1) {
        c.spikes++
        d.count[key]++
        q[key + 'spike']++
        c.first ??= w.ms - 9 + h
      }
    q[key + 'pA'] = max(q[key + 'pA'], pa)
    q[key + 'mV'] = max(q[key + 'mV'], vm)
  }
  d.columns ??= Object.keys(q)
  const row = Object.values(q)
  assert.ok(row.every(Number.isFinite))
  digest.update(JSON.stringify(row))
  for (const [k, y] of Object.entries(q)) {
    d.peak[k] = max(d.peak[k] ?? -Infinity, y)
    if (y > 0) d.first[k] ??= w.ms
  }
  if (
    n % 50 === 0 ||
    w.ms === d.first.leg ||
    w.ms === d.first.flights ||
    w.ms === d.first.DLMspike ||
    w.ms === d.first.DVMspike ||
    Math.abs(w.ms - (d.first.leg ?? -9999)) < 160
  )
    d.signals.push(row.map((v) => +v.toPrecision(8)))
  if (a.airborne || (a.z > 0.6 && a.stimulus.foot < 0.1 && a.brain.flight > 0.05)) d.flightMS += 10
  d.maxError = max(d.maxError, w.maxError)
  if (w.ms % 5000 === 0) {
    save()
    console.log(w.ms, d.count, d.peak.DLMpA, d.peak.DVMpA, d.peak.z)
  }
}
d.digest = digest.digest('hex')
function disconnected(pa, steps, initial) {
  const v = new MembraneBank(10)
  v.current.fill(0)
  for (let k = 0; k < initial; k++) v.ms(weakGap, steps)
  v.current.fill(pa / 1000)
  const ms = []
  let vm = -Infinity
  for (let h = 1; h <= 1000; h++) {
    if (v.ms(weakGap, steps) & 1) ms.push(h)
    vm = max(vm, v.state[0])
  }
  return { pa, steps, settledMs: initial, first: ms[0] ?? null, count: ms.length, ms, vm }
}
d.clamp = [0, d.peak.DLMpA, d.peak.DVMpA, reference * 1000].flatMap((pa) =>
  [10, 20].map((steps) => disconnected(pa, steps, 200)),
)
d.checks = {
  version: clean() && git('rev-parse', 'HEAD') === d.gitHead,
  cellMap:
    d.cells.filter((c) => c.key === 'DLM').length === 10 && new Set(d.cells.map((c) => c.body)).size === 24,
  counts: d.cells.reduce((n, x) => n + x.spikes, 0) === d.count.DLM + d.count.DVM,
  finite: d.cells.every((c) => Number.isFinite(c.vmPeak)),
  conservation: d.maxError < 1e-5,
  reference: d.clamp.slice(-2).every((x) => x.count > 0),
  zero: d.clamp.slice(0, 2).every((x) => x.count === 0),
}
d.complete = true
d.integrity = Object.values(d.checks).every(Boolean)
save()
console.log(condition, d.count, d.peak.DLMpA, d.peak.DVMpA, d.peak.z, d.integrity)
if (!d.integrity) process.exitCode = 1
