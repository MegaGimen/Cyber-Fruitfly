// Passive attribution. The independent spiking preparation never drives
// the animal. Only incoming counts and the actual presynaptic history enter
// those membranes. No action, volume, label or food category enters them.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const [repo, out, scene = 'pool', ticks = '300', mask = ''] = process.argv.slice(2)
const N = Number(ticks)
assert.ok(out && !existsSync(out) && Number.isInteger(N) && N > 0)
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const sha = () => createHash('sha256')
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const source = (k) => JSON.parse(readFileSync(resolve(repo, k + '.json')))
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const { makeBank, integrateRelease, releaseScale } = await load('thirst_circuit/release_bank')
const freq = source('thirst_circuit/engagement').reference.referenceHz
const { base, nodes } = source('thirst_circuit/oral_motifs')
const { min, max, abs } = Math
const cut = {}
for (const token of mask.split(',').filter(Boolean)) {
  if (/^\d+$/.test(token)) (cut.bodyIds ??= []).push(Number(token))
  else cut[token] = true
}
const cfg = prepare(scene)
const w = new CandidateRoom(cfg, { cut })
const a = w.flies[0]
const c = a.thirstCandidate.circuit
const g = c.g
const channels = [
  'LB3a',
  'LB3b',
  'LB3c',
  'PhG3',
  'PhG4',
  'PhG1a',
  'PhG1b',
  'GNG228',
  'ANXXX462a',
  'ANXXX462b',
  'GNG042',
  'GNG015',
  'GNG017',
  'GNG585',
  'GNG472',
  'GNG120',
  'GNG175',
  'GNG229',
  'GNG089',
  'GNG108',
  'GNG094',
  'GNG588',
  'GNG414',
  'GNG256',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
  'MN9',
]
const selected = nodes.flatMap((n, i) => (n.mods.includes('motif') ? [base + i] : []))
const meta = selected.map((i) => {
  const n = g.nodes[i]
  assert.ok(g.dendriticLoad[i] && n.idx === nodes[i - base].idx)
  return {
    i,
    id: n.bodyId,
    cell: n.type,
    side: n.side,
    load: g.dendriticLoad[i],
    signed: {},
    fast: 0,
    negative: 0,
    positive: 0,
    peakDrive: 0,
    minDrive: 0,
    peakRate: 0,
    firstActive: null,
    peakVoltage: 0,
    firstSpike: null,
    spikes: 0,
  }
})
const bank = makeBank(selected.length)
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  scene,
  cut,
  ticks: N,
  complete: false,
  initial: cfg,
  scope:
    'Observed membrane states are distinguished from a downstream disconnected open-loop spiking replay. Current is sampled from the actual previous 10 ms presynaptic sample. Signed anatomical contributions are not a decomposition of nonlinear population firing. The spike model is not a validation of the voltage conversion.',
  frequencyHz: freq,
  releaseScale,
  meta,
  peak: {},
  first: {},
  last: {},
  frames: [],
  exposure: 0,
  pureStarts: null,
}
assert.ok(!d.gitDirty && selected.length === 15)
const active = sha(),
  motion = sha(),
  neural = sha()
const rates = channels.map((k) => g.byType.get(k))
assert.ok(rates.every((v) => v?.length))
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
for (let j = 0; j < N; j++) {
  for (let u = 0; u < selected.length; u++) {
    const i = selected[u],
      m = meta[u]
    let balance = 0
    for (const [k, weight] of g.incoming[i]) {
      const src = g.nodes[k]
      const hz = src.type.startsWith('LB3') || src.type.startsWith('Lg') ? 100 : freq
      const v = c.v[k] * weight * hz
      balance += v
      if (v > 0) m.positive += v * 0.01
      if (v < 0) m.negative += v * 0.01
      m.signed[src.type] = (m.signed[src.type] ?? 0) + v * 0.01
    }
    const v = balance * releaseScale
    m.peakDrive = max(m.peakDrive, v)
    m.minDrive = min(m.minDrive, v)
    const blocked =
      cut[m.cell] ||
      cut.bodyIds?.includes(m.id) ||
      (cut.Clavicle && m.cell === 'ANXXX462a') ||
      (cut.Quasimodo && m.cell === 'GNG042')
    m.spikes += integrateRelease(bank, u, balance, 1, blocked)
    m.peakVoltage = max(m.peakVoltage, bank.vm[u])
    if (bank.count[u]) m.firstSpike ??= w.ms + 0.1 * bank.time[5 * u]
  }
  const before = a.foodIntake * 150
  w.step()
  const q = a.digest,
    t = a.stimulus
  const r = {
    ms: w.ms,
    foot: max(...t.waterPads),
    lip: max(...t.lipTouch),
    receptor: max(...c.gustation.waterRelease),
    buccal: q.volume * 150,
    waterInPharynx: c.motif.water,
    tasteInPharynx: c.motif.sugar,
    draw: q.cavity.tract.takenNL,
    water: a.stats.waterNL,
    food: a.stats.foodNL,
    swallow: a.foodIntake * 150 - before,
    mouth: a.brain.mouth.open,
    gate: a.oral.gate,
    x: a.x,
    y: a.y,
  }
  for (let h = 0; h < channels.length; h++) r[channels[h]] = max(...rates[h].map((k) => c.v[k]))
  for (const m of meta) {
    const v = c.v[m.i]
    m.peakRate = max(m.peakRate, v)
    if (v > 0) m.firstActive ??= w.ms
  }
  const values = Object.values(r)
  assert.ok(values.every(Number.isFinite))
  for (const [k, x] of Object.entries(r)) {
    d.peak[k] = max(d.peak[k] ?? -Infinity, x)
    if (x > 0) {
      d.first[k] ??= w.ms
      d.last[k] = w.ms
    }
  }
  if (r.lip) d.exposure++
  d.columns ??= Object.keys(r)
  if (j % 5 === 0 || j === N - 1) d.frames.push(values.map((x) => Number(x.toPrecision(9))))
  d.end = r
  active.update(JSON.stringify(values))
  motion.update(
    JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw, a.speed, a.proboscis, a.foodIntake, ...a.oral.spread]),
  )
  neural.update(JSON.stringify([...c.v, ...c.vMean]))
}
for (const m of meta)
  m.signed = Object.fromEntries(
    Object.entries(m.signed)
      .filter(([, v]) => v !== 0)
      .sort((a, b) => abs(b[1]) - abs(a[1])),
  )
d.active = active.digest('hex')
d.motion = motion.digest('hex')
d.neural = neural.digest('hex')
d.balance = w.maxError
d.complete = true
d.integrity = clean() && git('rev-parse', 'HEAD') === d.gitHead && d.balance < 1e-5
save()
console.log(scene, cut, d.end.food, d.end.water, d.peak.MN9, w.maxError)
for (const m of meta)
  console.log(m.id, m.cell, m.peakRate.toFixed(4), m.peakDrive.toFixed(2), m.peakVoltage.toFixed(2), m.spikes)
if (!d.integrity) process.exitCode = 1
