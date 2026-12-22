// Independent electrophysiology check. The browser never imports this file.
// The soma input is estimated from resting rate alone. All graph edges and
// the default simulator settings stay fixed in each intact recording.
import { graph } from './native_node.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import anatomy from '../results/unified/identity/anatomy.json' with { type: 'json' }
import physiology from '../results/unified/identity/physiology.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const index = new Map()
graph.ids.forEach((x, i) => index.set(x, i))
const keys = ['SS86900', 'SMP054', 'TuTuA_1', 'TuTuA_2', 'LC10a', 'wing']
const pools = Object.fromEntries(keys.map((k) => [k, anatomy.bodyIds[k].map((i) => index.get(i))]))
const groups = keys.map((k) => pools[k])
const tonic = ['TuTuA_1', 'TuTuA_2']
const file = new URL('../results/unified/identity/tutu.json', import.meta.url)
const period = 1000,
  pre = 1000,
  after = 1000
const drive = (hz) => (hz > 0 ? 7 / (1 - Math.exp(-(1000 / hz - 2.1) / 20)) : 0)
const cuts = { first: ['SS86900', 'TuTuA_1'], middle: ['SS86900', 'SMP054'], last: ['SMP054', 'TuTuA_2'] }
function trial(model, arm, phase) {
  const n = new NerveCord(graph, 0.275, 2000, 0.15)
  const saved = []
  if (cuts[arm]) {
    const [from, to] = cuts[arm]
    for (const i of pools[from])
      for (let j = graph.ptr[i]; j < graph.ptr[i + 1]; j++) {
        const w = graph.links[j]
        if (pools[to].includes(w & 262143)) {
          saved.push([j, w])
          graph.links[j] &= 262143
        }
      }
    assert.ok(saved.length)
  }
  for (const key of tonic) {
    const hz = physiology.frequency[key + '_Male'][model] ?? 0
    for (const i of pools[key]) {
      assert.ok(!graph.motor[i] && !graph.sensory[i])
      const bias = drive(hz)
      n.inject(i, bias)
      if (hz)
        n.v[i] =
          bias * (1 - Math.exp(-(((graph.ids[i] * 0.61803398875 + phase) % 1) * (1000 / hz - 2.1)) / 20))
    }
  }
  const counts = Array.from({ length: 3 }, () => groups.map(() => 0))
  const step = []
  const stim = arm === 'sham' ? 0 : 25
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity]
  try {
    for (let ms = 0; ms < pre + period + after; ms++) {
      if (ms === pre || ms === pre + period) for (const i of pools.SS86900) n.inject(i, ms === pre ? stim : 0)
      n.advance(10)
      const bin = ms < pre ? 0 : ms < pre + period ? 1 : 2
      for (let k = 0; k < groups.length; k++) for (const i of groups[k]) counts[bin][k] += n.spikes[i]
      if (bin === 1) {
        for (let k = 0; k < 2; k++)
          for (const i of groups[k + 2]) {
            // When tonic input is off cells can be lazy, so read voltage from
            // the last settled state without changing event integration.
            const d = Math.max(0, n.clock - 1 - n.last[i] - Math.max(n.refractory[i] - 1, 0))
            const a = Math.exp(-d * 0.005)
            const mv = -52 + n.v[i] * a + n.current[i] * (1 - a) + (n.g[i] * (a - Math.exp(-d * 0.02))) / 3
            min[k] = Math.min(min[k], mv)
            max[k] = Math.max(max[k], mv)
          }
        if ((ms + 1) % 100 === 0) step.push(counts[1].slice(1, 4))
      }
    }
  } finally {
    for (const [j, w] of saved) graph.links[j] = w
  }
  return { model, arm, phase, counts, step, min, max, edges: saved.length }
}
const arms = ['sham', 'intact', 'first', 'middle', 'last']
const rows = []
for (const model of ['silent', 'densityHz', 'interpretationHz']) {
  for (const phase of model === 'silent' ? [0] : [0, 0.25, 0.5, 0.75]) {
    const group = arms.map((arm) => trial(model, arm, phase))
    assert.deepEqual(group[1], trial(model, 'intact', phase))
    for (const t of group) assert.equal(t.counts[0][0], 0)
    rows.push(...group)
    console.log(model, phase, group.map((r) => r.counts[1].slice(1, 4).join('/')).join('   '))
  }
}
const report = { keys, pre, period, after, cuts, rows }
if (process.argv.includes('--check')) assert.deepEqual(report, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(report) + '\n')
