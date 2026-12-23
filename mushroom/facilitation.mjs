import { trial, g } from './pulse.mjs'
import { interrupt } from './terminal.mjs'
import record from './gain.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const folder = new URL('../results/unified/mushroom/', import.meta.url).pathname
const path = folder + 'gain.json'
const tmp = process.env.CYBER_MB_GAIN ?? path + '.partial'
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const saved = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(p + '.tmp', p)
}
const fast = interrupt('PPL101', 'MBON11', 2311)
const relay = interrupt('MBON11', 'CRE021', 34)
const next = interrupt('CRE021', 'AVLP727m', 71)
const arms = [
  ['asRecorded', g, 1],
  ['withoutFast', fast, 1],
  ['sensitive', g, record.ratio],
  ['sensitiveIsolated', fast, record.ratio],
  ['releaseCRE', relay, 1],
  ['releaseTk', next, 1],
  ['restore', g, 1],
]
let i = 0
for (const seed of [41, 53, 67, 79, 103, 137, 151, 181]) {
  if (pilot && seed !== 41) break
  for (const level of [0, 1]) {
    let reference = null
    for (const [arm, network, alpha] of arms) {
      const plan = { seed, level, arm, alpha, offset: 0, cut: null }
      let q = saved[i]
      if (!q || (check && (process.argv.includes('--all') || seed === 41))) {
        assert.ok(q || !check)
        const t = trial(plan, network, alpha)
        if (check) assert.deepEqual(t, q)
        else {
          q = t
          saved.push(q)
        }
      }
      assert.deepEqual(q.spec, plan)
      reference ??= q
      assert.equal(q.input, reference.input)
      if (arm === 'restore') assert.deepEqual({ ...q, spec: reference.spec }, reference)
      console.log(
        i,
        seed,
        level,
        arm,
        q.total,
        q.tail,
        q.tally.kc.n,
        ...['MBON11', 'PPL101', 'CRE021', 'AVLP727m'].map(
          (k) => q.tally[k].n + '/' + q.tally[k].max.toFixed(3),
        ),
      )
      i++
      if (!check && !pilot) save(tmp)
    }
  }
}
assert.equal(i, saved.length)
if (!check && !pilot) save(path)
