import { observe, replay } from './contact_capture.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile, rename } from 'node:fs/promises'
import areas from '../results/unified/contact/sensitivity.json' with { type: 'json' }
import older from '../results/unified/contact/replay.json' with { type: 'json' }
const file = new URL('../results/unified/contact/area_replay.json', import.meta.url)
const path = process.env.CYBER_AREA_PROGRESS
const check = process.argv.includes('--check')
const plan = older.plan
const arms = [
  ['fine', 0],
  ['fine', 7],
  ['fine', 15],
  ['fine', 7, 'mAL'],
  ['fine', 7, 'F'],
  ['fine', 7, 'vAB3'],
  ['fine', 7, 'ORN_DA1'],
  ['fine', 7, 'ORN_VA1v'],
  ['fine', 7, 'LgLG1a'],
  ['fineRelative', 7],
  ['coarseRelative', 7],
  ['coarse', 7],
]
const state = check
  ? JSON.parse(await readFile(file))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(path))
    : { plan, arms, rows: [] }
assert.deepEqual(state.arms, arms)
assert.deepEqual(state.plan, plan)
for (const id of plan) {
  if (check && !['rivals', 'orchard'].includes(id)) continue
  if (!check && state.rows.some((f) => f.id === id)) continue
  for (const f of observe(id)) {
    const original = older.rows.find((r) => r.id === id && f.index === r.index)
    const prior = state.rows.find((r) => r.id === id && f.index === r.index)
    assert.deepEqual(f.contacts, original.contacts)
    const trials = []
    for (const [j, [method, mask, off]] of arms.entries()) {
      if (check && ![0, 1, 3, 4].includes(j)) {
        trials.push(prior.trials[j])
        continue
      }
      const t = replay(f, [mask, off], (n) => {
        for (const q of areas.rows) {
          assert.equal(q.id, n.graph.ids[q.index])
          n.efficacy[q.index] = q.coeff[method]
        }
      })
      trials.push(t)
    }
    assert.deepEqual(replay(f, [0]), original.trials[0])
    const row = { id, index: f.index, trials }
    if (check) assert.deepEqual(row, prior)
    else state.rows.push(row)
    console.log(
      id,
      f.index,
      ...trials.map((t) =>
        ['AN09B017f', 'mAL', 'PPN1', 'pC1_3c', 'pC1cluster', 'Tk', 'AIP', 'left', 'right']
          .map((k) => t.counts[k])
          .join('/'),
      ),
    )
  }
  if (!check && path) {
    await writeFile(path + '.part', JSON.stringify(state))
    await rename(path + '.part', path)
  }
}
assert.equal(state.rows.length, older.rows.length)
if (!check) await writeFile(file, JSON.stringify(state) + '\n')
