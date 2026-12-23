// Single-terminal ablations before the first response and new sensory phases.
import { g, read, db, groups, cut, names } from './voltage.mjs'
import { assignment } from './rates.mjs'
import { excite } from './stimulus.mjs'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const check = process.argv.includes('--check')
const all = process.argv.includes('--all')
const extra = process.argv.includes('--new')
const newGroup = extra ? 'new' : 'initial'
const root = new URL('../results/unified/palate/', import.meta.url).pathname
const dst = root + 'ablation_' + newGroup + '.json'
const tmp = (process.env.CYBER_PALATE ?? '/tmp/cyber-palate') + '/ablation_' + newGroup + '.partial'
const known = JSON.parse(readFileSync(root + 'threshold.json'))
const file = check ? dst : tmp
const items = check || process.argv.includes('--resume') ? JSON.parse(readFileSync(file)) : []
function store(path) {
  writeFileSync(path + '.tmp', JSON.stringify(items) + '\n')
  renameSync(path + '.tmp', path)
}
const ids = [92929, 24850, 17282, 12617, 12935, 26764, 10331]
const chain = ids.map((k) => g.ids.indexOf(k))
assert.deepEqual(
  chain.map((i) => names[i]),
  ['LgAG2', 'GNG353', 'GNG468', 'GNG588', 'GNG143', 'GNG108', 'MN9'],
)
const stages = Object.fromEntries(chain.map((i) => [names[i], [i]]))
for (const t of ['GNG534', 'AN27X021', 'DNg103', 'GNG266', 'GNG139', 'GNG096', 'GNG093', 'GNG120']) {
  stages[t] = names.flatMap((typ, i) => (t === typ ? [i] : []))
}
stages.aux = groups.LgAG2.filter((i) => i !== chain[0])
stages.motor = groups.MN9.filter((i) => i !== chain.at(-1))
stages.LgLG4 = groups.LgLG4
const sourcePairs = chain.slice(1).map((j, k) => [chain[k], j])
const suppressed = [
  ['DNg103', chain[2]],
  ['DNg103', chain[3]],
  ['GNG534', chain[4]],
  ['AN27X021', chain[1]],
]
const controls = [
  ['intact', []],
  ...sourcePairs.map(([i, j]) => [names[i] + '>' + names[j], [[i, j]]]),
  ['other LgAG2>GNG353', [[stages.aux, chain[1]]]],
  ['LgAG2>GNG353 (type)', [['LgAG2', 'GNG353']]],
  ...suppressed.map(([i, j]) => [i + '>' + names[j], [[i, j]]]),
  ['both DNg103', suppressed.slice(0, 2)],
  ['four inputs', suppressed],
  ['restore', []],
]
const seeds = extra ? [1011, 1157, 1201, 1399, 1433, 1789, 1951, 2161] : [0, 1, 2, 3, 4, 5, 6, 7]
let index = 0
for (const [key, pairs] of controls) {
  const { brain, signs } = cut(pairs)
  const tag = key + ' ' + signs.length
  for (const seed of seeds)
    for (const skin of ['up', 'both']) {
      const spec = { seed, key, skin, signs }
      let entry = items[index]
      if (!entry || (check && (all || seed === seeds[0]))) {
        assert.ok(entry || !check)
        const source = assignment(seed, 'base').filter(
          (t) => skin === 'both' || db.cells[t.i].type === 'LgAG2',
        )
        const q = excite(brain, {
          seed,
          source,
          groups: stages,
          duration: 3500,
          tail: 0,
          kind: 'regularOpto',
          load: false,
          dep: false,
        })
        const result = {
          spec,
          hash: q.hash,
          digest: q.digest,
          n: q.total,
          last100: q.late,
          stats: Object.fromEntries(Object.entries(q.stats).map(([k, v]) => [k, [v.first, v.events, v.max]])),
        }
        if (!entry) {
          entry = result
          items.push(entry)
        } else assert.deepEqual(entry, result)
      }
      assert.deepEqual(entry.spec, spec)
      const match = items[index % (2 * seeds.length)]
      assert.equal(match.hash, entry.hash)
      for (const [t, n] of Object.values(entry.stats))
        assert.ok((t === null && n === 0) || (Number.isInteger(t) && t >= 0 && t < 3500 && n > 0))
      if (key === 'restore') assert.equal(match.digest, entry.digest)
      if (!extra && key === 'intact') {
        const first = known[seed].trace.filter((u) => u.cell[2] === 'MN9' && u[skin] && u[skin].at < 3500)
        assert.equal(entry.stats.MN9[0], first[0]?.[skin].at ?? null)
        assert.ok(first.length <= 1)
      }
      index++
      console.log(index, tag, skin, seed, entry.stats.MN9[0], entry.stats.MN9[1], entry.n, entry.last100)
      if (!check && (index % 4 === 0 || index === 1)) store(tmp)
    }
}
assert.equal(items.length, seeds.length * 2 * controls.length)
if (!check) store(dst)
