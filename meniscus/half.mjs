// Separate the neural pathway, effector, hydrostatic shape, and starting
// pose in an already observed release, with fresh reinitialization per arm.
import { assay } from './assay.mjs'
import { type } from '../sap/domain.mjs'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/meniscus/', import.meta.url).pathname
const dst = dir + 'half.json',
  tmp = process.env.CYBER_HALF ?? dst + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(dst))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const archive = dir + 'sizes.json'
const compare = existsSync(archive)
  ? JSON.parse(readFileSync(archive))
  : process.env.CYBER_RECORDED_HALF
    ? JSON.parse(readFileSync(process.env.CYBER_RECORDED_HALF))
    : []
const save = (file) => {
  writeFileSync(file + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(file + '.tmp', file)
}
const arms = [
  ['intact', {}],
  ['lip', { cuts: [['LB3b'], ['LB3c']] }],
  ['quiet9', {}, ['MN9']],
  ['foot', { cuts: [['LgAG2'], ['LgLG4']] }],
  ['water', {}, [], ['ppk28']],
  ['quiet4', {}, ['MN4a', 'MN4b']],
  ['quiet7', {}, ['MN7']],
  ['Fdg', { cuts: [['GNG588']] }],
  ['GNG232', { cuts: [['GNG232']] }],
  ['GNG241', { cuts: [['GNG241']] }],
  ['Roundup', { cuts: [['GNG108', 'MN9']] }],
  ['noModulation', { state: 'off' }],
  ['flat', {}],
  ['events', { mode: 'events' }],
  ['cut9', {}, [], ['MN9']],
  ['restore', {}],
]
let i = 0
for (const kind of ['sugar', 'water']) {
  const params = { seed: 4119, kind, distance: 3, offset: 0, yaw: 0, volume: 0.5 }
  let baseline = null
  for (const [arm, settings, silence = [], remove = []] of arms) {
    const original = JSON.parse(JSON.stringify(params))
    if (arm === 'flat') original.cut = 'flat'
    const setup = (w) => {
      const n = w.flies[0].palate.primary.brain
      for (const key of silence) for (const id of type(key)) n.silent[id] = 1
      for (const key of remove) w.cut[key] = w.dark[key] = true
    }
    let item = rows[i]
    if (
      !item ||
      (check && (process.argv.includes('--all') || arm === 'intact' || arm === 'lip' || arm === 'restore'))
    ) {
      assert.ok(!check || item)
      const q = assay(original, { settings, setup })
      if (item) assert.deepEqual(q, item.q)
      else {
        item = { arm, kind, q }
        rows.push(item)
        save(tmp)
      }
    }
    assert.equal(item.arm, arm)
    assert.equal(item.kind, kind)
    const { q } = item
    if (arm === 'intact') {
      baseline = q
      const raw = compare.find((x) => x.params.kind === kind && x.params.volume === 0.5)
      if (raw) assert.deepEqual(q, raw)
      if (check) assert.ok(raw)
    }
    if (arm === 'restore') assert.deepEqual(q, baseline)
    if (arm === 'cut9' || (kind === 'sugar' && arm === 'lip') || (kind === 'water' && arm === 'water'))
      assert.equal(q.intake, 0)
    for (const key of silence) assert.equal(q.n[key], 0)
    if (kind === 'sugar' && ['lip', 'foot', 'quiet9', 'quiet4', 'quiet7'].includes(arm))
      assert.equal(q.first.contact, baseline.first.contact)
    console.log(
      i++,
      kind,
      arm,
      q.n.MN9,
      q.n.MN4a + q.n.MN4b,
      q.account.subjects[0].drawn,
      q.intake,
      q.bad,
      q.surfaces.first.any,
    )
  }
}
assert.equal(i, rows.length)
if (!check) save(dst)
