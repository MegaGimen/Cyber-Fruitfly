// Mechanical stimulation of sensory inputs. There is no target movement
// and no chemical stimulation in this preparation.
import { graph } from '../unified/native_node.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { type, indices } from '../sap/domain.mjs'
import { current } from '../sap/receptor.mjs'
import { groups, audit, bristles, lobes, rate, disable } from './receiver.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const full = preparedGraph()
const matrix = audit(full)
assert.equal(full.links, graph.links)
assert.deepEqual(matrix.spread, { links: 38, contacts: 216, bySide: [207, 9] })
assert.equal(matrix.fill.contacts, 41)
console.log(matrix)
const ref = {
  ...Object.fromEntries(
    ['MN7', 'MN6', 'MN8', 'MN9', 'GNG054', 'GNG089'].map((name) => [name, type(name).map((j) => indices[j])]),
  ),
  BM_Taste: bristles,
  MN12D: groups.fill,
}
const watch = Object.values(ref).flat()
const file = new URL('../results/unified/bristle/fixed.json', import.meta.url).pathname
const tmp = process.env.CYBER_BRISTLE_CONTROL ?? file + '.partial'
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const saved = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const emit = (path) => {
  writeFileSync(path + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(path + '.tmp', path)
}
const graphs = {
  intact: full,
  noSpread: disable(full, 'spread'),
  noFill: disable(full, 'fill'),
  restore: full,
}
const trial = (spec) => {
  const { amplitude, side, damping, arm } = spec
  const n = new NerveCord(graphs[arm], 0.275, damping ? 2000 : Infinity, damping ? 0.15 : 0)
  const one = Object.fromEntries(
    watch.map((i) => [i, { id: full.ids[i], n: 0, after: 0, first: null, peak: 0 }]),
  )
  let total = 0,
    late = 0,
    first = null
  const balance = [0, 0],
    hash = createHash('sha256')
  for (let t = -50; t < 350; t++) {
    if (t === 0 || t === 200)
      for (const [k, i] of bristles.entries()) {
        const h = lobes[k]
        const hz = t === 0 && (side === 2 || side === h) ? rate(amplitude) : 0
        n.inject(i, current(hz))
        balance[h] += hz
      }
    n.advance(10)
    if (t < 0 || !amplitude) assert.equal(n.fired, 0)
    if (n.fired) first ??= t
    total += n.fired
    if (t >= 250) late += n.fired
    for (const i of watch) {
      const q = one[i]
      if (n.spikes[i]) {
        q.first ??= t
        q.n += n.spikes[i]
        if (t >= 200) q.after += n.spikes[i]
      }
      q.peak = Math.max(q.peak, membrane(n, i) + 52)
    }
    hash.update(Buffer.from(n.raster().buffer))
  }
  if (side !== 2) assert.equal(balance[1 - side], 0)
  for (const v of Object.values(one)) v.peak = +v.peak.toFixed(6)
  const summary = Object.fromEntries(
    Object.entries(ref).map(([key, pool]) => {
      const a = pool.map((i) => one[i]),
        f = a.flatMap((x) => (x.first === null ? [] : [x.first]))
      return [
        key,
        {
          n: a.reduce((s, x) => s + x.n, 0),
          after: a.reduce((s, x) => s + x.after, 0),
          peak: Math.max(...a.map((x) => x.peak)),
          first: f.length ? Math.min(...f) : null,
        },
      ]
    }),
  )
  return { total, late, first, balance, one, summary, digest: hash.digest('hex') }
}
let j = 0
for (const damping of [true, false])
  for (const side of [2, 0, 1])
    for (const amplitude of [0, 1, 2, 4, 8, 12]) {
      if (pilot && (side !== 2 || ![4, 12].includes(amplitude))) continue
      let base
      for (const arm of amplitude === 4 || amplitude === 12 ? Object.keys(graphs) : ['intact']) {
        const spec = { amplitude, side, damping, arm }
        let q = saved[j]
        if (
          !q ||
          (check && (process.argv.includes('--all') || (side === 2 && [4, 12].includes(amplitude))))
        ) {
          const r = trial(spec)
          if (check) assert.deepEqual(r, q.r)
          else {
            q = { spec, r }
            saved.push(q)
            if (!pilot) emit(tmp)
          }
        }
        assert.deepEqual(q.spec, spec)
        base ??= q.r
        assert.deepEqual(q.r.balance, base.balance)
        if (arm === 'restore') assert.deepEqual(q.r, base)
        const { r } = q,
          m = r.summary
        console.log(
          j++,
          +damping,
          side,
          amplitude,
          arm,
          r.total,
          r.late,
          m.BM_Taste.n,
          m.MN6.n,
          m.MN7.n,
          m.MN8.n,
          m.MN9.n,
          m.MN12D.n,
          m.MN7.peak,
        )
        if (j % 3 === 0) globalThis.gc?.()
      }
    }
assert.equal(saved.length, j)
if (!pilot) {
  assert.equal(j, 72)
  if (!check) emit(file)
}
