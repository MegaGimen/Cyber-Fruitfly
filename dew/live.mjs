import { assay } from '../meniscus/assay.mjs'
import { JointAfferents } from './receptor.mjs'
import { water, type } from '../sap/domain.mjs'
import hz from './hz.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/', import.meta.url).pathname
const name = dir + 'dew/body.json'
const track = process.env.CYBER_DROP_WATER ?? name + '.partial'
const check = process.argv.includes('--check')
const saved = check
  ? JSON.parse(readFileSync(name))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(track))
    : []
const sizes = JSON.parse(readFileSync(dir + 'meniscus/sizes.json'))
const write = (p) => {
  writeFileSync(p + '.new', JSON.stringify(saved) + '\n')
  renameSync(p + '.new', p)
}
const cases = [
  ['water', 0.5],
  ['water', 0.6],
  ['water', 1],
  ['sugar', 0.5],
]
const limits = process.argv.includes('--pilot')
const configs = [
  ['continuous', {}],
  ['Cameron', { waterHz: hz.Cameron.wild }],
  ['Chen', { waterHz: hz.Chen.wild }],
  ['CameronEvents', { mode: 'events', waterHz: hz.Cameron.wild }],
  ['ChenEvents', { mode: 'events', waterHz: hz.Chen.wild }],
  ['noSignal', { waterHz: 0 }],
  ['UsneaFeedback', { waterHz: hz.Chen.wild, cuts: [['GNG175', 'LB3a']] }],
  ['disconnect', { waterHz: hz.Chen.wild, cuts: [['LB3a']] }],
  ['restore', { waterHz: hz.Chen.wild }],
]
let j = 0
for (const [kind, volume] of cases) {
  if (limits && volume !== 0.6) continue
  let start, intact
  for (const [arm, options] of configs) {
    const settings = arm === 'continuous' ? {} : { ...options, receptors: JointAfferents }
    const params = { seed: 4119, distance: 3, kind, volume, offset: 0, yaw: 0 }
    let entry = saved[j]
    if (!entry || (check && (process.argv.includes('--all') || (kind === 'water' && volume === 0.6)))) {
      const t = { active: 0, spikes: 0, mn9: 0, feedback: [0, 0], first: {}, injected: 0 }
      const observer = (w) => {
        const [a] = w.flies,
          d = a.palate.primary
        if (!d.drivesWater) return
        assert.ok(a.brain.water.input.every((v) => !v))
        assert.equal(a.palate.waterTone, 0)
        let amount = 0
        for (let k = 0; k < water.length; k++) {
          const v = d.rank[d.base + k]
          assert.ok(!v || a.stimulus.waterLips.some(Boolean))
          amount += v
        }
        t.injected += amount * 0.01
        if (amount > 0) {
          t.first.sensor ??= w.ms
          t.active++
        }
        t.spikes += d.counts.LB3a
        t.mn9 += d.counts.MN9
        const n = d.brain
        for (let k = 0; k < 2; k++) {
          const src = k === 0 ? type('GNG175') : type('GNG229')
          for (const a of src) t.feedback[k] += n.spikes[a]
        }
      }
      const q = assay(params, { settings, observer })
      if (arm === 'continuous')
        assert.deepEqual(
          q,
          sizes.find((v) => v.params.kind === kind && v.params.volume === volume),
        )
      else {
        assert.equal(t.spikes, q.n.LB3a)
        assert.equal(t.mn9, q.n.MN9)
        if (!options.waterHz || kind === 'sugar') assert.equal(t.injected, 0)
      }
      const value = { arm, kind, volume, t, q }
      if (check) assert.deepEqual(value, entry)
      else {
        entry = value
        saved.push(value)
        if (!limits) write(track)
      }
    }
    assert.deepEqual([entry.arm, entry.kind, entry.volume], [arm, kind, volume])
    const { q, t } = entry
    if (arm === 'continuous') start = q
    if (arm === 'Chen') intact = entry
    if (arm === 'restore') assert.deepEqual({ ...entry, arm: 'Chen' }, intact)
    if (kind === 'sugar' && options.mode !== 'events') assert.equal(q.digest, start.digest)
    if (kind === 'water') assert.equal(q.first.contact, start.first.contact)
    console.log(
      j++,
      kind,
      volume,
      arm,
      q.first.contact,
      t.spikes,
      ...t.feedback,
      q.n.MN9,
      q.first.draw,
      q.first.swallow,
      q.account.subjects[0].drawn,
      q.intake,
      q.surfaces.first.any,
    )
  }
}
assert.equal(j, saved.length)
if (!limits && !check) write(name)
