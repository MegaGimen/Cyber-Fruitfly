import { TimedTaste, meanRate, phases } from './train.mjs'
import { type } from '../sap/domain.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import data from '../results/unified/dew/kinetics.json' with { type: 'json' }
import corrected from './bins.json' with { type: 'json' }
const path = new URL('../results/unified/dew/timeline.json', import.meta.url)
const check = process.argv.includes('--check')
const clipped = process.argv.includes('--pilot')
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
  'GNG232',
  'GNG588',
  'MN9',
  'MN4a',
  'MN4b',
  'MN7',
]
const groups = names.map(type)
function collected(spec, series) {
  const { kind, profile, mode, phase } = spec
  const trace = profile === 'phasic' ? series : meanRate(series)
  const system = new TimedTaste({ state: 'off', phase, mode, trace })
  const feet = new Float64Array(10),
    lip = [0, 0],
    liquid = [0, 0]
  const target = kind === 'water' ? 'LB3a' : 'sweet'
  const hash = createHash('sha256')
  const requested = Array(10).fill(0)
  const first = {},
    totals = Array(names.length).fill(0),
    bins = Array.from({ length: 11 }, () => [...totals])
  let number = 0
  for (let t = -100; t < 2300; t += 10) {
    const on = t >= 0 && t < 2000
    lip.fill(on && target === 'sweet' ? 40 : 0)
    liquid.fill(+(on && target === 'LB3a'))
    system.sample(feet, lip, 0.5, {}, liquid)
    const j = Math.min(10, Math.floor(t / 200))
    if (on) {
      assert.equal(j, system.bin[0])
      const demand = system.rank.reduce((s, f) => s + f) * 0.01
      assert.ok(Math.abs(demand - 0.01 * trace[j] * (target === 'LB3a' ? 17 : 34)) < 1e-6)
      requested[j] += demand
    } else assert.ok(system.rank.every((x) => !x))
    if (t < 0) {
      assert.equal(system.total, 0)
      continue
    }
    number += system.total
    hash.update(system.spikes)
    for (let k = 0; k < groups.length; k++) {
      for (const i of groups[k]) {
        const n = system.spikes[i]
        totals[k] += n
        bins[j][k] += n
        if (n) first[names[k]] ??= t + 10
      }
    }
  }
  return {
    spec,
    requested: requested.map((x) => +x.toFixed(7)),
    number,
    first,
    totals,
    bins,
    digest: hash.digest('hex'),
  }
}
const rows = []
for (const [kind, { series }] of Object.entries(data.panels)) {
  for (const [line, freq] of Object.entries({
    ...series,
    ...(kind === 'water' ? { corrected: corrected.corrected } : {}),
  })) {
    if (clipped && !['corrected', 'control'].includes(line)) continue
    for (const mode of ['current', 'events'])
      for (const phase of phases(mode)) {
        const pair = ['phasic', 'steady'].map((profile) =>
          collected({ kind, line, mode, phase, profile }, freq),
        )
        const n = pair.map((q) => q.requested.reduce((s, v) => s + v, 0))
        assert.ok(Math.abs(n[0] - n[1]) < 0.0001)
        rows.push(...pair)
        console.log(
          rows.length,
          kind,
          line,
          mode,
          phase,
          ...pair.map((q) =>
            ['LB3a', 'GNG175', 'GNG229', 'MN9', 'MN7'].map((k) => q.totals[names.indexOf(k)]).join('/'),
          ),
        )
      }
  }
}
if (!clipped) {
  assert.equal(rows.length, 130)
  const txt = JSON.stringify({ names, rows }) + '\n'
  if (check) assert.equal(txt, readFileSync(path, 'utf8'))
  else writeFileSync(path, txt)
}
