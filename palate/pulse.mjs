// Isolated pulses, complete recurrent graph.  No external drive to the labella.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { Foreleg, modes, points } from './rates.mjs'
import wiring from '../results/unified/palate/wiring.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const g = withCompartments(graph)
const { groups } = wiring
const actors = Object.keys(wiring.cells).map(Number)
const population = new Set(actors)
const rows = []
for (const i of actors) {
  const cell = wiring.cells[i]
  assert.equal(g.ids[i], cell.bodyId)
  assert.equal(g.sign[i], cell.sign)
  assert.equal(g.fanIn[i], cell.whole)
  if (points.includes(i)) assert.ok(g.sensory[i] && !g.motor[i])
  if (groups.mouth.includes(i)) assert.ok(g.motor[i] && !g.sensory[i])
  assert.ok(!g.arbors[i])
  for (let j = g.ptr[i]; j < g.ptr[i + 1]; j++) {
    const y = g.links[j] & 262143
    if (population.has(y)) rows.push([i, y, g.links[j] >>> 18])
  }
}
const by = ([a, b], [c, d]) => a - c || b - d
assert.deepEqual(rows.sort(by), wiring.wiring.sort(by))
console.log('verified', actors.length, rows.length, points.length)
const alternatives = [
  'AN01B004',
  'AN05B106',
  'DNge174',
  'DNge173',
  'bracts',
  'GNG159',
  'DNg61',
  'GNG134',
  'GNG108',
  'GNG458',
  'DNg103',
  'GNG250',
  'DNg60',
  'MN9',
  'restore',
]
const study = []
for (const step of [1, 10]) {
  for (let seed = 0; seed < 8; seed++) {
    for (const mode of modes) {
      const sites = mode === 'base' ? ['both', 'left', 'right'] : ['both']
      for (const site of sites) {
        const cuts = mode === 'base' && site === 'both' ? ['intact', 'local', 'up', 'both'] : ['intact']
        if (mode === 'base' && site === 'both' && [0, 4].includes(seed)) cuts.push(...alternatives)
        for (const cut of cuts) study.push({ step, seed, mode, site, cut })
      }
    }
  }
}
const firstOnly = process.argv.includes('--brief')
const root = new URL('../results/unified/palate/', import.meta.url).pathname
const file = root + 'pulse.json'
const tmp = process.env.CYBER_PALATE_PULSES ?? file + '.partial'
const check = process.argv.includes('--check')
const filter = Object.keys(groups).filter((k) => k !== 'mouth')
const round = (x) => +x.toFixed(7) + 0
function run(params) {
  const { step, site, cut } = params
  const aff = new Foreleg(params)
  const n = new NerveCord(g, 0.275, 2000, 0.15)
  if (groups[cut] || cut === 'bracts')
    for (const t of cut === 'bracts' ? ['DNge174', 'DNge173'] : [cut])
      for (const i of groups[t]) n.silent[i] = 1
  const count = Object.fromEntries(filter.map((k) => [k, 0]))
  const events = Object.fromEntries(filter.map((k) => [k, []]))
  const start = {},
    high = {},
    low = {}
  const hash = createHash('sha256')
  let total = 0,
    pre = 0
  const left = +(site !== 'right'),
    right = +(site !== 'left')
  const motor = groups.mouth.map(() => 0)
  const rows = filter.map((k) => [k, groups[k]])
  for (let t = 0; t < 800; t += step) {
    const x = +(t >= 100 && t < 600)
    aff.apply(n, x * left, x * right)
    n.advance(step * 10)
    total += n.fired
    if (t < 100) pre += n.fired
    const frame = [t, n.fired, n.visited]
    const end = t + step
    for (const [k, ids] of rows) {
      let m = 0
      for (const i of ids) {
        m += n.spikes[i]
        if (end % 10 === 0) {
          const u = membrane(n, i) + 52
          high[k] = Math.max(high[k] ?? 0, u)
          low[k] = Math.min(low[k] ?? 0, u)
        }
      }
      count[k] += m
      if (m) {
        frame.push(k, m)
        start[k] ??= t
        const e = events[k],
          h = Math.floor(t / 10)
        if (e.at(-1)?.[0] === h) e.at(-1)[1] += m
        else e.push([h, m])
      }
    }
    for (const [j, i] of groups.mouth.entries()) motor[j] += n.spikes[i]
    hash.update(JSON.stringify(frame))
  }
  assert.equal(pre, 0)
  if (cut === 'both') assert.equal(total, 0)
  if (groups[cut]) assert.equal(count[cut], 0)
  return {
    params,
    input: aff.cells.map((q, j) => [q.i, q.site, q.hz, aff.events[j]]),
    total,
    count,
    motor,
    start,
    bins: events,
    peak: filter.map((k) => round(high[k])),
    trough: filter.map((k) => round(low[k])),
    digest: hash.digest('hex'),
  }
}
const dataset = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : { labels: filter, measurements: [] }
const data = dataset.measurements
assert.deepEqual(dataset.labels, filter)
function save(dest) {
  writeFileSync(dest + '.tmp', JSON.stringify(dataset) + '\n')
  renameSync(dest + '.tmp', dest)
}
const intact = new Map()
for (const [j, q] of study.entries()) {
  if (!data[j]) {
    assert.ok(!check)
    data.push(run(q))
    if (!firstOnly) save(tmp)
  }
  const r = data[j]
  assert.deepEqual(q, r.params)
  if (
    check &&
    (process.argv.includes('--all') ||
      (q.mode === 'base' &&
        q.seed === 0 &&
        q.site === 'both' &&
        ['intact', 'up', 'local', 'GNG108'].includes(q.cut)))
  )
    assert.deepEqual(run(q), r)
  const key = [q.seed, q.step, q.site, q.mode].join('/')
  if (q.cut === 'intact') intact.set(key, r)
  if (q.cut === 'restore') assert.deepEqual({ ...r, params: { ...q, cut: 'intact' } }, intact.get(key))
  console.log(
    j,
    q.step,
    q.seed,
    q.mode,
    q.site,
    q.cut,
    r.total,
    ...['LgAG2', 'LgLG4', 'AN01B004', 'DNge173', 'GNG159', 'GNG108', 'MN9', 'GNG458', 'DNg103'].map(
      (k) => r.count[k],
    ),
  )
  if (firstOnly && j === 3) break
}
if (!firstOnly) {
  assert.equal(data.length, study.length)
  if (!check) save(file)
}
