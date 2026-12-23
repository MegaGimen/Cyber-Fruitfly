// Cell-type assignments here are alternative sensory hypotheses. The table
// of direct terminal contacts is validated against the live CSR, edge by edge.
import anatomy from '../results/unified/inhibition/anatomy.json' with { type: 'json' }
import rates from './rates.json' with { type: 'json' }
import { bristles } from '../bristle/receiver.mjs'
import assert from 'node:assert/strict'
const { groups, gabaSources } = anatomy
const variants = ['LB1a', 'LB1b', 'LB1c', 'LB1d']
const receptor = new Set(variants.flatMap((k) => groups[k]))
export function checkInputs(g) {
  assert.equal(receptor.size, 38)
  assert.deepEqual(groups.BM_Taste, bristles)
  for (const i of [...receptor, ...bristles]) {
    assert.equal(g.ids[i], anatomy.labels[i][0])
    assert.ok(g.sensory[i] && !g.motor[i])
  }
  for (const [i, id] of gabaSources) {
    assert.equal(g.ids[i], id)
    assert.equal(g.sign[i], -1)
    assert.equal(anatomy.labels[i][2], 'gaba')
  }
}
const product = (left, prefix = []) =>
  left.length
    ? left.flatMap((k) =>
        product(
          left.filter((x) => x !== k),
          [...prefix, k],
        ),
      )
    : [prefix]
export const maps = product(['Ia', 'Ib', 'Sa', 'Sb'])
assert.equal(new Set(maps.map((x) => x.join())).size, 24)
export function dose(key, item) {
  const layout = maps[item]
  return variants.flatMap((name, k) =>
    groups[name].map((i) => [i, key === 'blank' ? 0 : rates[key][layout[k]]]),
  )
}
export function isolate(g, mode) {
  const receiving = new Set(groups[mode === 'post' ? 'MN7' : 'BM_Taste'])
  const allowed = []
  const masks = []
  let count = 0
  for (const [i, id, pairs] of gabaSources) {
    const tag = anatomy.labels[i][1]
    if (mode === 'candidate' && tag !== 'GNG053') continue
    if (mode === 'recurrent' && tag === 'GNG053') continue
    const m = new Map(pairs.filter(([target]) => receiving.has(target)))
    if (!m.size) continue
    const row = g.arbors?.[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
    const selected = new Int8Array(row.length).fill(1)
    for (let j = 0; j < row.length; j++) {
      const t = row[j] & 262143
      if (!m.has(t)) continue
      assert.equal(row[j] >>> 18, m.get(t))
      count += row[j] >>> 18
      selected[j] = 0
      m.delete(t)
    }
    assert.equal(m.size, 0)
    masks[i] = selected
    allowed.push(id)
  }
  assert.ok(count > 0)
  if (mode === 'candidate') assert.equal(count, 491)
  return { ...g, terminalPolarity: masks, removed: count, owners: allowed.length }
}
export const listed = {
  ...Object.fromEntries([...variants, 'MN7', 'MN8', 'BM_Taste'].map((k) => [k, groups[k]])),
}
for (const key of ['GNG053', 'GNG054', 'GNG074', 'DNge067']) {
  const ids = Object.entries(anatomy.labels)
    .filter(([, v]) => v[1] === key)
    .map(([i]) => +i)
  assert.ok(ids.length)
  listed[key] = ids
}
