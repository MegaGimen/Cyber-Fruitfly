// Independent-process counterfactual. Never used by a build or imported by a
// browser entry point. Permute magnitudes over the SAME nonzero contacts.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import graph from './projections.json' with { type: 'json' }
import original from '../endocrine/extra.json' with { type: 'json' }
const key = 'drive>ifm'
const triples = graph.edges[key]
const counts = triples.filter((_, i) => i % 3 === 2)
const sum = (x) => x.reduce((a, b) => a + b, 0)
async function trial(seed) {
  let state = seed
  if (seed) {
    for (let j = counts.length - 1; j > 0; j--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const k = Math.floor((state / 4294967296) * (j + 1))
      const n = triples[3 * k + 2]
      triples[3 * k + 2] = triples[3 * j + 2]
      triples[3 * j + 2] = n
    }
  }
  const weights = triples.filter((_, i) => i % 3 === 2)
  assert.deepEqual(
    weights.slice().sort((a, b) => a - b),
    counts.slice().sort((a, b) => a - b),
  )
  const { create } = await import('../observe/scenes.mjs')
  let rows = []
  for (const id of [0, 6]) {
    const w = create(id, 765),
      a = w.flies[0],
      b = a.brain
    let peak = 0,
      air = 0,
      spikes = 0,
      first = null,
      zz = 0,
      hash = 0
    const shadow = new Float64Array(24)
    for (let k = 0; k < 200; k++) {
      w.step()
      if (k === 14) shadow.set(b.wings.ifm)
      peak = Math.max(peak, a.z)
      zz += a.z
      if (a.z > 0.5) {
        air++
        first ??= k + 1
      }
      for (let bits of b.wings.power.spikes) {
        hash = (Math.imul(hash, 31) + bits) >>> 0
        while (bits) {
          bits &= bits - 1
          spikes++
        }
      }
    }
    rows.push({
      id,
      seed,
      total: sum(weights),
      spikes,
      hash,
      peak,
      air,
      first,
      meanZ: zz / 200,
      currentsAt150ms: Array.from(shadow, (v) => +v.toFixed(6)),
    })
  }
  return rows
}
if (process.argv[2] === 'child') {
  console.log(JSON.stringify(await trial(Number(process.argv[3]))))
} else {
  const old = original.male.wing
  const reference = Array.from({ length: 24 }, () => Array(31).fill(0))
  for (let j = 0; j < triples.length; j += 3) reference[triples[j]][triples[j + 1]] = triples[j + 2]
  assert.deepEqual(reference, old.w)
  const { project, vector } = await import('./connect.mjs')
  const currents = Array.from(project[key](vector('drive').fill(0.5), vector('ifm')))
  assert.deepEqual(
    currents,
    old.w.map((row) => sum(row) * 0.5),
  )
  const oldUniform = old.w.map((row) => (sum(row) * 0.5) / sum(row.map(Math.abs)))
  assert.equal(new Set(oldUniform).size, 1)
  assert(Math.max(...currents) > 2 * Math.min(...currents))
  const results = []
  for (const seed of [0, 9, 343, 871, 1997, 4153]) {
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'child', seed], {
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr)
    results.push(...JSON.parse(run.stdout))
  }
  for (const id of [0, 6]) {
    const group = results.filter((v) => v.id === id)
    assert.equal(new Set(group.map((r) => r.total)).size, 1)
    assert(new Set(group.map((r) => r.hash)).size >= 4)
    assert(new Set(group.map((r) => r.peak)).size >= 4)
  }
  console.log(
    'Matched direct counts',
    sum(counts),
    'uniform raw range',
    Math.min(...currents),
    Math.max(...currents),
  )
  if (process.argv.includes('--save'))
    fs.writeFileSync(
      new URL('../results/motor/weights.json', import.meta.url),
      JSON.stringify({ projection: key, oldUniform, currents, results }, null, 2) + '\n',
    )
}
