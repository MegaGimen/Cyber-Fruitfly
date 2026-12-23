import { view, indices, index, type, sugar, side } from './domain.mjs'
import { excite, train } from '../palate/stimulus.mjs'
import { assignment } from '../palate/rates.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../results/unified/', import.meta.url).pathname
const reference = JSON.parse(readFileSync(root + 'palate/threshold.json'))
const verified = JSON.parse(readFileSync(root + 'sap/extent.json'))
assert.equal(view().n, verified.n)
assert.equal(view().edges, verified.edges)
assert.equal(
  view().links.reduce((v, w) => v + (w >>> 18), 0),
  verified.total,
)
const groups = Object.fromEntries(
  'LgAG2 LgLG4 GNG353 GNG468 GNG588 GNG143 GNG108 GNG241 GNG232 GNG175 GNG159 GNG132 DNg103 MN9 MN4a MN4b MN6 MN7 MN8 MN11D CEM'
    .split(' ')
    .map((k) => [k, type(k)]),
)
const arms = [
  ['intact', []],
  ['G2N-1 alias', [['GNG232']]],
  ['G2N-1 shape', [['GNG241']]],
  ['both G2N-1', [['GNG241'], ['GNG232']]],
  ['Fdg', [['GNG588']]],
  ['Fdg to GNG143', [['GNG588', 'GNG143']]],
  ['GNG143 to Roundup', [['GNG143', 'GNG108']]],
  ['Roundup to MN9', [['GNG108', 'MN9']]],
  ['sync', [['GNG159']]],
  ['return sensory', []],
  ['restore', []],
]
const pilot = process.argv.includes('--pilot')
const check = process.argv.includes('--check')
const all = process.argv.includes('--all')
const fileOrder = process.argv.includes('--raw')
const dst = root + (fileOrder ? 'sap/numpy.json' : 'sap/replay.json')
const items = check ? JSON.parse(readFileSync(dst)) : []
let count = 0
const right = sugar.filter((i) => side(i) === 'R')
assert.equal(right.length, 17)
const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
for (const [label, cuts] of arms) {
  const graph = view(cuts, fileOrder)
  for (const seed of [0, 1, 2, 3, 4, 5, 6, 7]) {
    if (pilot && seed > 0) break
    for (const skin of ['up', 'both', 'lab']) {
      const leg = skin !== 'lab'
      const data = leg
        ? assignment(seed, 'base').filter((t) => skin === 'both' || type('LgAG2').includes(index(t.i)))
        : right.map((i) => ({ i: indices[i], hz: 100 }))
      const duration = leg ? 5000 : 10000,
        kind = leg ? 'regularOpto' : 'randomOpto'
      const pulses = train(data, seed, duration, kind)
      const params = { label, skin, seed, hash: hash(pulses) }
      if (leg) assert.equal(params.hash, reference[seed][skin].hash)
      if (!check || all || seed === 0) {
        const source = data.map(({ i, hz }) => ({ i: index(i), hz }))
        const q = excite(graph, {
          seed,
          groups,
          kind,
          source,
          duration,
          dep: false,
          load: false,
          tail: 3000,
          train: pulses.map(([t, i]) => [t, index(i)]),
          blockReturn: label === 'return sensory',
        })
        const item = {
          params,
          n: q.total,
          post: q.post,
          last: q.late,
          digest: q.digest,
          stats: Object.fromEntries(
            Object.entries(q.stats).map(([k, v]) => [k, [v.first, v.events - v.post, v.post, v.final]]),
          ),
        }
        if (check) assert.deepEqual(item, items[count])
        else items.push(item)
      }
      const r = items[count]
      assert.deepEqual(r.params, params)
      if (label === 'restore')
        assert.equal(items[seed * 3 + ['up', 'both', 'lab'].indexOf(skin)].digest, r.digest)
      const z = (k) => r.stats[k][1]
      if (seed === 0)
        console.log(
          label,
          skin,
          r.n,
          r.last,
          z('GNG232'),
          z('GNG241'),
          z('GNG588'),
          z('MN9'),
          z('MN4a') + z('MN4b'),
        )
      count++
    }
  }
}
if (!pilot) {
  assert.equal(count, items.length)
  assert.equal(count, 264)
  if (!check) {
    writeFileSync(dst + '.tmp', JSON.stringify(items) + '\n')
    renameSync(dst + '.tmp', dst)
  }
}
