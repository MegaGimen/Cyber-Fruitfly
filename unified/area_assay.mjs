// Measured cholinergic unitary EPSP / membrane area vs the earlier
// input-count attenuation. All tests here are offline and preregistered.
import { stimulate, real } from './contact_replica.mjs'
import areas from '../results/unified/contact/sensitivity.json' with { type: 'json' }
import history from '../results/unified/contact/stimulation.json' with { type: 'json' }
import { NerveCord } from '../observe/world/cns.mjs'
import assert from 'node:assert/strict'
import { writeFile, readFile } from 'node:fs/promises'
const dest = new URL('../results/unified/contact/area_trials.json', import.meta.url)
const methods = ['original', 'coarse', 'fine', 'coarseRelative', 'fineRelative']
const targets = ['F', 'M', 'Fall', 'Mall', 'both', 'vAB3ef', 'vAB3', 'PPN1', 'LgLG1a', 'LgLG1b']
const special = new Set(['PPN1', 'F', 'M', 'vAB3', 'vAB3ef'])
const rc = areas.rows
assert.equal(rc.length, 283)
assert.equal(new Set(rc.map((q) => q.index)).size, rc.length)
for (const row of rc) assert.equal(real.ids[row.index], row.id)
// Reconstruct the actual subthreshold kernel for one contact and compare
// its time of peak and amplitude to what is used in the conversion.
const n = new NerveCord(real, 0.275, 2000, 0.15)
n.clock = 1
const unit = []
for (const q of rc) {
  n.last[q.index] = 0
  n.g[q.index] = 0.275
  n.activate(q.index)
}
for (let k = 0; k < 500; k++) {
  n.advance(1)
  unit.push(n.voltage(rc[0].index) + 52)
}
assert.ok(Math.abs(Math.max(...unit) / 0.275 - areas.peak) < 1e-6)
const controls = {}
for (const [i, r] of history.plan.entries())
  if ([0, 15].includes(r.mask)) controls[JSON.stringify(r)] = history.rows[i]
const scenarios = []
for (const k of methods)
  for (const strength of [10, 16, 25, 35])
    for (const mask of [0, 15]) {
      for (const target of targets) {
        const offTargets = ['vAB3ef', 'vAB3', 'F', 'M'].includes(target) ? [null, 'mAL'] : [null]
        for (const off of offTargets) scenarios.push({ k, strength, target, mask, off })
      }
    }
const check = process.argv.includes('--check')
const saved = check ? JSON.parse(await readFile(dest)) : null
const data = {
  kernelPeak: areas.peak,
  peakAtMS: unit.indexOf(Math.max(...unit)) * 0.1 + 0.1,
  scenarios,
  rows: [],
}
for (const [j, setting] of scenarios.entries()) {
  const { k, strength, target, mask, off } = setting
  const key = JSON.stringify({ target, strength, mask, off })
  if (check && (strength !== 25 || !special.has(target))) {
    data.rows.push(saved.rows[j])
    continue
  }
  const r = stimulate(
    setting,
    k === 'original'
      ? null
      : (n) => {
          for (const q of rc) n.efficacy[q.index] = q.coeff[k]
        },
  )
  if (k === 'original') assert.deepEqual(r, controls[key])
  const a = r.v
  const record = {
    all: r.all,
    motor: r.effectors,
    counts: Object.fromEntries(Object.keys(a).map((t) => [t, a[t].spikes])),
    peak: Object.fromEntries(
      ['pC1_3c', 'pC1_1a', 'PPN1', 'pC1cluster', 'AN09B017f', 'mAL', 'Tk', 'AIP']
        .filter((t) => t in a)
        .map((t) => [t, [a[t].min, a[t].peak]]),
    ),
    subtypes: r.subtypes,
  }
  if (check) assert.deepEqual(record, saved.rows[j])
  data.rows.push(record)
  if (strength === 25 && mask === 15 && special.has(target))
    console.log(
      k,
      target,
      off,
      [
        'AN09B017e',
        'AN09B017f',
        'AN09B017g',
        'PPN1',
        'mAL',
        'pC1_3c',
        'pC1cluster',
        'Tk',
        'AIP',
        'left',
        'right',
      ]
        .map((name) => record.counts[name])
        .join('/'),
    )
}
if (check) assert.deepEqual(saved, data)
else await writeFile(dest, JSON.stringify(data) + '\n')
