// Record emitted spike counts without changing their downstream action.
// Independent snapshots and projection replay must reproduce the observation room.
import { graph } from './native_node.mjs'
import { withCompartments } from './arbors.mjs'
import { LensRoom } from '../radial/active.mjs'
import { release } from '../radial/scenes.mjs'
import { collect, checkContacts, Axons, SharedInput } from './song_current.mjs'
import ext from '../endocrine/extra.json' with { type: 'json' }
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const directory = new URL('../results/unified/', import.meta.url).pathname
const planned = [
  'scentMM',
  'scentBare',
  'scentMF',
  'scentAdded',
  'orchard',
  'hungry',
  'thirst',
  'court',
  'rivals',
  'contactA',
  'contactB',
  'contactC',
  'contactD',
]
const origin = JSON.parse(readFileSync(directory + 'radial/room.json'))
const path = directory + 'central/sources.json',
  tmp = process.env.CYBER_CENTRAL ?? path + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
checkContacts(withCompartments(graph))
function expected(pC) {
  const scale = [38, 466]
  const project = (x, k) =>
    ext.male.social[k].w.map(
      (row) => 1.75 * Math.tanh((0.65 * row.reduce((b, w, i) => b + w * x[i], 0)) / scale[k]),
    )
  const u = project(project(pC, 0), 1)
  return (u[0] + u[1]) * 0.5
}
const round = (x) => +x.toFixed(8) + 0
function run(key) {
  const w = new LensRoom(release(key)),
    match = origin.find((t) => t.id === key)
  const actors = []
  for (const [j, a] of w.flies.entries())
    if (a.sex === 'M') {
      const b = a.brain
      const prior = b.chemistry.bind(b)
      const src = new Axons(),
        gate = new SharedInput(),
        signals = []
      b.chemistry = (...args) => {
        const d = prior(...args)
        const n = a.rival.core
        const x = collect(n)
        src.step(x)
        gate.read(src, { base: true })
        assert.ok(Math.abs(b.chem - gate.chem) < 1e-12)
        assert.ok(Math.abs(expected(d.pC) - gate.output) < 1e-12)
        for (let k = 0; k < 11; k++) assert.ok(Math.abs(d.pC[k] - gate.activity[k]) < 1e-12)
        signals.push([x, round(b.chem), round(gate.output)])
        return d
      }
      actors.push({ j, a, signals })
    }
  for (let j = 1; j <= 450; j++) {
    w.step()
    for (const { a, signals } of actors) {
      assert.equal(signals.length, j)
      signals.at(-1).push(round(a.brain.P1), round(a.muscle.song), a.stimulus.sites.length)
    }
    if (j % 50 === 0) {
      const t = match.poses.find((t) => t[0] === w.ms)
      for (const [i, a] of w.flies.entries())
        assert.deepEqual(
          [
            a.x,
            a.y,
            a.z,
            a.yaw,
            a.stats.foodNL,
            a.stats.waterNL,
            a.thorax.air.total,
            a.rival.sum.VA1v_adPN ?? 0,
            a.rival.sum.pC1cluster ?? 0,
          ].map(round),
          t[i + 1].slice(0, 9),
        )
    }
  }
  return { key, actors: actors.map(({ j, a, signals }) => ({ j, signals, counts: a.rival.sum })) }
}
function save(dst) {
  writeFileSync(dst + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(dst + '.tmp', dst)
}
for (const [i, k] of planned.entries()) {
  if (!rows[i]) {
    assert.ok(!check)
    rows.push(run(k))
    save(tmp)
  }
  assert.equal(rows[i].key, k)
  if (check && (i === 0 || i === 2 || process.argv.includes('--all'))) assert.deepEqual(run(k), rows[i])
  for (const q of rows[i].actors) {
    let hits = 0
    for (const t of q.signals) hits += t[0].length / 2
    console.log(k, q.j, q.signals.length, hits, q.counts.pC1cluster)
  }
}
assert.equal(rows.length, planned.length)
if (!check) save(path)
