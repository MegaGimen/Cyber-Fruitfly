// Sensitivity panel, full MaleCNS. Compare the identical input realization
// across the four transfer models. The chosen effectors are read-only.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { assignment } from './rates.mjs'
import { excite } from './stimulus.mjs'
import wiring from '../results/unified/palate/wiring.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const g = withCompartments(graph)
const { mouth, ...groups } = wiring.groups
const cells = Object.keys(wiring.cells).map(Number)
for (const i of cells) {
  const v = wiring.cells[i]
  assert.equal(v.bodyId, g.ids[i])
  assert.equal(g.sign[i], v.sign)
  assert.equal(g.fanIn[i], v.whole)
}
const lab = [...groups.LB3b, ...groups.LB3c].filter((i) => wiring.cells[i].rootSide === 'R')
assert.equal(lab.length, 17)
const transfers = [
  [true, true],
  [true, false],
  [false, true],
  [false, false],
]
const design = []
for (let seed = 0; seed < 30; seed++) {
  const symptoms = seed < 8 ? ['both', 'local', 'up', 'lab'] : ['lab']
  for (const skin of symptoms) {
    const modes =
      skin === 'lab' ? ['randomOpto'] : ['regularCurrent', 'randomCurrent', 'regularOpto', 'randomOpto']
    for (const kind of modes)
      for (const [load, dep] of transfers) design.push({ seed, skin, kind, load, dep })
  }
}
for (const [load, dep] of transfers) design.push({ seed: 0, skin: 'none', kind: 'randomOpto', load, dep })
const where = new URL('../results/unified/palate/', import.meta.url).pathname
const out = where + 'factor.json'
const tmp = (process.env.CYBER_PALATE ?? '/tmp/cyber-palate') + '/factor.partial'
const on = process.argv.includes('--check'),
  pilot = process.argv.includes('--pilot')
const rows = on
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (file) => {
  writeFileSync(file + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(file + '.tmp', file)
}
const ref = JSON.parse(readFileSync(where + 'pulse.json')).measurements
function run(spec) {
  const { seed, skin, kind, load, dep } = spec
  const source =
    skin === 'lab'
      ? lab.map((i) => ({ i, hz: 100 }))
      : skin === 'none'
        ? []
        : assignment(seed, 'base').filter((c) => {
            const up = wiring.cells[c.i].type === 'LgAG2'
            return skin === 'both' || (skin === 'up' && up) || (skin === 'local' && !up)
          })
  const signal = excite(g, {
    source,
    groups,
    seed,
    kind,
    load,
    dep,
    duration: skin === 'lab' ? 10000 : 5000,
    tail: 3000,
  })
  return { spec, ...signal }
}
for (const [i, spec] of design.entries()) {
  if (pilot && i >= 52) break
  if (!rows[i]) {
    assert.ok(!on)
    rows.push(run(spec))
    if (!pilot && (i < 8 || i % 10 === 9)) save(tmp)
  }
  const q = rows[i]
  assert.deepEqual(q.spec, spec)
  if (on && (i < 16 || process.argv.includes('--all'))) assert.deepEqual(run(spec), q)
  assert.equal(q.hash, rows[4 * Math.floor(i / 4)].hash)
  const stat = (k) => q.stats[k].events - q.stats[k].post
  if (spec.kind === 'regularCurrent' && spec.load && spec.dep) {
    const arm = { up: 'local', local: 'up', both: 'intact' }[spec.skin]
    const baseline = ref.find(
      (x) =>
        x.params.seed === spec.seed &&
        x.params.step === 1 &&
        x.params.mode === 'base' &&
        x.params.site === 'both' &&
        x.params.cut === arm,
    )
    assert.equal(
      q.stimuli,
      baseline.input.reduce((s, v) => s + v[3], 0),
    )
    for (const k of Object.keys(groups)) {
      const count =
        baseline.count[k] - baseline.bins[k].filter(([j]) => j >= 60).reduce((s, [j, n]) => s + n, 0)
      assert.equal(stat(k), count, [i, k])
    }
  }
  console.log(
    i,
    spec.seed,
    spec.skin,
    spec.kind,
    +spec.load,
    +spec.dep,
    q.total,
    q.post,
    q.late,
    ...['AN01B004', 'DNge173', 'GNG108', 'MN9', 'GNG458', 'DNg103'].map(stat),
  )
}
if (!pilot) {
  assert.equal(rows.length, design.length)
  if (!on) save(out)
}
