import { stimulate, pool } from './contact_replica.mjs'
import size from '../results/unified/contact/sensitivity.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const file = new URL('../results/unified/contact/duration.json', import.meta.url)
for (const side of ['L', 'R']) {
  pool['F' + side] = ['5', '8'].flatMap((k) => pool['LgLG' + k + '_' + side])
  pool['M' + side] = ['6', '7'].flatMap((k) => pool['LgLG' + k + '_' + side])
  pool['FM' + side] = [...pool['F' + side], ...pool['M' + side]]
}
const check = process.argv.includes('--check')
const old = check ? JSON.parse(await readFile(file)) : null
const rows = []
for (const [mask, method] of [
  [0, null],
  [7, null],
  [0, 'fine'],
  [7, 'fine'],
  [7, 'fineRelative'],
  [7, 'coarseRelative'],
])
  for (const target of ['F', 'M', 'FM'])
    for (const duration of [10, 20, 40, 80, 160, 200])
      for (const side of ['L', 'R', '']) {
        const arm = { mask, method, target, duration, side }
        if (check && duration !== 40) {
          const prior = old[rows.length]
          assert.deepEqual(prior.arm, arm)
          rows.push(prior)
          continue
        }
        const q = stimulate({ target: target + side, duration, mask, strength: 25 }, (n) => {
          if (method) for (const t of size.rows) n.efficacy[t.index] = t.coeff[method]
        })
        const selected = [
          'F',
          'M',
          'AN09B017e',
          'AN09B017f',
          'AN09B017g',
          'mAL',
          'PPN1',
          'pC1_3c',
          'pC1_4a',
          'pC1_4b',
          'pC1cluster',
          'Tk',
          'AIP',
          'left',
          'right',
        ]
        const counts = Object.fromEntries(selected.map((k) => [k, q.v[k].spikes]))
        const peaks = Object.fromEntries(selected.slice(2, 11).map((k) => [k, q.v[k].peak]))
        const result = { arm, counts, peaks, motor: q.effectors }
        if (check) assert.deepEqual(result, old[rows.length])
        rows.push(result)
        if (method === 'fine' && mask === 7 && target === 'F')
          console.log(
            duration,
            side || 'two',
            ...[...selected.slice(2, 8), 'pC1cluster'].map((k) => counts[k]),
            peaks.pC1_3c,
          )
      }
assert.equal(rows.length, 324)
if (!check) await writeFile(file, JSON.stringify(rows) + '\n')
