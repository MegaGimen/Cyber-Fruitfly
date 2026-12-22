import { groups } from './rivals.mjs'
import { graph } from './native_node.mjs'
import { collect, replay, samples, monitored, legs } from './tarsal_replica.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/identity/tarsal.json', import.meta.url)
const check = process.argv.includes('--check')
const rows = []
// Isolated peripheral challenges. No interneuron receives current here.
const bench = []
for (const [stamp, names] of [
  ['oneLeg', ['LgAG1_1R']],
  ['bothLegs', ['LgAG1_1R', 'LgAG1_1L']],
  ['allLegs', legs.map((k) => 'LgAG1_' + k)],
  ['LgLG1a', ['LgLG1a_1R', 'LgLG1a_1L']],
  ['LgLG1b', ['LgLG1b_1R', 'LgLG1b_1L']],
  ['coactivation', ['LgLG1a_1R', 'LgLG1a_1L', 'LgAG1_1R', 'LgAG1_1L']],
]) {
  const cells = names.flatMap((k) => groups[k])
  assert.ok(cells.every((i) => graph.sensory[i] && !graph.motor[i]))
  for (const gain of [10, 16, 25, 35]) {
    const frames = Array.from({ length: 30 }, (_, i) => [cells, cells.map(() => (i < 20 ? gain : 0))])
    const entry = { stamp, gain, trials: [] }
    for (const arm of ['intact', 'ascending', 'gaba']) {
      const r = replay(arm, { frames })
      const { trace, ...x } = r
      entry.trials.push({
        ...x,
        peakAN: Math.max(...trace.map((v) => v[4])),
        minPPN1: Math.min(...trace.map((v) => v[7])),
      })
    }
    bench.push(entry)
  }
}
for (const [name, seed, d, theta] of samples) {
  const records = collect([seed, d, theta], name)
  for (const [index, r] of records.entries()) {
    const intact = replay('intact', r)
    for (const key of monitored) assert.equal(intact.counts[key], r.sum[key], key)
    if (intact.first.LgAG1 != null) assert.ok(intact.first.LgAG1 >= r.contacts[0][0] - 10)
    const results = [intact, ...['no7T', 'ascending', 'gaba'].map((arm) => replay(arm, r))]
    assert.deepEqual(replay('intact', r), intact)
    rows.push({ name, seed, index, contacts: r.contacts, results })
    console.log(
      seed,
      index,
      r.contacts.length,
      results.map((x) => [x.counts.LgAG1, x.counts.AN05B023a, x.counts.AN05B102a].join('/')).join(' '),
    )
  }
  if (check) break
}
const result = {
  samples,
  columns: ['LgAG1', 'AN05B023a', 'AN05B102a', 'motor', 'peakAN', 'minAN', 'peakPPN1', 'minPPN1'],
  bench,
  rows,
}
if (check) {
  const old = JSON.parse(await readFile(file))
  assert.equal(old.rows.length, 2 * samples.length)
  assert.deepEqual({ ...old, rows: old.rows.slice(0, 2) }, result)
} else await writeFile(file, JSON.stringify(result) + '\n')
