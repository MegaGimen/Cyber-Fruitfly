import { excite } from './stimulus.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { g, groups, cache } from './graph630.mjs'
const brief = process.argv.includes('--brief'),
  check = process.argv.includes('--check')
const file = new URL('../results/unified/palate/positive.json', import.meta.url).pathname
const design = []
for (let j = 0; j < 30; j++) design.push([j, false, false, 100])
for (const j of [0, 1])
  for (const [load, dep] of [
    [true, false],
    [false, true],
    [true, true],
  ])
    design.push([j, load, dep, 100])
design.push([0, false, false, 0])
const items = check ? JSON.parse(readFileSync(file)) : []
for (const [i, [seed, load, dep, hz]] of design.entries()) {
  if (brief && i === 1) break
  const spec = { seed, load, dep, hz }
  if (!check || process.argv.includes('--all') || !i || !hz) {
    const row = excite(g, {
      source: hz ? groups.sugar.map((i) => ({ i, hz })) : [],
      groups,
      seed,
      kind: 'randomOpto',
      duration: 10000,
      load,
      dep,
      precise: true,
      save: !i,
    })
    if (!i) {
      const { input, emitted } = row
      writeFileSync(cache + '/spikes630.json', JSON.stringify({ input, emitted }) + '\n')
      delete row.input
      delete row.emitted
    }
    if (check) assert.deepEqual({ spec, ...row }, items[i])
    else items.push({ spec, ...row })
  }
  assert.deepEqual(items[i].spec, spec)
  const v = items[i]
  console.log(i, seed, load, dep, v.stimuli, v.total, v.stats.sugar.events, v.stats.MN9.events, v.visits)
  if (!brief && !check) writeFileSync(cache + '/positive.partial', JSON.stringify(items) + '\n')
}
if (!brief) {
  assert.equal(items.length, design.length)
  if (!check) {
    writeFileSync(file + '.tmp', JSON.stringify(items) + '\n')
    renameSync(file + '.tmp', file)
  }
}
