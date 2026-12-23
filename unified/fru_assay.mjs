// Replay the published recording timeline at the ORNs. There is no direct
// current at LH, pC1 or any premotor population. Counts are 10 ms differences.
import { graph } from './native_node.mjs'
import { withCompartments } from './arbors.mjs'
import { readout } from './rivals.mjs'
import { Antennae, evoked } from './antenna.mjs'
import responses from './antenna_response.json' with { type: 'json' }
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/central/', import.meta.url).pathname
const g = withCompartments(graph)
const book = JSON.parse(readFileSync(dir + 'identities.json'))
const keys = book.indices
const ids = Object.keys(book.cells).map(Number)
const verify = process.argv.includes('--check')
const timing = process.argv.includes('--timing')
const out = dir + (timing ? 'timing.json' : 'pulse.json'),
  temp = process.env.CYBER_PULSE ?? out + '.partial'
const all = new Set(ids)
const rows = []
for (const i of ids) {
  const [id, , , , , sign] = book.cells[i]
  assert.equal(g.ids[i], id)
  assert.equal(g.sign[i], sign)
  assert.ok(!g.sensory[i] && !g.motor[i])
  const local = g.arbors[i],
    w = local ?? g.links
  for (let k = local ? 0 : g.ptr[i]; k < (local ? local.length : g.ptr[i + 1]); k++) {
    const j = w[k] & 262143
    if (all.has(j)) rows.push([i, j, w[k] >>> 18])
  }
}
const order = ([i, j], [a, b]) => i - a || j - b
assert.deepEqual(rows.sort(order), book.edges.sort(order))
const index = new Int32Array(g.n).fill(-1)
ids.forEach((i, j) => (index[i] = j))
const configs = ['original', 'Or67d', 'DA1_lPN', 'DC1', 'LC1', 'both', 'LH007m', 'LH008m', 'restore']
const design = []
const original = timing ? JSON.parse(readFileSync(dir + 'pulse.json')) : []
if (timing) {
  for (const ms of [10, 5, 2, 1]) {
    for (const [distance, hz] of [
      [null, 0],
      ...responses,
      ...[40, 100, 150, 200].map((rate) => ['pulse', rate]),
    ]) {
      if (ms * hz > 1000) continue
      const extra = distance === 0.1 || distance === 3 || distance === 'pulse'
      for (const cut of extra ? configs : ['original'])
        for (const phase of [0, 0.25, 0.5, 0.75]) design.push({ base: 0, distance, hz, phase, cut, ms })
    }
  }
} else
  for (const base of [0, 2.25])
    for (const [distance, hz] of [[null, 0], ...responses]) {
      if (distance !== null) assert.equal(evoked(distance), hz)
      const extra = !base && [0.1, 1, 3].includes(distance)
      for (const cut of extra ? configs : ['original'])
        for (const phase of [0, 0.25, 0.5, 0.75]) design.push({ base, distance, hz, phase, cut })
    }
const result = verify
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(temp))
    : []
const round = (x) => +x.toFixed(6) + 0
function trial(spec) {
  const { base, distance, hz, phase, cut, ms = 10 } = spec
  const n = new NerveCord(g, 0.275, 2000, 0.15)
  const odor = new Antennae(phase)
  if (keys[cut] || cut === 'both') {
    for (const label of cut === 'both' ? ['DC1', 'LC1'] : [cut]) for (const i of keys[label]) n.silent[i] = 1
  }
  const frames = [],
    spiked = new Uint32Array(ids.length),
    high = new Float32Array(ids.length),
    low = new Float32Array(ids.length)
  const hash = createHash('sha256')
  let fired = 0,
    events = 0,
    orn = 0
  // Preserve the common 10 ms clock for comparison across input samplers.
  const phaseSpikes = new Uint16Array(ids.length)
  for (let t = 0; t < 315; t++) {
    const stimulus = t >= 215 && t < 265
    odor.left = odor.right = base + (stimulus ? hz : 0)
    let sensory = 0,
      windowFired = 0,
      windowEvents = 0
    phaseSpikes.fill(0)
    for (let tick = 0; tick < 10; tick += ms) {
      odor.drive(n, ms * 0.001, cut === 'Or67d' ? { Or67d: true } : {})
      n.advance(ms * 10)
      windowFired += n.fired
      windowEvents += n.visited
      for (const i of readout.ORN_DA1) sensory += n.spikes[i]
      for (let k = 0; k < n.nEmitted; k++) {
        const i = n.emitted[k],
          j = index[i]
        if (j >= 0) phaseSpikes[j] += n.spikes[i]
      }
    }
    fired += windowFired
    events += windowEvents
    if (stimulus) orn += sensory
    const frame = []
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j]
      const v = membrane(n, i) + 52
      if (t >= 215) {
        high[j] = Math.max(high[j], v)
        low[j] = Math.min(low[j], v)
      }
      assert.equal(n.current[i], 0)
      if (phaseSpikes[j]) {
        frame.push(i, phaseSpikes[j])
        spiked[j] += phaseSpikes[j]
      }
    }
    if (frame.length) frames.push([t, ...frame])
    hash.update(JSON.stringify([t, windowFired, windowEvents, sensory, ...frame]))
  }
  const ranges = ids.flatMap((i, j) =>
    high[j] > 1e-5 || low[j] < -1e-5 || spiked[j] ? [[i, round(high[j]), round(low[j])]] : [],
  )
  const counts = Object.fromEntries(
    ['DA1_lPN', 'DC1', 'LC1', 'aspK', 'LH007m', 'LH008m', 'pC1_', 'pIP10'].map((k) => [
      k,
      keys[k].reduce((s, i) => s + spiked[index[i]], 0),
    ]),
  )
  if (cut === 'Or67d' || (!base && !distance)) assert.equal(fired, 0)
  return { spec, fired, events, orn, counts, frames, ranges, digest: hash.digest('hex') }
}
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(result) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [j, spec] of design.entries()) {
  if (!result[j]) {
    assert.ok(!verify)
    result.push(trial(spec))
    if (j % 8 === 7) save(temp)
  }
  const r = result[j]
  assert.deepEqual(spec, r.spec)
  if (timing && spec.ms === 10 && spec.distance !== 'pulse') {
    const legacy = original.find(
      (v) =>
        v.spec.base === 0 &&
        v.spec.distance === spec.distance &&
        v.spec.cut === spec.cut &&
        v.spec.phase === spec.phase,
    )
    assert.ok(legacy)
    assert.deepEqual({ ...r, spec: legacy.spec }, legacy)
  }
  if (spec.cut === 'restore') {
    const orig = result[j - 4 * (configs.length - 1)]
    assert.deepEqual({ ...r, spec: { ...spec, cut: 'original' } }, orig)
  }
  if (verify && ([0, 4, 13, 42, 71, 123, 167].includes(j) || process.argv.includes('--all')))
    assert.deepEqual(trial(spec), r)
  if (spec.phase === 0)
    console.log(
      j,
      ...(timing ? [spec.ms, spec.hz] : []),
      spec.distance,
      spec.base,
      spec.cut,
      r.orn,
      ...Object.values(r.counts),
      r.digest.slice(0, 9),
    )
}
assert.equal(result.length, timing ? 4 * (11 + 13 * 3 + 8 * (4 + 6 * 3)) : 168)
if (!verify) save(out)
