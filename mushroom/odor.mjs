import { trial, profile } from './pulse.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const folder = new URL('../results/unified/mushroom/', import.meta.url).pathname
const path = folder + 'input.json'
const tmp = process.env.CYBER_MB_TRACE ?? path + '.partial'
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
const arms = [
  ['off', -1, null, 0],
  ['low', 0, null, 0],
  ['high', 1, null, 0],
  ['lowBound', 1, null, -profile.readErrorHz],
  ['highBound', 1, null, profile.readErrorHz],
  ...['DM1', 'VA2', 'DM4', 'kc', 'MBON11', 'PPL101', 'CRE021', 'AVLP727m'].map((t) => [
    'block-' + t,
    1,
    t,
    0,
  ]),
  ['restore', 1, null, 0],
]
let i = 0
for (let seed = 0; seed < 8; seed++) {
  if (pilot && seed) break
  const run = []
  for (const [arm, level, cut, offset] of arms) {
    const plan = { seed, arm, level, cut, offset }
    let r = saved[i]
    if (!r || (check && (!seed || process.argv.includes('--all')))) {
      assert.ok(r || !check)
      const val = trial(plan)
      if (check) assert.deepEqual(r, val)
      else {
        saved.push(val)
        r = val
      }
    }
    assert.deepEqual(r.spec, plan)
    if (cut || arm === 'restore') assert.equal(run[2].input, r.input)
    if (arm === 'restore') assert.deepEqual({ ...r, spec: run[2].spec }, run[2])
    console.log(
      i,
      seed,
      arm,
      r.requested,
      r.total,
      r.tail,
      r.tally.pn.n,
      r.tally.kc.n,
      ...['MBON11', 'PPL101', 'CRE021', 'AVLP727m'].map(
        (k) => r.tally[k].n + '/' + r.tally[k].max.toFixed(4),
      ),
    )
    run.push(r)
    i++
    if (!check && !pilot) save(tmp)
  }
}
assert.equal(saved.length, i)
if (!pilot && !check) save(path)
