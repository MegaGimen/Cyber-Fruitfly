// Subgraph sensitivity under a recorded 2-s temporal profile. The first two
// controls do not receive any surface-based adjustment.
import { families, calibrate } from './transfer.mjs'
import { TimedTaste } from '../dew/train.mjs'
import profile from '../dew/bins.json' with { type: 'json' }
import { type } from '../sap/domain.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const path = new URL('../results/unified/calibre/fixed.json', import.meta.url).pathname
const check = process.argv.includes('--check')
const tmp = process.env.CYBER_SIZE_TAP ?? path + '.partial'
const pilot = process.argv.includes('--pilot')
const saved = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
function persist(out) {
  writeFileSync(out + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(out + '.tmp', out)
}
const names = [
  'LB3a',
  'LB3b',
  'LB3c',
  'GNG175',
  'GNG229',
  'GNG087',
  'GNG054',
  'GNG089',
  'GNG143',
  'GNG108',
  'GNG120',
  'GNG232',
  'GNG588',
  'MN9',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
  'MN8',
  'CEM',
]
const nodes = names.map(type)
function run(spec, model) {
  const { fluid, phase, mode, dep } = spec
  const source = fluid === 'dry' ? Array(10).fill(0) : profile[fluid]
  const p = new TimedTaste({ mode, phase, trace: source, dep, load: model.load, state: 'off' })
  const dimensions = calibrate(p.brain, model)
  const base = [0, 0],
    feet = new Float64Array(10)
  const totals = Object.fromEntries(names.map((k) => [k, 0]))
  const first = {}
  const stim = createHash('sha256'),
    post = createHash('sha256')
  let total = 0,
    late = 0,
    after = 0
  for (let t = -100; t < 2300; t += 10) {
    const on = t >= 0 && t < 2000
    p.sample(
      feet,
      on && fluid === 'sugar40' ? [40, 40] : base,
      0.5,
      {},
      on && fluid === 'corrected' ? [1, 1] : base,
    )
    if (t < 0 || fluid === 'dry') assert.equal(p.total, 0)
    if (t < 0) continue
    stim.update(Buffer.from(p.rank.buffer))
    post.update(p.spikes)
    total += p.total
    if (t >= 2000) after += p.total
    if (t >= 2200) late += p.total
    for (let k = 0; k < names.length; k++) {
      const label = names[k]
      for (const i of nodes[k]) {
        const v = p.spikes[i]
        if (v) first[label] ??= t + 10
        totals[label] += v
      }
    }
  }
  return {
    spec,
    dimensions,
    first,
    totals,
    total,
    after,
    late,
    stimulus: stim.digest('hex'),
    digest: post.digest('hex'),
  }
}
const timing = JSON.parse(readFileSync(new URL('../results/unified/dew/timeline.json', import.meta.url)))
let j = 0
for (const fluid of ['dry', 'corrected', 'sugar40'])
  for (const [mode, phase] of [
    ['current', 0],
    ['events', 0.0625],
    ['events', 0.19531],
    ['events', 0.42188],
    ['events', 0.60156],
    ['events', 0.94531],
  ]) {
    if ((fluid === 'dry' && mode === 'events') || (pilot && mode === 'events')) continue
    let reference
    for (const dep of [false, true])
      for (const model of families) {
        const spec = { mode, phase, fluid, dep, method: model.name }
        let q = saved[j]
        if (!q || (check && (process.argv.includes('--all') || phase === 0))) {
          const item = run(spec, model)
          if (check) assert.deepEqual(item, q)
          else {
            q = item
            saved.push(q)
            if (!pilot && j % 4 === 0) persist(tmp)
          }
        }
        reference ??= q
        assert.equal(q.stimulus, reference.stimulus)
        assert.deepEqual(q.spec, spec)
        if (!dep && model.name === 'unchanged' && fluid !== 'dry' && phase <= 0.0625) {
          const known = timing.rows.find(
            (x) =>
              x.spec.line === (fluid === 'sugar40' ? 'control' : 'corrected') &&
              x.spec.kind === (fluid === 'sugar40' ? 'sugar40' : 'water') &&
              x.spec.mode === mode &&
              x.spec.phase === phase &&
              x.spec.profile === 'phasic',
          )
          assert.equal(q.digest, known.digest)
          assert.equal(q.total, known.number)
          for (const [k, t] of timing.names.entries()) assert.equal(q.totals[t], known.totals[k])
        }
        console.log(
          j++,
          fluid,
          mode,
          phase,
          +dep,
          model.name,
          q.total,
          q.late,
          ...['GNG175', 'GNG229', 'GNG087', 'MN9', 'MN7'].map((y) => q.totals[y]),
        )
      }
  }
assert.equal(saved.length, j)
if (!pilot) {
  assert.equal(j, 260)
  if (!check) persist(path)
}
