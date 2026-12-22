// Offline replay of *identical* afferent currents. Removing a projection
// must not modify receptor currents, posture, or other edges.
import { graph } from './native_node.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { groups } from './rivals.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import assert from 'node:assert/strict'
const legs = ['1L', '1R', '2L', '2R', '3L', '3R']
const inputs = new Set(groups.LgAG1)
const monitored = [
  'LgAG1',
  'AN05B023a',
  'AN05B102a',
  'SS59911',
  'SS86900',
  'Tk',
  'AIP',
  'DNpe050',
  'DNp60',
  'left',
  'right',
]
const fresh = () => new NerveCord(graph, 0.275, 2000, 0.15)
const projections = {
  feedback: ['AN05B023a', 'LgAG1'],
  recurrent: ['LgAG1', 'LgAG1'],
  ascending: ['LgAG1', 'AN05B023a'],
  gaba: ['AN05B023a', 'AN05B102a'],
}
function collect([seed, d, theta], name = 'trio') {
  const scene = setup(name)
  scene.seed = seed
  for (const [j, a] of scene.flies.slice(0, 2).entries()) {
    a.x = ((j ? 1 : -1) * d) / 2 - (name === 'trio' ? Math.max(0, d / 2 - 2) : 0)
    a.yaw += theta
  }
  const w = new Community(scene),
    records = []
  for (const a of w.flies.slice(0, 2)) {
    const n = (a.rival.core = fresh())
    a.rival.photo = new Float32Array(body.eyes.reduce((s, q) => s + q.idx.length, 0))
    const run = n.advance.bind(n)
    const observed = { frames: [], contacts: [], initial: null }
    const before = new Float32Array(n.current.length)
    n.advance = (steps) => {
      if (!observed.frames.length) observed.initial = n.v.slice()
      const cells = [],
        values = []
      for (let i = 0; i < n.current.length; i++) {
        if (before[i] === n.current[i]) continue
        assert.ok(graph.sensory[i] && !graph.motor[i])
        before[i] = n.current[i]
        cells.push(i)
        values.push(n.current[i])
      }
      for (const [j, pad] of legs.entries()) {
        const v = a.stimulus.coating[j]
        if (v) observed.contacts.push([w.ms, pad, v])
        for (const id of groups['LgAG1_' + pad]) assert.equal(n.current[id], Math.fround(25 * v))
      }
      observed.frames.push([Uint32Array.from(cells), Float32Array.from(values)])
      return run(steps)
    }
    records.push(observed)
  }
  for (let j = 0; j < 300; j++) w.step()
  assert.ok(w.maxError < 1e-5)
  for (const [i, rec] of records.entries()) rec.sum = w.flies[i].rival.sum
  return records
}
function volts(n, i) {
  const d = Math.max(0, n.clock - 1 - n.last[i] - Math.max(n.refractory[i] - 1, 0))
  const a = Math.exp(-0.005 * d)
  return -52 + n.v[i] * a + n.current[i] * (1 - a) + (n.g[i] * (a - Math.exp(-0.02 * d))) / 3
}
function replay(arm, record) {
  const n = fresh()
  if (record.initial) n.v.set(record.initial)
  const saved = []
  if (projections[arm]) {
    const [source, target] = projections[arm]
    for (const i of groups[source])
      for (let j = graph.ptr[i]; j < graph.ptr[i + 1]; j++) {
        const v = graph.links[j]
        if (groups[target].includes(v & 262143)) {
          saved.push([j, v])
          graph.links[j] &= 262143
        }
      }
    assert.ok(saved.length)
  }
  const counts = Object.fromEntries(monitored.map((k) => [k, 0]))
  const trace = [],
    first = {}
  try {
    for (const [cells, values] of record.frames) {
      for (let j = 0; j < cells.length; j++) {
        const id = cells[j]
        if (arm === 'no7T' && inputs.has(id)) continue
        n.inject(id, values[j])
      }
      const row = [0, 0, 0, 0, -52, -52, -52, -52]
      for (let j = 0; j < 10; j++) {
        n.advance(10)
        for (const [k, key] of monitored.entries())
          for (const i of groups[key]) {
            const x = n.spikes[i]
            counts[key] += x
            if (x) first[key] ??= n.clock / 10
            if (k < 3) row[k] += x
            if (k === 1 || k === 2) {
              const v = volts(n, i)
              row[2 * k + 2] = Math.max(row[2 * k + 2], v)
              row[2 * k + 3] = Math.min(row[2 * k + 3], v)
            }
          }
        row[3] += n.efferent
      }
      trace.push(row.map((x) => +x.toFixed(6)))
    }
  } finally {
    for (const [j, v] of saved) graph.links[j] = v
  }
  return { arm, edges: saved.length, counts, first, trace }
}
const samples = [
  ['rivals', 4119, 4, 0],
  ['trio', 237733, 4.8, -0.16],
  ['trio', 487717, 6.5, -0.3],
  ['trio', 728389, 4.1, 0.25],
  ['trio', 818713, 5.2, -0.18],
  ['trio', 194671, 3.25, 0.13],
  ['trio', 401173, 4.15, -0.25],
  ['trio', 558989, 4.65, 0.05],
  ['trio', 900217, 5.35, 0.32],
]

export { collect, replay, samples, monitored, legs }
