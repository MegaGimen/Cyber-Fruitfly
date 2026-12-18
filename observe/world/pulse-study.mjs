// Square current steps in an isolated graph. There is no body or teacher.
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import map from '../../fly-brain/public/data/bodymap.json' with { type: 'json' }
import circuit from '../../ecology/circuits.json' with { type: 'json' }
import { loadGraph } from './node.mjs'
import { NerveCord } from './cns.mjs'
const groups = {
  DM1: circuit.smell.src,
  labellum: circuit.taste[0].src,
  touch: map.sensors.find((s) => s.kind === 'contact').idx,
  light: map.eyes[0].idx.slice(0, 100),
  thermal: map.sensors.find((s) => s.kind === 'temperature').idx,
}
const variants = [
  ['constant', 0.275, Infinity, 0],
  ['load', 0.275, 2000, 0],
  ['load-and-depression', 0.275, 2000, 0.15],
  ['no-synapses', 0, 2000, 0.15],
]
const file = new URL('../../results/world/pulses.json', import.meta.url)
if (!process.argv.includes('--check')) {
  const graph = await loadGraph()
  const results = []
  for (const [model, gain, scale, depression] of variants) {
    for (const [sense, ids] of Object.entries(groups)) {
      const n = new NerveCord(graph, gain, scale, depression)
      const counts = [],
        motor = [],
        transmitted = []
      for (let k = 0; k < 33; k++) {
        for (const id of ids) n.inject(id, k < 8 ? 20 : 0)
        n.advance()
        counts.push(n.fired)
        motor.push(n.efferent)
        transmitted.push(n.visited)
      }
      results.push({
        model,
        gain,
        load: Number.isFinite(scale) ? scale : null,
        depression,
        sense,
        ids: ids.map((id) => graph.ids[id]),
        unique: n.distinct,
        counts,
        motor,
        transmitted,
      })
      console.log(
        model,
        sense,
        counts.slice(-4).reduce((a, b) => a + b),
      )
    }
  }
  await writeFile(file, JSON.stringify(results, null, 2) + '\n')
}
const results = JSON.parse(await readFile(file))
assert.equal(results.length, variants.length * Object.keys(groups).length)
for (const [sense, ids] of Object.entries(groups)) {
  const responses = results.filter((x) => x.sense === sense)
  assert.equal(responses.length, variants.length)
  for (const r of responses) {
    assert.equal(r.ids.length, ids.length)
    assert.ok(r.counts.length === 33 && r.counts.some((n) => n > 0))
    if (r.model === 'no-synapses') {
      assert.equal(r.unique, ids.length)
      assert.ok(r.counts.slice(8).every((n) => n === 0))
      assert.ok(r.transmitted.every((n) => n === 0))
    }
  }
}
console.log('Controlled pulse records passed')
