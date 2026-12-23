// Exact event decomposition for the undepressed, unscaled assay only.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { excite } from './stimulus.mjs'
import { assignment } from './rates.mjs'
import db from '../results/unified/palate/wiring.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const g = withCompartments(graph)
const names = readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line, i) => {
    const x = line.trim().split(',')
    assert.equal(g.ids[i], +x[1])
    return x.slice(3).join(',') || '?'
  })
while (names.length < g.n) names.push('il3LN6')
const { mouth, ...groups } = db.groups
const read = (k) => [k, g.ids[k], names[k]]
const r = (x) => +x.toFixed(8) + 0
const row = (i) => {
  const local = g.arbors[i]
  return local ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
}
function cut(pairs) {
  const mask = Array(g.n)
  const signs = []
  for (const [from, to] of pairs) {
    const ids = (t) =>
      typeof t === 'string'
        ? (groups[t] ?? names.flatMap((n, i) => (n === t ? [i] : [])))
        : Array.isArray(t)
          ? t
          : [t]
    const here = ids(to)
    assert.ok(here && ids(from))
    for (const i of ids(from)) {
      const arr = row(i)
      for (let j = 0; j < arr.length; j++) {
        const dst = arr[j] & 262143
        if (!here.includes(dst)) continue
        const q = (mask[i] ??= new Int8Array(arr.length).fill(1))
        assert.equal(q[j], 1)
        q[j] = 0
        signs.push([i, dst, arr[j] >>> 18])
      }
    }
  }
  assert.ok(!pairs.length || signs.length)
  return { brain: pairs.length ? { ...g, terminalPolarity: mask } : g, signs }
}
function measure(brain, seed, skin, save, kind = 'regularOpto') {
  const dose = assignment(seed, 'base')
  const source = skin === 'up' ? dose.filter((q) => db.cells[q.i].type === 'LgAG2') : dose
  return excite(brain, {
    seed,
    source,
    groups,
    duration: 5000,
    tail: 3000,
    dep: false,
    load: false,
    kind,
    save,
  })
}
function byTime(q) {
  const result = new Map()
  for (const [t, i, k] of q.emitted) {
    assert.equal(k, 1)
    if (!result.has(i)) result.set(i, [])
    result.get(i).push(t)
  }
  return result
}
function incoming(v, m, at, brain = g) {
  const last =
    m
      .get(v)
      ?.filter((t) => t < at)
      .at(-1) ?? -1e5
  if (at < last + 22) return { total: 0, inputs: [], reset: last }
  const inputs = []
  let sum = 0
  for (const [i, spikes] of m) {
    if (spikes[0] + 18 >= at) continue
    const w = row(i)
    let count = 0
    const mask = brain.terminalPolarity?.[i]
    for (let k = 0; k < w.length; k++) {
      const edge = w[k]
      if ((edge & 262143) === v) count += (edge >>> 18) * (mask?.[k] ?? 1)
    }
    if (!count) continue
    let y = 0,
      times = []
    for (const t of spikes) {
      const arrival = t + 18
      if (arrival < last + 22 || arrival >= at) continue
      const dt = at - arrival
      y += (0.275 * g.sign[i] * count * (Math.exp(-0.005 * dt) - Math.exp(-0.02 * dt))) / 3
      times.push(t)
    }
    if (!times.length) continue
    sum += y
    inputs.push({ node: read(i), count, sign: g.sign[i], contribution: r(y), spikes: times })
  }
  inputs.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
  return { total: r(sum), inputs, reset: last < 0 ? null : last }
}
function first(v, m, other) {
  const at = m.get(v)?.[0]
  if (at === undefined) return null
  const crossing = incoming(v, m, at)
  const before = incoming(v, m, at - 1)
  assert.ok(crossing.total >= 7 - 2e-4 && before.total <= 7 + 2e-4, [v, at, crossing.total, before.total])
  const peer = incoming(v, other, at)
  return { neuron: read(v), at, before: before.total, crossing, peer }
}
export { g, db, names, read, groups, cut, measure, byTime, incoming, first }
