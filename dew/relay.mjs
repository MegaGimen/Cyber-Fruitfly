// Track all direct recipients retained inside the 549-cell experiment,
// including those which would be missed by a two-hop path to muscles.
import { JointAfferents } from './receptor.mjs'
import { type, types, indices, water, sugar, view } from '../sap/domain.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import archive from '../motor/water.json' with { type: 'json' }
import hz from './hz.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const base = new URL('../results/unified/dew/', import.meta.url).pathname
const fixed = JSON.parse(readFileSync(base + 'fixed.json'))
const check = process.argv.includes('--check')
const g = view()
const inward = new Uint32Array(g.n)
const toWater = new Uint32Array(g.n)
const two = new Set(archive.groups.relay)
const own = (i) => two.has(indices[i])
for (let i = 0; i < g.n; i++)
  for (let j = g.ptr[i]; j < g.ptr[i + 1]; j++) {
    const target = g.links[j] & 262143,
      count = g.links[j] >>> 18
    if (water.includes(i)) inward[target] += count
    if (water.includes(target)) toWater[i] += count
  }
const cells = Array.from(indices, (_, i) => i).filter((i) => inward[i] > 0)
const near = cells.filter(own)
assert.equal(cells.length, 117)
assert.equal(near.length, 71)
assert.equal(
  near.reduce((s, i) => s + inward[i], 0),
  1034,
)
const ids = (i) => [i, indices[i], g.ids[i], types[i], g.sign[i], inward[i], toWater[i], own(i)]
const groups = [
  'LB3a',
  'LB3b',
  'LB3c',
  'GNG175',
  'GNG229',
  'GNG087',
  'GNG232',
  'GNG108',
  'GNG089',
  'GNG588',
  'MN9',
  'MN4a',
  'MN4b',
  'MN7',
]
const arms = [
  ['intact', []],
  ['UsneaToWater', [['GNG175', 'LB3a']]],
  ['PhantomToWater', [['GNG229', 'LB3a']]],
  [
    'both',
    [
      ['GNG175', 'LB3a'],
      ['GNG229', 'LB3a'],
    ],
  ],
  ['Usnea', [['GNG175']]],
  ['Phantom', [['GNG229']]],
  ['restore', []],
]
const out = []
const feet = new Float64Array(10)
function one(spec) {
  const { paper, arm, mode, phase, solution } = spec
  const control = arms.find(([k]) => arm === k)
  const d = new JointAfferents({ mode, phase, waterHz: hz[paper].wild, cuts: control[1] })
  const peak = new Float64Array(g.n),
    fired = new Uint32Array(g.n),
    first = new Uint32Array(g.n)
  const t0 = paper === 'Chen' ? 500 : 0,
    end = paper === 'Chen' ? 2000 : 1000
  const hash = createHash('sha256')
  let rate = 0,
    total = 0
  const wet = [0, 0],
    sucrose = [0, 0]
  for (let t = -100; t < end + 300; t += 10) {
    const active = t >= 0 && t < end
    wet.fill(+(active && solution === 'water'))
    sucrose.fill(active && solution === 'sucrose' ? 100 : 0)
    d.sample(feet, sucrose, 0.5, {}, wet)
    hash.update(d.spikes)
    total += d.total
    if (t >= t0 && t < end) rate += d.counts.LB3a
    for (let k = 0; k < g.n; k++)
      if (d.spikes[k]) {
        if (!fired[k]) first[k] = t + 10
        fired[k] += d.spikes[k]
      }
    for (const i of cells) peak[i] = Math.max(peak[i], membrane(d.brain, i) + 52)
  }
  const digest = hash.digest('hex')
  if (arm === 'intact' && solution === 'water') {
    const r = fixed.find(
      (x) =>
        x.spec.paper === paper &&
        x.spec.phase === phase &&
        x.spec.mode === mode &&
        x.spec.condition === 'wild' &&
        x.spec.site === 'both',
    )
    assert.equal(digest, r.digest)
    assert.equal(rate, r.log.LB3a.inside)
    assert.equal(total, r.whole)
  }
  const group = Object.fromEntries(groups.map((k) => [k, type(k).reduce((s, i) => s + fired[i], 0)]))
  const via = near.filter((i) => fired[i] > 0)
  const high = near.reduce((a, b) => (peak[b] > peak[a] ? b : a))
  return {
    spec,
    digest,
    rate,
    total,
    group,
    via: via.map((i) => [i, fired[i]]),
    max: [high, +peak[high].toFixed(6)],
    units: Array.from(indices, (_, i) => i)
      .filter((i) => fired[i])
      .map((i) => [i, first[i], fired[i]]),
  }
}
for (const paper of Object.keys(hz))
  for (const mode of ['current', 'events'])
    for (const phase of mode === 'current' ? [0] : [0.0625, 0.3125, 0.5625, 0.8125]) {
      for (const solution of ['water', 'sucrose']) {
        let original
        for (const [arm] of arms) {
          const q = one({ paper, mode, phase, solution, arm })
          if (arm === 'intact') original = q
          if (arm === 'restore') assert.deepEqual({ ...q, spec: original.spec }, original)
          out.push(q)
          console.log(
            out.length,
            paper,
            mode,
            phase,
            solution,
            arm,
            q.rate,
            ...['GNG175', 'GNG229', 'GNG087', 'GNG089', 'MN9', 'MN7'].map((k) => q.group[k]),
            q.via.length,
            q.max,
          )
        }
      }
    }
const text = JSON.stringify({ cells: cells.map(ids), groups, arms, records: out }) + '\n'
assert.equal(out.length, 140)
if (check) assert.equal(text, readFileSync(base + 'relay.json', 'utf8'))
else writeFileSync(base + 'relay.json', text)
