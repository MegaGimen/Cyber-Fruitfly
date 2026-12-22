import { isolated, counts } from './va_bench.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const check = process.argv.includes('--check')
const dest = new URL('../results/unified/contact/va_trials.json', import.meta.url)
const ref = new URL('va_scale.json', import.meta.url)
const old = check ? JSON.parse(await readFile(dest)) : null
const plan = [
  ...[0, 0.75, 1].flatMap((pa) => [0, 8, 18].map((cv) => [pa, cv, 4, 0])),
  ...[0.68, 0.83, 0.91].flatMap((pa) => [0, 4, 12, 25].map((cv) => [pa, cv, 4, 0])),
  ...[2, 7].flatMap((age) => [0, 12].map((cv) => [1, cv, age, 0])),
  ...[0.14, 0.72].flatMap((offset) => [0, 12].map((cv) => [0.83, cv, 4, offset])),
]
const arms = [
  'intact',
  'incoming',
  'outgoing',
  'presyn',
  'recurrent',
  'direct',
  'silence',
  'cutCVA',
  'restore',
]
const rows = []
for (const [i, [pa, cv, age, offset]] of plan.entries()) {
  if (check && ![4, 6, 15, 17].includes(i)) {
    rows.push(old.rows[i])
    continue
  }
  const data = {}
  for (const arm of arms) data[arm] = isolated(pa, cv, arm, age, offset)
  assert.deepEqual(data.intact, data.restore)
  if (!pa && !cv) assert.equal(data.intact.counts.VA1v_adPN, 0)
  rows.push(data)
  console.log(i, pa, cv, age, ...arms.map((k) => data[k].counts.VA1v_adPN), data.intact.counts.v2LN36)
}
const result = { plan, arms, counts, rows }
const calibration = { seconds: 3, cells: 8, ageDays: 4, level: 1, spikes: rows[6].intact.counts.VA1v_adPN }
if (check) {
  assert.deepEqual(result, old)
  assert.deepEqual(calibration, JSON.parse(await readFile(ref)))
} else {
  await writeFile(dest, JSON.stringify(result) + '\n')
  await writeFile(ref, JSON.stringify(calibration) + '\n')
}
