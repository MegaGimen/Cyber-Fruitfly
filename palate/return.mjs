// Validate equal *extrinsic* inputs versus equal emitted receptor trains.
import { g, groups } from './graph630.mjs'
import { excite } from './stimulus.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const source = new URL('../results/unified/palate/', import.meta.url)
const records = JSON.parse(readFileSync(new URL('positive.json', source)))
const data = []
const diff = (a, b) => a.filter(([t, i]) => !b.has(t + ':' + i))
const asSet = (a) => new Set(a.map(([t, i]) => t + ':' + i))
for (let seed = 0; seed < 2; seed++) {
  const sample = records.filter((v) => v.spec.seed === seed && v.spec.hz === 100)
  assert.equal(sample.length, 4)
  for (const blockReturn of [false, true]) {
    let first = null
    for (const ref of sample) {
      const { load, dep } = ref.spec
      const { input, emitted, ...r } = excite(g, {
        kind: 'randomOpto',
        source: groups.sugar.map((i) => ({ i, hz: 100 })),
        duration: 10000,
        groups,
        seed,
        load,
        dep,
        save: true,
        precise: true,
        blockReturn,
      })
      if (!blockReturn) assert.deepEqual({ ...r, spec: ref.spec }, ref)
      assert.equal(r.hash, ref.hash)
      const train = emitted.filter((k) => g.sensory[k[1]]).sort(([a, b], [c, d]) => a - c || b - d)
      assert.equal(train.length, r.stats.sugar.events)
      assert.ok(train.every((s) => s[2] === 1))
      if (!first) first = train
      if (blockReturn) assert.deepEqual(train, first)
      const old = asSet(first),
        now = asSet(train)
      const item = {
        spec: ref.spec,
        blockReturn,
        input: r.hash,
        sensory: createHash('sha256').update(JSON.stringify(train)).digest('hex'),
        count: train.length,
        missing: diff(first, now),
        extra: diff(train, old),
        events: r.total,
        mn: r.stats.MN9.events,
      }
      console.log(
        seed,
        +blockReturn,
        +load,
        +dep,
        item.count,
        item.missing.length,
        item.extra.length,
        item.mn,
      )
      data.push(item)
    }
  }
}
const path = new URL('feedback.json', source)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(readFileSync(path)), data)
else writeFileSync(path, JSON.stringify(data, null, 2) + '\n')
