import { graph } from '../unified/native_node.mjs'
import { withCompartments, parents } from '../unified/arbors.mjs'
import { depth, expand } from './extent.mjs'
import { indices, type, view } from './domain.mjs'
import limits from '../results/unified/sap/extent.json' with { type: 'json' }
import { assignment } from '../palate/rates.mjs'
import { excite, train } from '../palate/stimulus.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const g = withCompartments(graph)
// Rank biological cells before splitting local synaptic release compartments.
const wholeRank = depth(graph)
const rank = new Uint32Array(g.n)
rank.set(wholeRank)
for (let i = graph.n; i < g.n; i++) {
  const source = parents[(i - graph.n) >> 1]
  assert.equal(g.ids[i], g.ids[source])
  rank[i] = rank[source]
}
const grouptext =
  'LgAG2 LgLG4 GNG353 GNG468 GNG588 GNG143 GNG108 GNG534 GNG266 DNg103 MN9 MN4a MN4b MN6 MN7 MN8'
const target = Object.fromEntries(grouptext.split(' ').map((t) => [t, type(t).map((j) => indices[j])]))
const levels = [0, 1, 3, 5, 10, 20, 50, 4294967295]
const series = [
  [0, 1, 2, 3, 4, 5, 6, 7],
  [1011, 1157, 1201, 1399, 1433, 1789, 1951, 2161],
  [3079, 3217, 3253, 3307, 3331, 3529, 3557, 3631],
]
const root = new URL('../results/unified/', import.meta.url).pathname
const src = (k) => JSON.parse(readFileSync(root + 'palate/ablation_' + k + '.json')).slice(0, 16)
const parent = [...src('initial'), ...src('new')]
const dst = root + 'sap/expanded.json'
const tmp = (process.env.CYBER_PALATE ?? '/tmp/cyber-palate') + '/expanded.partial'
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const rows = check
  ? JSON.parse(readFileSync(dst))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (f) => {
  writeFileSync(f + '.part', JSON.stringify(rows) + '\n')
  renameSync(f + '.part', f)
}
let k = 0
const hash = (q) => createHash('sha256').update(JSON.stringify(q)).digest('hex')
const keys = new Map(Object.entries(target).flatMap(([t, v]) => v.map((i) => [i, t])))
for (const limit of levels) {
  const { input: h, idx, map } = expand(g, rank, limit)
  const biological =
    limit === 0 ? graph.n : view().n + (limits.extra.find((z) => z.minimum === limit)?.extra ?? 0)
  const extras = idx.reduce((n, i) => n + Number(i >= graph.n), 0)
  assert.equal(h.n, biological + extras)
  assert.equal(new Set(h.ids).size, biological)
  if (limit === 4294967295) {
    for (const key of ['ptr', 'links', 'sign', 'fanIn', 'ids']) {
      assert.equal(h[key].length, view()[key].length, key)
      const j = h[key].findIndex((v, i) => v !== view()[key][i])
      assert.equal(j, -1, key + ' index ' + j)
    }
  }
  const groups = Object.fromEntries(Object.entries(target).map(([t, v]) => [t, v.map((i) => map[i])]))
  const tracked = new Uint8Array(h.n)
  for (const k of keys.keys()) tracked[map[k]] = 1
  for (const seed of pilot ? [0] : series.flat())
    for (const skin of ['up', 'both']) {
      const sources = assignment(seed, 'base').filter((z) => skin === 'both' || target.LgAG2.includes(z.i))
      const pulses = train(sources, seed, 3500, 'regularOpto')
      const spec = {
        biological,
        n: h.n,
        m: h.computationalEdges ?? h.edges,
        limit,
        seed,
        skin,
        events: hash(pulses),
      }
      let entry = rows[k]
      if (!entry || (check && (seed === 0 || seed === 3217 || process.argv.includes('--all')))) {
        assert.ok(!check || entry)
        const q = excite(h, {
          duration: 3500,
          kind: 'regularOpto',
          seed,
          groups,
          source: sources.map((t) => ({ i: map[t.i], hz: t.hz })),
          train: pulses.map(([t, i]) => [t, map[i]]),
          tail: 0,
          dep: false,
          load: false,
          save: tracked,
        })
        const active = Object.fromEntries(Object.keys(groups).map((t) => [t, []]))
        for (const [t, j, v] of q.emitted) active[keys.get(idx[j])].push([t, h.ids[j], v])
        for (const a of Object.values(active)) a.sort(([t, i], [u, j]) => t - u || i - j)
        const result = { spec, n: q.total, late: q.late, digest: q.digest, active }
        if (entry) assert.deepEqual(result, entry)
        else {
          rows.push(result)
          entry = result
        }
      }
      assert.deepEqual(entry.spec, spec)
      if (limit === 0 && !pilot && k < parent.length) {
        assert.equal(entry.digest, parent[k].digest)
        assert.equal(spec.events, parent[k].hash)
      }
      k++
    }
  const tail = rows.slice(k - (pilot ? 2 : 48), k)
  console.log(
    limit,
    h.n,
    h.edges,
    tail.filter((r) => r.active.MN9.length).length,
    tail.reduce((s, q) => s + q.n, 0),
  )
  if (!pilot && !check) save(tmp)
}
assert.equal(k, rows.length)
if (!pilot && !check) save(dst)
