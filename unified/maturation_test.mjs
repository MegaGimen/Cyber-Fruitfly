import { archiveSkin } from './archive_skin.mjs'
import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { hour } from './time.mjs'
import { mean } from '../motor/connect.mjs'
import { initialize, physiology } from './maturation.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const out = new URL('../results/unified/social/maturation.json', import.meta.url)
const cases = [
  [0, 4, {}],
  [0, 4, { da: 1 }],
  [0, 24, {}],
  [0, 96, {}],
  [0, 96, { jh: 1 }],
  [1, 18, {}],
  [1, 18, { noLKR: true }],
  [1, 36, {}],
  [1, 36, { noLKR: true }],
  [1, 36, { noEcR: true }],
  [1, 36, { noEcR: true, lk: 1 }],
  [1, 96, {}],
  [1, 96, { noLKR: true }],
  [1, 96, { lk: 1 }],
  [1, 96, { noDh44: true }],
]
const seeds = [
  4119, 76483, 112019, 387127, 677531, 801843, 201239, 787711, 953201, 424237, 569761, 624031, 938579,
]
function run(seed, [idx, age, arm]) {
  const s = setup('orchard')
  s.seed = seed
  s.flies[idx].age = age * hour
  // Match gonadal state within all female comparisons.
  if (idx) s.flies[idx].ripe = 0
  const w = archiveSkin(new Community(s)),
    [m, f] = w.flies
  if (arm.noDh44) initialize(w.flies[idx], arm)
  else w.flies[idx].maturation.intervention = arm
  let peak = Array(6).fill(0)
  for (let j = 0; j < 300; j++) {
    w.step()
    const v = [
      m.brain.P1,
      m.muscle.song,
      m.brain.dopamine,
      mean(f.brain.banc.pC1),
      mean(f.brain.banc.vpo),
      f.reproductive.valve.open,
    ]
    for (let k = 0; k < v.length; k++) peak[k] = Math.max(peak[k], v[k])
    assert.equal(f.reproductive.valve.open, f.brain.banc.aperture)
  }
  assert.ok(peak.every(Number.isFinite) && w.maxError < 1e-5)
  if (idx) assert.equal(f.reproductive.tract.ripe, 0)
  return {
    seed,
    sex: idx ? 'F' : 'M',
    age,
    arm,
    peak: peak.map((x) => +x.toFixed(6)),
    contact: w.links[0].seal.first,
  }
}
function verify(rows) {
  for (const row of rows) {
    const p = (i, j) => row[i].peak[j]
    assert.ok(p(0, 0) < p(2, 0) && p(2, 0) < p(3, 0) && p(1, 0) > p(0, 0))
    assert.ok(p(0, 1) < 0.2 && p(4, 2) < p(3, 2) && p(4, 1) < 0.2)
    assert.ok(p(8, 3) > p(7, 3) && p(9, 3) > p(7, 3) && p(10, 3) < p(9, 3))
    assert.ok(p(8, 5) > p(7, 5) && p(13, 5) < p(11, 5) && p(14, 3) < p(11, 3))
    assert.ok(Math.abs(p(6, 3) - p(5, 3)) < 0.02 && Math.abs(p(12, 3) - p(11, 3)) < 0.02)
  }
}
for (const sex of ['M', 'F']) {
  const a = { age: 0, sex },
    b = { age: 36 * hour, sex }
  initialize(a)
  initialize(b)
  for (let j = 0; j < 36 * 360; j++) {
    a.age += 10
    physiology(a, 10)
  }
  for (const key of ['creb', 'pyx', 'release'])
    assert.ok(Math.abs(a.maturation[key] - b.maturation[key]) < 0.01)
}
const quick = process.argv.includes('--check')
const report = quick
  ? JSON.parse(await readFile(out))
  : {
      seconds: 3,
      seeds,
      cases,
      columns: ['P1', 'song', 'DA', 'pC1', 'vpo', 'aperture'],
      rows: seeds.map((seed) => cases.map((q) => run(seed, q))),
    }
assert.deepEqual(report.cases, cases)
assert.deepEqual(report.seeds, seeds)
if (quick)
  assert.deepEqual(
    report.rows[0],
    cases.map((q) => run(seeds[0], q)),
  )
for (const [i, q] of cases.entries()) {
  const test = report.rows.slice(9).map((r) => r[i])
  console.log(
    q,
    test.filter((r) => r.contact != null).length,
    test.filter((r) => r.peak[1] > 0.2).length,
    report.rows[0][i].peak,
  )
}
verify(report.rows)
if (!quick) await writeFile(out, JSON.stringify(report, null, 2) + '\n')
