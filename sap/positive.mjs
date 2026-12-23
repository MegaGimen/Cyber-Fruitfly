import { createHash } from 'node:crypto'
const digest = (a) => createHash('sha256').update(JSON.stringify(a)).digest('hex')
import { g, groups, cache } from '../palate/graph630.mjs'
import { excite } from '../palate/stimulus.mjs'
import { doses, panels, terminal, scaleGraph } from './terminal.mjs'
import baseline from '../results/unified/palate/positive.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const check = process.argv.includes('--check'),
  all = process.argv.includes('--all'),
  pilot = process.argv.includes('--pilot')
const out = new URL('../results/unified/sap/relay.json', import.meta.url).pathname
const temp = cache + '/terminal.partial'
const rows = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(temp))
    : []
const store = (path) => {
  writeFileSync(path + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(path + '.tmp', path)
}
const grid = [
  { tag: 'off', gain: 0 },
  { tag: 'noInput', gain: 1 },
  { tag: 'fixed', gain: 1 },
]
for (const panel of panels)
  for (const dose of doses)
    for (const mutant of [false, true])
      grid.push({ tag: 'curve', panel, dose, mutant, gain: terminal(panel, dose, mutant) })
grid.push({ tag: 'restore', gain: 1 })
let index = 0
for (const blockReturn of [false, true]) {
  for (let seed = 0; seed < 8; seed++) {
    if (pilot && seed > 0) break
    let ref = null,
      emitted = null,
      pattern = null,
      stamp = null
    for (const spec of grid) {
      const { tag, gain } = spec
      const zero = tag === 'noInput'
      const params = { seed, blockReturn, ...spec }
      let data = rows[index]
      if (!data || (check && (all || !seed))) {
        assert.ok(data || !check)
        const graph = scaleGraph(g, groups.sugar, gain)
        const result = excite(graph, {
          seed,
          groups,
          source: zero ? [] : groups.sugar.map((i) => ({ i, hz: 100 })),
          kind: 'randomOpto',
          duration: 10000,
          tail: 3000,
          load: false,
          dep: false,
          precise: true,
          blockReturn,
          save: g.sensory,
        })
        // Active-set traversal has no defined order within one 0.1 ms tick.
        // Preserve its hash, and compare time, identity and multiplicity for
        // every event. Never sort the actual simulator queue.
        const sugar = result.emitted.filter(([t]) => t < 10000)
        const queueHash = digest(sugar)
        sugar.sort(([t, i], [u, j]) => t - u || i - j)
        const observedHash = digest(sugar)
        assert.equal(sugar.length, result.stats.sugar.events - result.stats.sugar.post)
        const q = {
          params,
          hash: result.hash,
          digest: result.digest,
          requested: result.stimuli,
          queueHash,
          observedHash,
          sensory: sugar.length,
          motor: result.stats.MN9.events - result.stats.MN9.post,
          first: result.stats.MN9.first,
          post: result.stats.MN9.post,
          n: result.total,
          after: result.post,
          last: result.late,
        }
        if (data) assert.deepEqual(data, q)
        else {
          data = q
          rows.push(q)
        }
        if (blockReturn && !zero) {
          emitted ??= sugar
          assert.deepEqual(sugar, emitted)
        }
      }
      assert.deepEqual(data.params, params)
      if (!zero) {
        stamp ??= data.hash
        assert.equal(stamp, data.hash)
        if (blockReturn) {
          pattern ??= data.observedHash
          assert.equal(pattern, data.observedHash)
        }
      }
      if (!gain || zero) assert.ok(data.motor === 0 && data.post === 0)
      if (tag === 'fixed') ref = data
      if (gain === 1 && !zero) {
        assert.equal(data.digest, ref.digest)
        if (!blockReturn) {
          const p = baseline[seed]
          assert.equal(data.hash, p.hash)
          assert.equal(data.motor, p.stats.MN9.events)
          assert.equal(data.sensory, p.stats.sugar.events)
          assert.equal(data.first, p.stats.MN9.first)
          assert.equal(data.n - data.after, p.total)
        }
      }
      index++
      if (!check && !pilot && index % 8 === 0) store(temp)
      if (pilot || index % 12 === 0)
        console.log(
          index,
          tag,
          seed,
          +blockReturn,
          gain.toFixed(3),
          data.sensory,
          data.motor,
          data.post,
          data.last,
        )
    }
  }
}
assert.equal(index, rows.length)
if (!check && !pilot) store(out)
