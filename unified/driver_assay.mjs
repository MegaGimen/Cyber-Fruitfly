// Isolated replicas. No direct stimulation in production or injection into motor neurons.
import { graph } from './native_node.mjs'
import { capture } from './input_recording.mjs'
import { setup } from './scenes.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import anatomy from '../results/unified/identity/anatomy.json' with { type: 'json' }
import { groups } from './rivals.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const output = new URL('../results/unified/identity/drivers.json', import.meta.url)
const index = new Map()
graph.ids.forEach((v, i) => index.set(v, i))
const pools = Object.fromEntries(
  Object.entries(anatomy.bodyIds).map(([k, v]) => [k, v.map((id) => index.get(id))]),
)
for (const cells of Object.values(pools)) assert.ok(cells.length && cells.every(Number.isInteger))
const labels = Object.keys(pools)
const idx = Array.from(new Set(Object.values(pools).flat()))
function membrane(n, i) {
  const r = n.refractory[i]
  let d = n.clock - 1 - n.last[i]
  d -= Math.min(d, Math.max(r - 1, 0))
  const a = Math.exp(-d * 0.005)
  return -52 + n.v[i] * a + n.current[i] * (1 - a) + (n.g[i] * (a - Math.exp(-d * 0.02))) / 3
}
function trial({ name, source, target, mode, frame, drive = 25, off = [] }) {
  const n = new NerveCord(graph, 0.275, 2000, 0.15)
  const spikes = new Int32Array(graph.n)
  const peak = new Float64Array(graph.n).fill(-52)
  const trough = new Float64Array(graph.n).fill(-52)
  const onset = new Int32Array(graph.n).fill(-1)
  const blocked = new Set(off.flatMap((k) => (k === 'visual' ? [] : groups[k])))
  const saved = []
  let trace = []
  if (frame) n.v.set(frame.initial)
  if (source && target) {
    const posts = new Set(pools[target])
    for (const i of pools[source])
      for (let j = graph.ptr[i]; j < graph.ptr[i + 1]; j++) {
        const packed = graph.links[j]
        if (posts.has(packed & 262143)) {
          saved.push([j, packed])
          graph.links[j] &= 262143
        }
      }
    assert.ok(saved.length > 0)
  }
  try {
    for (let j = 0; j < 30; j++) {
      if (frame) for (const [i, v] of frame.frames[j]) if (!blocked.has(i)) n.inject(i, v)
      if (mode)
        for (const i of pools[mode]) {
          assert.ok(!graph.motor[i] && !graph.sensory[i])
          n.inject(i, j < 20 ? drive : 0)
        }
      let total = 0,
        motor = 0
      for (let h = 0; h < 10; h++) {
        n.advance(10)
        total += n.fired
        motor += n.efferent
        for (let e = 0; e < n.nEmitted; e++) {
          const i = n.emitted[e]
          spikes[i] += n.spikes[i]
          if (onset[i] < 0) onset[i] = j * 10 + h + 1
        }
        for (const i of idx) {
          const mv = membrane(n, i)
          peak[i] = Math.max(peak[i], mv)
          trough[i] = Math.min(trough[i], mv)
        }
      }
      trace.push([total, motor])
    }
  } finally {
    for (const [j, packed] of saved) graph.links[j] = packed
  }
  const counts = {},
    maxV = {},
    minV = {},
    first = {}
  for (const k of labels) {
    const cells = pools[k]
    counts[k] = cells.reduce((s, i) => s + spikes[i], 0)
    maxV[k] = +Math.max(...cells.map((i) => peak[i])).toFixed(5)
    minV[k] = +Math.min(...cells.map((i) => trough[i])).toFixed(5)
    const times = cells.map((i) => onset[i]).filter((t) => t > 0)
    first[k] = times.length ? Math.min(...times) : null
  }
  if (frame && !off.length && !source && !mode) {
    for (const k of ['DA1_lPN', 'DL3_lPN', 'AIP', 'LC10a', 'DNpe050', 'DNp60']) {
      assert.equal(counts[k], frame.sum[k], k)
    }
  }
  return {
    name,
    mode: mode ?? null,
    drive: mode ? drive : 0,
    off,
    cut: source ? [source, target] : null,
    edges: saved.length,
    trace,
    counts,
    maxV,
    minV,
    first,
  }
}
const results = []
function run(args) {
  const row = trial(args)
  results.push(row)
  console.log(
    row.name,
    ['SS59911', 'SS86900', 'SMP054', 'SMP333', 'TuTuA_2', 'LC10a', 'AVLP727m', 'AIP', 'DNp31', 'dPR1', 'wing']
      .map((k) => row.counts[k])
      .join(' '),
  )
  return row
}
const check = process.argv.includes('--check')
const baseline = run({ name: 'silent' })
assert.ok(baseline.trace.every(([n]) => !n))
for (const mode of [
  ...Object.keys(anatomy.driverTypes),
  'SS99350',
  'AIP',
  'AVLP727m',
  'SMP054',
  'DNp31',
  'dPR1',
]) {
  const ref = run({ name: mode, mode })
  assert.ok(ref.counts[mode] > 0)
  const test = {
    SS86900: 'SMP054',
    SS101570: 'SMP333',
    SMP054: 'TuTuA_2',
    SS100895: 'DNp13',
    SS108033: 'SMP333',
    SS59911: 'SMP333',
    SS46542: 'dPR1',
    DNp31: 'wing',
    dPR1: 'wing',
    AIP: 'DNpe050',
  }[mode]
  if (test) {
    run({ name: mode + '-cut', mode, source: mode, target: test })
    assert.deepEqual(trial({ name: mode, mode }), ref)
  }
}
for (const [id, seed, d, yaw] of [
  ['rivals', 4119, 4, 0],
  ['trio', 4119, 4, 0],
  ['rivals', 430079, 3.4, 0.17],
  ['rivals', 780779, 5.2, -0.21],
]) {
  const cfg = setup(id)
  cfg.seed = seed
  cfg.flies.slice(0, 2).forEach((a, i) => {
    a.x = ((i ? 1 : -1) * d) / 2
    a.yaw += yaw
  })
  const frame = capture(cfg)
  const name = id + '-' + seed
  run({ name, frame })
  if (seed === 4119 && id === 'rivals') {
    run({ name: name + '-odor', frame, off: ['ORN_DA1', 'ORN_DL3'] })
    run({ name: name + '-touch', frame, off: ['tactile'] })
    run({ name: name + '-7T', frame, off: ['LgAG1'] })
    // Blind control is implemented by zeroing the photoreceptor currents
    // and their initial phase offsets without changing the trajectory.
    const keep = new Set([...groups.ORN_DA1, ...groups.ORN_DL3, ...groups.tactile, ...groups.LgAG1])
    run({
      name: name + '-vision',
      frame: {
        ...frame,
        initial: new Float32Array(graph.n),
        frames: frame.frames.map((q) => q.filter(([i]) => keep.has(i))),
      },
      off: ['visual'],
    })
  }
}
if (check) assert.deepEqual(results, JSON.parse(await readFile(output)))
else await writeFile(output, JSON.stringify(results) + '\n')
