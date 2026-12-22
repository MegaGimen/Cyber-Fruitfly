// Anatomical hypotheses are not aliases. All stimulus arms live outside the UI.
import { graph } from './native_node.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import anatomy from '../results/unified/identity/anatomy.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const dest = new URL('../results/unified/identity/screen.json', import.meta.url)
const byIndex = new Map()
graph.ids.forEach((x, i) => byIndex.set(x, i))
const types = {},
  family = {},
  watch = []
for (const [key, cell] of Object.entries(anatomy.screen)) {
  const i = byIndex.get(+key)
  assert.ok(Number.isInteger(i) && !graph.motor[i] && !graph.sensory[i])
  watch.push(i)
  ;(types[cell.type] ??= []).push(i)
  if (cell.screen === 'shared-search' || cell.screen === 'male-search') family[cell.type] = cell.screen
}
const shared = Object.keys(family)
  .filter((k) => family[k] === 'shared-search')
  .sort()
const male = Object.keys(family)
  .filter((k) => family[k] === 'male-search')
  .sort()
function run(source, drive, target) {
  const n = new NerveCord(graph, 0.275, 2000, 0.15)
  const seen = new Map(),
    saved = []
  for (const i of watch) seen.set(i, { spikes: 0, max: 0, min: 0 })
  if (target)
    for (const pre of types[source])
      for (let j = graph.ptr[pre]; j < graph.ptr[pre + 1]; j++) {
        const x = graph.links[j]
        if (types[target].includes(x & 262143)) {
          saved.push([j, x])
          graph.links[j] &= 262143
        }
      }
  let all = 0,
    motor = 0
  try {
    for (let k = 0; k < 300; k++) {
      if (!k || k === 200) for (const i of types[source]) n.inject(i, k === 0 ? drive : 0)
      n.advance(10)
      all += n.fired
      motor += n.efferent
      for (const i of watch) {
        const s = seen.get(i)
        const v = membrane(n, i) + 52
        s.max = Math.max(s.max, v)
        s.min = Math.min(s.min, v)
        s.spikes += n.spikes[i]
      }
    }
  } finally {
    for (const [j, x] of saved) graph.links[j] = x
  }
  return {
    source,
    drive,
    target: target ?? null,
    edges: saved.length,
    all,
    motor,
    cells: Object.fromEntries(
      Array.from(seen, ([i, t]) => [graph.ids[i], [t.spikes, +t.max.toFixed(6), +t.min.toFixed(6)]]),
    ),
  }
}
const rows = []
for (const k of [...shared, ...male])
  for (const x of [10, 25, 35]) {
    const q = run(k, x)
    rows.push(q)
    if (x === 25 && shared.includes(k)) {
      console.log(
        k,
        male
          .map((t) => [t, Math.max(...types[t].map((i) => q.cells[graph.ids[i]][1]))])
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3),
      )
    }
    if (k === 'pC1x_a') {
      for (const target of ['pC1_18b', 'pC1x_b']) rows.push(run(k, x, target))
      assert.deepEqual(run(k, x), q)
    }
  }
const report = { shared, male, columns: ['spikes', 'maxShiftMV', 'minShiftMV'], rows }
const file = process.argv.includes('--check')
if (file) assert.deepEqual(report, JSON.parse(await readFile(dest)))
else await writeFile(dest, JSON.stringify(report) + '\n')
