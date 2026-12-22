// Offline timing controls. Preserve the number, sign and efficacy of the
// original ORN->lPN contacts, route only this connection class through a
// variable-delay event queue. Quantities used here were measured in DM6/VM2.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { graph } from './native_node.mjs'
import { readout as labels } from './rivals.mjs'
import { withCompartments, arbors } from './arbors.mjs'
import { Antennae, evoked } from './antenna.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import loc from './antenna_pose.json' with { type: 'json' }
import initial from '../results/unified/antenna/arbors.json' with { type: 'json' }
const file = new URL('../results/unified/antenna/kinetics.json', import.meta.url)
const origin = withCompartments(graph)
const groups = { ...labels, ...arbors }
const g = { ...origin, arbors: origin.arbors.slice() }
const spacing = Math.hypot(...loc.left.map((x, i) => x - loc.right[i]))
const mask = 262143
const receivers = new Set(groups.DA1_lPN)
const sides = new Int8Array(g.n)
for (const [side, k] of [
  ['L', 1],
  ['R', -1],
])
  for (const key of ['ORN_DA1', 'DA1_lPN']) for (const i of groups[key + '_' + side]) sides[i] = k
const outputs = new Map()
let count = 0,
  delayed = 0
for (const i of groups.ORN_DA1) {
  const row = g.arbors[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
  const rest = []
  const target = [[], []]
  for (const v of row) {
    const j = v & mask
    if (!receivers.has(j)) {
      rest.push(v)
      continue
    }
    const cross = sides[i] * sides[j] < 0 ? 1 : 0
    target[cross].push(v)
    count += v >>> 18
    if (cross) delayed += v >>> 18
  }
  g.arbors[i] = Uint32Array.from(rest)
  outputs.set(i, target)
}
assert.equal(count, 30067)
const simple = [[1, 0.22, 8930]]
const original = [[1, 0.15, 1400]]
const dual = [
  [22 / 28, 0.23, 10060],
  [6 / 28, 0.09, 6290],
]
const arms = {
  unchanged: [original, 0],
  delayed: [original, 8],
  simple: [simple, 0],
  dual: [dual, 0],
  combined: [dual, 8],
}
const observed = [
  'ORN_DA1',
  'DA1_lPN_L',
  'DA1_lPN_R',
  'il3LN6_L',
  'il3LN6_R',
  'M_lvPNm45',
  'M_lvPNm43',
  'DA1_vPN',
  'SS59911',
  'SS86900',
  'Tk',
  'AIP',
  'left',
  'right',
]
const watch = new Map()
for (const key of observed)
  for (const i of groups[key]) {
    assert.ok(!watch.has(i))
    watch.set(i, key)
  }
function trial(mode, l, r, offset = 0, unit = 10, total = 3000) {
  const [params, extra] = arms[mode]
  const n = new NerveCord(g, 0.275, 2000, 0.15)
  const states = Array.from({ length: 27 }, () => [])
  const current = new Antennae(offset)
  current.left = evoked(l)
  current.right = evoked(r)
  const pools = new Map(
    [...outputs.keys()].map((i) => [i, { time: 0, used: new Float32Array(params.length) }]),
  )
  const counts = Object.fromEntries(observed.map((k) => [k, 0]))
  let first = [],
    last = [],
    motor = 0
  const pn = new Uint8Array(g.n)
  for (const i of receivers) pn[i] = 1
  for (let now = 0; now < total * 10; now++) {
    if (now % (unit * 10) === 0) current.drive(n, unit / 1000, {})
    n.advance(1)
    motor += n.efferent
    for (let e = 0; e < n.nEmitted; e++) {
      const i = n.emitted[e],
        key = watch.get(i)
      if (!key) continue
      counts[key]++
      if (pn[i]) {
        if (now < 5000) first.push(now)
        if (now >= (total - 500) * 10) last.push(now)
      }
      if (key !== 'ORN_DA1') continue
      const s = pools.get(i)
      let available = 0
      for (let j = 0; j < params.length; j++) {
        const [fraction, d, tau] = params[j]
        const v = 1 - s.used[j] * Math.exp(-(now - s.time) / tau)
        available += fraction * v
        s.used[j] = 1 - v * (1 - d)
      }
      s.time = now
      const w = n.gain * graph.sign[i] * available
      const to = outputs.get(i)
      for (let cross = 0; cross < 2; cross++)
        if (to[cross].length) states[(now + 18 + extra * cross) % 27].push(to[cross], w)
    }
    const due = states[now % 27]
    for (let j = 0; j < due.length; j += 2) {
      const a = due[j],
        w = due[j + 1]
      for (const v of a) {
        const k = v & mask
        n.settle(k, now)
        if (n.refractory[k]) continue
        n.g[k] += w * (v >>> 18) * n.efficacy[k]
        n.activate(k)
      }
    }
    due.length = 0
  }
  return {
    counts,
    motor,
    first: first.length,
    last: last.length,
    ms: first.length ? (first[0] + 1) / 10 : null,
  }
}
const plan = []
for (const [y, offset] of [
  [1.25, 0],
  [1.25, 0.23],
  [1.25, 0.61],
  [0.8, 0.084],
  [1.1, 0.322],
  [1.6, 0.478],
])
  for (const unit of [10, 1]) for (const mode of Object.keys(arms)) plan.push([y, offset, unit, mode])
const check = process.argv.includes('--check')
const expected = check ? JSON.parse(await readFile(file)) : null
const rows = []
for (const [j, [y, offset, unit, mode]] of plan.entries()) {
  if (check && j >= 10) {
    rows.push(expected.rows[j])
    continue
  }
  const a = Math.hypot(0.5, y - spacing / 2),
    b = Math.hypot(0.5, y + spacing / 2)
  const L = trial(mode, a, b, offset, unit)
  const R = trial(mode, b, a, offset, unit)
  const diff = [L.counts.DA1_lPN_L - R.counts.DA1_lPN_L, R.counts.DA1_lPN_R - L.counts.DA1_lPN_R]
  const row = { y, offset, unit, mode, L, R, diff }
  if (mode === 'unchanged' && unit === 10) {
    const ref = initial.rows.find((r) => r.y === y && r.x === offset).rows.spatial
    for (const [v, tr] of [
      [L, ref.L],
      [R, ref.R],
    ])
      for (const k of observed) assert.equal(v.counts[k], tr.counts[k], y + '/' + offset + '/' + k)
  }
  if (check) assert.deepEqual(expected.rows[j], row)
  rows.push(row)
  console.log(y, offset, unit, mode, diff, L.first, L.last)
}
const sustained = Object.fromEntries(
  Object.keys(arms).map((mode) => [mode, trial(mode, 0.75, 0.75, 0, 10, 10000)]),
)
const data = { count, delayed, plan, arms, rows, sustained }
if (check) assert.deepEqual(expected, data)
else await writeFile(file, JSON.stringify(data) + '\n')
