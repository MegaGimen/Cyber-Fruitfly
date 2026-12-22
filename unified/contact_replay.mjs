import { observe, replay } from './contact_capture.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile, rename } from 'node:fs/promises'
const dest = new URL('../results/unified/contact/replay.json', import.meta.url)
const arms = [
  [0],
  [0, 'LgLG1a'],
  [0, 'LgLG1b'],
  [0, 'M+F'],
  [0, 'ORN_VA1v'],
  [0, 'ORN_DA1'],
  [7],
  [7, 'mAL'],
  [7, 'vAB3'],
  [15],
  [15, 'LgLG1a'],
  [15, 'LgLG1b'],
  [15, 'mAL'],
  [15, 'ORN_DA1'],
  [0, '', Infinity],
  [7, '', Infinity],
  [7, '', 2000, 0],
]
const plan = [
  'orchard',
  'rivals',
  'contactA',
  'contactB',
  'contactC',
  'contactD',
  'court',
  'thirst',
  'hungry',
  'trio',
]
const partial = process.env.CYBER_CONTACT_PROGRESS
const check = process.argv.includes('--check')
const result = check
  ? JSON.parse(await readFile(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(partial))
    : { arms: JSON.parse(JSON.stringify(arms)), plan, rows: [] }
assert.deepEqual(plan, result.plan)
assert.deepEqual(JSON.parse(JSON.stringify(arms)), result.arms)
for (const id of plan) {
  if (check && !['orchard', 'rivals'].includes(id)) continue
  if (!check && result.rows.some((q) => q.id === id)) continue
  const observations = observe(id)
  for (const r of observations) {
    const prior = result.rows.find((q) => q.id === r.id && q.index === r.index)
    const trials = []
    for (const [j, arm] of arms.entries()) {
      if (check && ![0, 4, 6, 9].includes(j)) {
        trials.push(prior.trials[j])
        continue
      }
      const row = replay(r, arm)
      if (j === 0)
        for (const [k, v] of Object.entries(row.counts)) {
          const name = k === 'PPN1' ? 'AN05B102a' : k
          if (name in r.counts) assert.equal(r.counts[name], v, k)
        }
      trials.push(row)
    }
    assert.deepEqual(replay(r, [0]), trials[0])
    const record = { id, index: r.index, contacts: r.contacts, trials }
    if (check) assert.deepEqual(record, prior)
    else result.rows.push(record)
    console.log(
      id,
      r.index,
      r.contacts.length,
      ...[0, 6, 7, 9, 14, 15, 16].map((j) =>
        ['PPN1', 'AN09B017f', 'mAL', 'pC1cluster', 'Tk', 'AIP', 'left', 'right']
          .map((k) => trials[j].counts[k])
          .join('/'),
      ),
    )
  }
  if (!check && partial) {
    await writeFile(partial + '.tmp', JSON.stringify(result))
    await rename(partial + '.tmp', partial)
  }
}
assert.equal(result.rows.length, 16)
if (!check) await writeFile(dest, JSON.stringify(result) + '\n')
