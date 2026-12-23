import { graph } from './native_node.mjs'
import { withCompartments } from './arbors.mjs'
import { Antennae, evoked } from './antenna.mjs'
import { Ir52, fields, verifyInput } from './ir52_receptor.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/central/', import.meta.url).pathname
const out = dir + 'ir52_test.json'
const tmp = process.env.CYBER_IR ?? out + '.partial'
const book = JSON.parse(readFileSync(dir + 'ir52.json'))
const g = withCompartments(graph)
verifyInput(g)
const groups = book.groups
const cells = Object.keys(book.cells).map(Number)
const indices = new Set(cells)
const pairs = []
for (const i of cells) {
  const [body, , sign] = book.cells[i]
  assert.equal(body, g.ids[i])
  assert.equal(sign, g.sign[i])
  const local = g.arbors[i],
    w = local ?? g.links
  for (let j = local ? 0 : g.ptr[i]; j < (local ? local.length : g.ptr[i + 1]); j++) {
    const b = w[j] & 262143
    if (indices.has(b)) pairs.push([i, b, w[j] >>> 18])
  }
}
const order = ([a, b], [x, y]) => a - x || b - y
assert.deepEqual(pairs.sort(order), book.wiring.sort(order))
const cover = Object.fromEntries(fields.map((v, j) => [v.organ, [j]]))
const regions = {
  none: [],
  ...cover,
  fore: [0, 1],
  legs: [0, 1, 2, 3, 4, 5],
  wings: [6, 7],
  all: [0, 1, 2, 3, 4, 5, 6, 7],
}
const study = []
for (const odor of [0, 3])
  for (const offset of [0, 0.5])
    for (const [tag, parts] of Object.entries(regions)) {
      for (const hz of tag === 'none' ? [0] : [15, 30, 60]) {
        const cuts = ['intact']
        if (hz === 60 && ['fore', 'legs', 'wings', 'all'].includes(tag))
          cuts.push('AN05B102d', 'AN05B023a', 'ANXXX151', 'LC1', 'three', 'IR52', 'restore')
        for (const cut of cuts) study.push({ odor, offset, tag, parts, hz, cut })
      }
    }
const labels = Object.keys(groups).slice(8)
const f = (x) => +x.toFixed(5) + 0
function run(spec) {
  const { odor, offset, tag, parts, hz, cut } = spec
  const s = new Ir52(hz, offset),
    a = new Antennae(offset),
    n = new NerveCord(g, 0.275, 2000, 0.15)
  if (groups[cut] || cut === 'three')
    for (const key of cut === 'three' ? ['AN05B023a', 'AN05B102d', 'ANXXX151'] : [cut])
      for (const i of groups[key]) n.silent[i] = 1
  const dose = new Float64Array(8),
    off = new Float64Array(8)
  for (const k of parts) dose[k] = 1
  const hash = createHash('sha256')
  const N = labels.length,
    items = labels.map((k) => groups[k])
  const count = Array(N).fill(0),
    high = Array(N).fill(0),
    low = Array(N).fill(0),
    first = Array(N).fill(null),
    early = Array(N).fill(0),
    late = Array(N).fill(0)
  for (let t = 0; t < 100; t++) {
    a.left = a.right = odor && t >= 15 && t < 65 ? evoked(odor) : 0
    a.drive(n, 0.01, {})
    s.drive(n, t >= 30 && t < 40 ? dose : off, { IR52: cut === 'IR52' })
    n.advance()
    const y = []
    for (let j = 0; j < N; j++) {
      let q = 0
      for (const i of items[j]) {
        q += n.spikes[i]
        if (t >= 30) {
          const v = membrane(n, i) + 52
          high[j] = Math.max(high[j], v)
          low[j] = Math.min(low[j], v)
        }
      }
      count[j] += q
      if (q) first[j] ??= t * 10
      if (t < 30) early[j] += q
      if (t >= 40) late[j] += q
      if (q) y.push(j, q)
    }
    hash.update(JSON.stringify([t, n.fired, n.visited, ...y]))
  }
  return {
    spec,
    feed: Array.from(s.events),
    digest: hash.digest('hex'),
    count,
    early,
    late,
    first,
    high: high.map(f),
    low: low.map(f),
  }
}
const check = process.argv.includes('--check')
const result = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : { labels, trials: [] }
assert.deepEqual(labels, result.labels)
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(result) + '\n')
  renameSync(file + '.tmp', file)
}
const data = result.trials
for (const [j, s] of study.entries()) {
  if (!data[j]) {
    assert.ok(!check)
    data.push(run(s))
    if (j % 10 === 9) save(tmp)
  }
  const q = data[j]
  assert.deepEqual(q.spec, s)
  if (s.cut === 'IR52' || s.cut === 'restore') {
    const other = data.find(
      (r) =>
        r.spec.offset === s.offset &&
        r.spec.odor === s.odor &&
        r.spec.cut === 'intact' &&
        r.spec.tag === (s.cut === 'IR52' ? 'none' : s.tag) &&
        (s.cut === 'IR52' || r.spec.hz === 60),
    )
    assert.deepEqual({ ...q, spec: other.spec }, other)
  }
  if (check && ([0, 24, 50, 113, 200].includes(j) || process.argv.includes('--all')))
    assert.deepEqual(run(s), q)
  if (s.cut === 'intact' && s.hz === 60)
    console.log(
      j,
      s.odor,
      s.offset,
      s.tag,
      ...[
        'LgLG2',
        'WG1',
        'AN05B102d',
        'AN05B023a',
        'AN05B102a',
        'ANXXX151',
        'LC1',
        'DC1',
        'pC1_',
        'pIP10',
      ].map((k) => q.count[labels.indexOf(k)]),
    )
}
assert.equal(data.length, 260)
if (!check) save(out)
