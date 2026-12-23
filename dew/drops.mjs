// The exposure clock runs only while a physical side remains wet.
import { assay } from '../meniscus/assay.mjs'
import { TimedTaste, meanRate, phases } from './train.mjs'
import signals from './bins.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/dew/', import.meta.url).pathname
const dest = dir + 'contact.json',
  tmp = process.env.CYBER_DEW_CONTACT ?? dest + '.partial'
const check = process.argv.includes('--check'),
  tiny = process.argv.includes('--pilot')
const saved = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
function save(path) {
  writeFileSync(path + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(path + '.tmp', path)
}
const inputs = [
  ['water', 0.5, 'corrected'],
  ['water', 0.6, 'corrected'],
  ['water', 1, 'corrected'],
  ['water', 0.6, 'water'],
  ['sugar', 0.5, 'sugar40'],
]
let j = 0
for (const [kind, volume, source] of inputs) {
  const params = {
    kind,
    volume,
    seed: 4119,
    distance: 3,
    yaw: 0,
    offset: 0,
    ...(kind === 'sugar' ? { sucroseMM: 40 } : {}),
  }
  if (tiny && !(volume === 0.6 && source === 'corrected')) continue
  let pre
  for (const mode of ['current', 'events'])
    for (const phase of phases(mode)) {
      if (tiny && phase > 0.125) continue
      for (const profile of ['phasic', 'steady']) {
        const plan = { kind, volume, source, mode, phase, profile }
        const trace = profile === 'phasic' ? signals[source] : meanRate(signals[source])
        const settings = { receptors: TimedTaste, state: 'off', mode, phase, trace }
        let item = saved[j]
        if (!item || (check && (process.argv.includes('--all') || !phase))) {
          const epochs = [[], []]
          const dose = [0, 0]
          const observer = (w) => {
            const a = w.flies[0],
              p = a.palate.primary
            if (kind === 'sugar') assert.equal(w.food[0].sucroseMM, 40)
            for (let h = 0; h < 2; h++) {
              const b = p.bin[h],
                q = a.jaw.last
              assert.equal(b >= 0, q?.hit[h] === 0)
              assert.equal(p.freq[h], b < 0 ? 0 : trace[b])
              if (b < 0) continue
              const active = epochs[h]
              if (p.eventClock[h] === 1) active.push([w.ms, w.ms])
              else {
                assert.equal(active.at(-1)[1], w.ms - 10)
                active.at(-1)[1] = w.ms
              }
              dose[h] += p.freq[h] * 0.01
            }
            assert.ok(a.brain.water.input.every((x) => !x))
            assert.equal(a.palate.waterTone, 0)
          }
          const q = assay(params, { settings, observer, steps: tiny ? 80 : 450 })
          if (!q.first.contact) {
            assert.ok(dose.every((x) => !x))
            assert.equal(q.intake, 0)
          }
          const current = { plan, q, epochs, dose }
          if (check) assert.deepEqual(current, item)
          else {
            saved.push(current)
            item = current
            if (!tiny) save(tmp)
          }
        }
        assert.deepEqual(item.plan, plan)
        const q = item.q
        pre ??= q
        assert.equal(q.first.contact, pre.first.contact)
        console.log(
          j++,
          kind,
          volume,
          source,
          mode,
          phase,
          profile,
          q.first.contact,
          q.n.LB3a,
          q.n.LB3b + q.n.LB3c,
          q.n.MN9,
          q.n.MN7,
          q.first.draw,
          q.intake,
          q.surfaces.frames.any ?? 0,
        )
      }
    }
}
assert.equal(j, saved.length)
if (!check && !tiny) save(dest)
