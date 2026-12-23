// Walk back in absolute 0.1-ms ticks, not shortest-path order in the static graph.
import { g, db, read, groups, byTime, incoming } from './voltage.mjs'
import { excite } from './stimulus.mjs'
import { assignment } from './rates.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../results/unified/palate/', import.meta.url).pathname
const base = JSON.parse(readFileSync(root + 'threshold.json'))
const data = []
const id = (i, t) => i + '@' + t
for (const [seed, table] of base.entries()) {
  const record = table.trace.find((row) => row.up && row.cell[2] === 'MN9').up
  const [goal] = record.neuron
  const end = record.at + 1
  const both = assignment(seed, 'base')
  const up = both.filter((v) => db.cells[v.i].type === 'LgAG2')
  const properties = {
    groups,
    seed,
    duration: end,
    tail: 0,
    kind: 'regularOpto',
    load: false,
    dep: false,
    save: true,
  }
  const a = excite(g, { ...properties, source: up })
  const b = excite(g, { ...properties, source: both })
  const x = byTime(a),
    y = byTime(b)
  const afferent = new Set(up.map((t) => t.i))
  const injected = new Set(a.input.map(([t, i]) => id(i, t + 1)))
  assert.deepEqual(
    a.input,
    b.input.filter(([t, i]) => afferent.has(i)),
  )
  assert.equal(x.get(goal)[0], record.at)
  const graph = new Map()
  function walk(i, t) {
    const tag = id(i, t)
    if (graph.has(tag)) return
    assert.ok(x.get(i).includes(t))
    const peer = y.get(i)?.includes(t) ?? false
    const info = { node: read(i), t, peer }
    graph.set(tag, info)
    if (afferent.has(i) && injected.has(tag)) {
      info.stimulus = t - 1
      return
    }
    const v = incoming(i, x, t),
      prior = incoming(i, x, t - 1)
    assert.ok(v.total >= 7 - 2e-4 && prior.total <= 7 + 2e-4, [i, t, v.total, prior.total])
    const z = incoming(i, y, t)
    info.initial = v.total
    info.previous = prior.total
    info.reset = v.reset
    info.v = z.total
    info.otherReset = z.reset
    const simplify = (s) =>
      s.inputs.map(({ node, count, sign, contribution, spikes }) => ({
        node,
        count,
        sign,
        contribution,
        spikes,
      }))
    info.parents = simplify(v)
    info.combined = simplify(z)
    for (const a of v.inputs)
      if (a.sign > 0)
        for (const u of a.spikes) {
          assert.ok(u + 18 < t)
          walk(a.node[0], u)
        }
  }
  walk(goal, record.at)
  const rows = Array.from(graph.values()).sort((a, b) => a.t - b.t || a.node[1] - b.node[1])
  const roots = rows.filter((a) => a.stimulus != null)
  assert.ok(roots.length > 0)
  const change = rows.find((a) => !a.peer)
  const chain = []
  for (let p = rows.at(-1); ; ) {
    chain.push([p.node[1], p.node[2], p.t])
    if (p.stimulus != null) break
    const e = p.parents.find((u) => u.sign > 0)
    // Choose the individual presynaptic event giving the largest contribution
    // within this cell's biggest positive presynaptic sum.
    const peak = (t) => Math.exp(-0.005 * (p.t - t - 18)) - Math.exp(-0.02 * (p.t - t - 18))
    const u = e.spikes.reduce((a, b) => (peak(a) >= peak(b) ? a : b))
    p = graph.get(id(e.node[0], u))
  }
  data.push({ seed, last: record.at, up: a.digest, both: b.digest, chain, roots: roots.length, rows })
  console.log(
    seed,
    rows.length,
    roots.length,
    'ms',
    record.at / 10,
    change?.node[2],
    change?.t,
    chain.map((a) => a[1]).join('<'),
  )
}
const path = root + 'ancestry.json'
if (process.argv.includes('--check')) assert.deepEqual(data, JSON.parse(readFileSync(path)))
else {
  writeFileSync(path + '.tmp', JSON.stringify(data) + '\n')
  renameSync(path + '.tmp', path)
}
