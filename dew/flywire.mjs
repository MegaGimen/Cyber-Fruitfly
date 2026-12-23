// Paper replication and falsification controls only, never included in the UI.
import { g as original } from '../palate/graph630.mjs'
import { excite } from '../palate/stimulus.mjs'
import data from '../results/unified/dew/comparison.json' with { type: 'json' }
import intervals from './hz.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const { groups, ids } = data
const g = { ...original, sensory: original.sensory.slice() }
for (const i of groups.water) g.sensory[i] = 1
const follow = {}
for (const [name, list] of Object.entries(groups)) {
  if (['sugar', 'water'].includes(name)) follow[name] = list
  else
    list.forEach((id, j) => {
      follow[name + j] = [id]
    })
}
assert.equal(groups.water.length, 18)
assert.equal(new Set(Object.values(follow).flat()).size, Object.values(follow).flat().length)
const alternate = process.argv.includes('--controls'),
  pilot = process.argv.includes('--pilot')
const check = process.argv.includes('--check')
const folder = new URL('../results/unified/dew/', import.meta.url).pathname
const file = folder + (alternate ? 'hypotheses' : 'reference630') + '.json'
const tmp = process.env.CYBER_DEW_FLYWIRE ?? file + '.partial'
const work = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
function store(dst) {
  writeFileSync(dst + '.tmp', JSON.stringify(work) + '\n')
  renameSync(dst + '.tmp', dst)
}
function remove(src, targets) {
  const mask = [],
    totals = []
  for (const i of groups[src]) {
    const common = targets ? groups[targets] : null
    const gain = new Int8Array(g.ptr[i + 1] - g.ptr[i]).fill(1)
    let count = 0
    for (let j = g.ptr[i]; j < g.ptr[i + 1]; j++) {
      const link = g.links[j]
      if (!common || common.includes(link & 262143)) {
        gain[j - g.ptr[i]] = 0
        count += link >>> 18
      }
    }
    totals.push(count)
    mask[i] = gain
  }
  assert.ok(totals.some((x) => x > 0))
  return { ...g, terminalPolarity: mask, totals }
}
const sign = g.sign.slice()
for (const i of groups.usnea) {
  assert.equal(sign[i], -1)
  sign[i] = 1
}
const variants = {
  unchanged: g,
  noUsnea: remove('usnea'),
  returnWater: remove('usnea', 'water'),
  returnSweet: remove('usnea', 'sugar'),
  noPhantom: remove('phantom'),
  noG2N: remove('G2N_1'),
  noRattle: remove('rattle'),
  noRoundup: remove('roundup'),
  reverse: { ...g, sign },
  restored: g,
}
const rates = [intervals.Cameron.wild, intervals.Chen.wild]
const modes = alternate ? Object.keys(variants) : ['unchanged']
const outputs = []
const count = alternate ? 12 : 30
const doses = pilot
  ? [['water', 160]]
  : alternate
    ? [...rates.map((h) => ['water', h]), ['water', 160], ['sugar', 100]]
    : [0, ...rates, ...data.doses].map((h) => ['water', h])
let index = 0
for (const [target, hz] of doses) {
  for (let k = 0; k < (pilot ? 1 : count); k++) {
    const seed = alternate ? 30011 + 61 * k : k
    let orig
    for (const arm of modes) {
      const config = { target, hz, seed, arm }
      let item = work[index]
      if (!item || (check && (process.argv.includes('--all') || !k))) {
        assert.ok(item || !check)
        const graph = variants[arm]
        const f = excite(graph, {
          source: hz ? groups[target].map((i) => ({ i, hz })) : [],
          groups: follow,
          kind: 'randomOpto',
          seed,
          duration: 10000,
          precise: true,
          dep: false,
          load: false,
        })
        const value = { config, removed: graph.totals ?? [], f }
        if (check) assert.deepEqual(value, item)
        else {
          work.push(value)
          item = value
        }
      }
      assert.deepEqual(item.config, config)
      orig ??= item.f
      const { f } = item
      assert.equal(f.hash, orig.hash)
      if (arm === 'restored') assert.deepEqual(f, orig)
      if (!hz) assert.equal(f.total, 0)
      if (alternate || !k || k + 1 === count)
        console.log(
          index,
          target,
          hz,
          seed,
          arm,
          f.stimuli,
          f.total,
          f.stats.MN90.events,
          ...['usnea0', 'usnea1', 'phantom0', 'phantom1'].map((q) => f.stats[q].events),
        )
      index++
      if (!pilot && !check && index % 8 === 0) store(tmp)
      if (index % 12 === 0) globalThis.gc?.()
    }
  }
}
assert.equal(work.length, index)
if (!pilot && !check) store(file)
