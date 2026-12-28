// Independent measurements. Each intervention is restricted to a specified
// neural pool. This module is never imported by the simulator or the Worker.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import measurements from './bit_measurement.json' with { type: 'json' }
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const repo = resolve(arg('--source', '.')),
  out = arg('--out'),
  mode = arg('--mode', 'electrode')
assert.ok(out && !existsSync(out) && ['electrode', 'free', 'sated', 'bench'].includes(mode))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
assert.ok(clean())
const load = (path) => import(pathToFileURL(resolve(repo, path)))
const { UnifiedLocalCircuit, CandidateRoom, UNIFIED_G: g } = await load('thirst_circuit/candidate.mjs')
const { prepare } = await load('integrated/room_catalog.mjs')
const sha = (x) => createHash('sha256').update(x).digest('hex')
const { max, abs } = Math
const avg = (x) => x.reduce((a, b) => a + b, 0) / x.length
const ids = (t) => g.byType.get(t) ?? []
const population = (c, k) => (ids(k).length ? avg(Array.from(ids(k), (i) => c.v[i])) : null)
const matched = () =>
  Object.values(measurements.registration.byType).every(
    (k) => JSON.stringify(Array.from(ids(k.maleType), (i) => g.nodes[i].bodyId)) === JSON.stringify(k.bodyIds),
  )
const result = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: false,
  mode,
  complete: false,
  harness: sha(readFileSync(new URL(import.meta.url))),
  tables: sha(readFileSync(new URL('./bit_measurement.json', import.meta.url))),
  scope:
    'Separate tests of signal sign, transmission to the oral motor pools and free contact. A response direction cannot establish an absolute calcium or voltage scale. Free tests use the intact male in the room, not the mounted-female protocol. No rates or conditional outputs are installed in the room code.',
  rows: [],
  checks: { identity: matched() },
  phenotype: {},
}
assert.ok(result.checks.identity)
function save() {
  writeFileSync(out + '.part', JSON.stringify(result, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const brain = () => ({
  glucose: 1,
  isn: new Float64Array(4),
  prwIn: new Float64Array(1),
  prw: new Float64Array(4),
  ipc: new Float64Array(16),
})
function measure(prot, source, cut) {
  const c = new UnifiedLocalCircuit(),
    endo = brain()
  c.initEndocrine(endo)
  const a = { thermal: { water: 0.94, fluid: {} }, h: { akh: 0 } }
  const data = measurements.records.find(
    (r) => r.protocol === prot && r.source === source && r.target === 'CCHa2R-RA',
  )
  // The continuous body has a history. Start the isolated preparation
  // at its unstimulated fixed point so its transient cannot bias the LED blank.
  const record = { source, prot, cut, frames: [], windows: [], preparationSeconds: 20 }
  for (let tick = 0; tick < record.preparationSeconds * 100; tick++) c.stepEndocrine(a, endo, cut)
  // With other endocrine fields clamped, this input touches only ISN.
  // 0.94 water, AKH 0→1 takes ISN from 0.5 to 1. No sweet or water receptors.
  let j = 0
  for (let tick = 0; j < data.times.length; tick++) {
    const on =
      prot === '2s'
        ? (tick >= 2000 && tick < 2200) || (tick >= 5200 && tick < 5400)
        : tick >= 2000 && tick < 5000 && (tick - 2000) % 200 < 100
    a.h.akh = source === 'ISN' && on ? 1 : 0
    // Direct BiT is a pre-update perturbation. Read the actual post-update rate.
    if (source === 'BiT' && on) c.v[ids('PRW004')[0]] = 1
    c.stepEndocrine(a, endo, cut)
    if ((tick + 1) / 100 >= data.times[j]) {
      record.frames.push([data.times[j++], avg(endo.isn), avg(endo.prwIn), avg(endo.prw), avg(endo.ipc)])
    }
  }
  const meanWithin = (col, start, end) =>
    avg(record.frames.filter((r) => r[0] >= start && r[0] < end).map((r) => r[col]))
  for (const [l, h] of data.windows) {
    const delta = (col) => meanWithin(col, l, h) - meanWithin(col, l - (h - l), l)
    record.windows.push({ l, h, ISN: delta(1), BiT: delta(2), RA: delta(3), IPC: delta(4) })
  }
  return record
}
function runElectrodes() {
  for (const prot of ['2s', '30s']) {
    const intact = measure(prot, 'ISN', {}),
      off = measure(prot, 'ISN', { isnBiT: true }),
      led = measure(prot, 'LED', {}),
      direct = measure(prot, 'BiT', {}),
      restore = measure(prot, 'ISN', {})
    result.rows.push(intact, off, led, direct, restore)
    const stable = (r) => r.windows.every((w) => abs(w.BiT) < 1e-9 && abs(w.RA) < 1e-9)
    result.checks['led_' + prot] = stable(led)
    result.checks['off_' + prot] = stable(off) && off.windows.every((w) => w.ISN > 0)
    result.checks['restore_' + prot] = JSON.stringify(intact) === JSON.stringify(restore)
    result.phenotype['polarity_' + prot] = intact.windows.every((w) => w.BiT < 0 && w.RA > 0)
  }
}
const recordNames = [
  'ISN',
  'PRW004',
  'PRW075',
  'IPC',
  'PRW073',
  'GNG060',
  'GNG064',
  'GNG090',
  'GNG572',
  'GNG588',
  'GNG228',
  'GNG108',
  'GNG175',
  'MN9',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
]
function setting(label) {
  const cut = {},
    activate = label === 'on' ? 'PRW075' : label === 'bitOn' ? 'PRW004' : null
  if (label === 'off') cut.PRW075 = true
  if (label === 'bitOff') cut.BiT = true
  if (label === 'byId') cut.bodyIds = Array.from(ids('PRW075'), (i) => g.nodes[i].bodyId)
  if (label === 'noRelay') cut.stateRelays = true
  if (label === 'noTaste') cut.taste = true
  return { activate, cut }
}
function stimulate(c, endo, activate) {
  if (!activate) return
  for (const i of ids(activate)) c.vMean[i] = c.v[i] = 1
  if (activate === 'PRW075') endo.prw.fill(1)
  else endo.prwIn.fill(1)
}
function bench(kind, label, sated) {
  const wet = kind === 'water'
  const { activate, cut } = setting(label)
  const c = new UnifiedLocalCircuit(),
    endo = brain()
  const a = {
    thermal: { water: sated ? 0.94 : 0.6, fluid: {} },
    h: { akh: sated ? 0 : 0.7, insulin: 0.2 },
    brain: { alarm: 0 },
  }
  const s = {
    native: 1,
    crop: 0,
    humidity: [50, 50],
    thirst: sated ? 0 : 1,
    tarsal: new Float64Array(6),
    waterPads: [0, 0],
    waterLips: [0, 0],
    sweetLips: [0, 0],
    sweetLipsMM: [1000, 1000],
  }
  c.initEndocrine(endo)
  const sums = {},
    rows = [],
    digest = createHash('sha256')
  let samples = 0
  for (let tick = 0; tick < 250; tick++) {
    if (tick === 100 || tick === 200) s[wet ? 'waterLips' : 'sweetLips'].fill(+(tick === 100))
    stimulate(c, endo, activate)
    c.stepEndocrine(a, endo, cut)
    stimulate(c, endo, activate)
    c.step(s, a.h, a, cut, 0.01)
    const signal = Object.fromEntries(recordNames.map((k) => [k, population(c, k)]))
    signal.hinge = c.mn4
    signal.labL = c.labL
    signal.labR = c.labR
    signal.receptors = avg(wet ? c.gustation.water : c.gustation.sweet)
    assert.ok(Object.values(signal).every((v) => v === null || Number.isFinite(v)))
    if (tick >= 100 && tick < 200) {
      samples++
      for (const [k, v] of Object.entries(signal)) if (v !== null) sums[k] = (sums[k] ?? 0) + v
    }
    digest.update(JSON.stringify(signal))
    if (tick % 10 === 9) rows.push({ ms: 10 * (tick + 1), ...signal })
  }
  for (const k in sums) sums[k] /= samples
  return { kind, label, sated, cut, activate, means: sums, digest: digest.digest('hex'), rows }
}
function free(kind, label, filled) {
  const cfg = prepare('pool'),
    pure = kind === 'water'
  const { activate, cut } = setting(label)
  const f = cfg.flies[0]
  f.water = filled || !pure ? 0.94 : 0.6
  f.energy = filled || pure ? 0.89 : 0.42
  cfg.food = [
    pure
      ? cfg.food[0]
      : { ...cfg.food[1], x: cfg.food[0].x, y: cfg.food[0].y, r: cfg.food[0].r, protein: 0, molarity: 1 },
  ]
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  const old = c.stepEndocrine
  if (activate)
    c.stepEndocrine = function (animal, e, mask, dt) {
      stimulate(this, e, activate)
      old.call(this, animal, e, mask, dt)
      stimulate(this, e, activate)
    }
  const trace = createHash('sha256'),
    frames = []
  let sip = 0,
    contact = 0,
    swallow = 0,
    peak = 0,
    sum = 0,
    steps = 0,
    last = 0
  for (let j = 0; j < 300; j++) {
    const s = a.stats,
      v = s.intakeBySource[0],
      prev = s.foodNL + s.waterNL
    w.step()
    const frame = [
      w.ms,
      a.x,
      a.y,
      a.z,
      a.yaw,
      s.waterNL,
      s.foodNL,
      a.thermal.water,
      a.e,
      c.mn9,
      c.mn4,
      c.labL,
      c.labR,
      a.brain.mouth.open,
      population(c, 'PRW075'),
      population(c, 'PRW004'),
      a.digest.crop,
      +!!a.jaw.last?.valve,
    ]
    assert.ok(frame.every(Number.isFinite))
    trace.update(JSON.stringify(frame))
    if (j % 10 === 9) frames.push(frame)
    if (s.intakeBySource[0] > v) {
      sip += 10
      last = w.ms
    }
    if (s.waterNL + s.foodNL > prev) swallow += 10
    if (a.jaw.last?.valve) contact += 10
    peak = max(peak, c.mn9)
    sum += population(c, 'PRW075')
    steps++
  }
  return {
    kind,
    label,
    filled,
    cut,
    activate,
    cfg,
    frames,
    digest: trace.digest('hex'),
    water: a.stats.waterNL,
    food: a.stats.foodNL,
    draw: a.stats.intakeBySource[0],
    sip,
    contact,
    swallow,
    last,
    peak,
    RA: sum / steps,
    spikes: [...a.reproductive.engagement.terminal.total],
  }
}
if (mode === 'electrode') runElectrodes()
else {
  const isolated = mode === 'bench'
  result.columns = isolated
    ? null
    : [
        'ms',
        'x',
        'y',
        'z',
        'yaw',
        'waterNL',
        'foodNL',
        'bodyWater',
        'energy',
        'MN9',
        'MN4',
        'labL',
        'labR',
        'open',
        'RA',
        'BiT',
        'crop',
        'valve',
      ]
  for (const filled of isolated ? [false, true] : [mode === 'sated'])
    for (const kind of ['water', 'sugar']) {
      const block = {}
      for (const key of ['intact', 'off', 'on', 'bitOff', 'bitOn', 'noRelay', 'noTaste', 'byId', 'restore']) {
        const r = (isolated ? bench : free)(kind, key, filled)
        block[key] = r
        result.rows.push(r)
        console.log(
          kind,
          filled,
          key,
          isolated
            ? [r.means.MN9, r.means.hinge, r.means.labL, r.means.labR]
            : [r.draw, r.water, r.food, r.sip, r.contact],
        )
        if (!isolated) save()
        global.gc?.()
      }
      const suffix = kind + Number(filled)
      result.checks['reconnect_' + suffix] = block.restore.digest === block.intact.digest
      result.checks['typeIDs_' + suffix] = block.byId.digest === block.off.digest
      if (!isolated) {
        result.checks['noTaste_' + suffix] = block.noTaste.draw === 0
        result.checks['hasOpportunity_' + suffix] = block.intact.draw > 0
        if (kind === 'water') {
          result.phenotype['ra_' + suffix] = block.off.sip > block.intact.sip && block.intact.sip > block.on.sip
          result.phenotype['bit_' + suffix] =
            block.bitOff.sip < block.intact.sip && block.intact.sip < block.bitOn.sip
        } else
          result.phenotype['bit_' + suffix] =
            block.bitOff.sip > block.intact.sip && block.intact.sip > block.bitOn.sip
      }
    }
}
assert.ok(clean() && git('rev-parse', 'HEAD') === result.gitHead)
result.complete = true
result.integrity = Object.values(result.checks).every(Boolean)
result.allPassed =
  result.integrity && Object.keys(result.phenotype).length > 0 && Object.values(result.phenotype).every(Boolean)
save()
console.log(result.checks, result.phenotype)
if (!result.integrity || (!result.allPassed && mode !== 'bench')) process.exitCode = 1
