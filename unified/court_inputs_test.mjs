import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { useInput } from './court_input.mjs'
import { archiveSkin, sustainedCurrent, uncouple } from './archive_skin.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile, rename } from 'node:fs/promises'
const out = new URL('../results/unified/contact/drive.json', import.meta.url)
const plan = ['rivals', 'orchard', 'trio', 'court', 'hungry', 'thirst'].flatMap((id) =>
  ['historical', 'shared', 'pn', 'potential', 'spike'].map((mode) => [id, mode]),
)
function trial(id, mode) {
  const w = new Community(setup(id))
  for (const a of w.flies) {
    uncouple(a)
    a.rival.skin.proximal = false
    sustainedCurrent(a)
  }
  if (mode === 'historical') archiveSkin(w)
  else if (mode !== 'shared') for (const a of w.flies) if (a.sex === 'M') useInput(a, mode)
  const rows = w.flies
    .filter((a) => a.sex === 'M')
    .map(() => ({ song: 0, p1: 0, max: 0, first: null, fore: 0, male: 0, hd: 0, close: 0, min: 1e6 }))
  for (let j = 0; j < 450; j++) {
    w.step()
    for (const [i, r] of rows.entries()) {
      const a = w.flies[i]
      const c = a.rival.counts
      if (a.muscle.song > 0.2) {
        r.song++
        r.first ??= w.ms
      }
      r.p1 += a.brain.P1 * 0.01
      r.max = Math.max(r.max, a.brain.P1)
      for (const pt of a.stimulus.sites) {
        if (pt.leg >= 2) continue
        r.fore++
        if (pt.hd > 0) r.hd++
        if (pt.seven > 0.5) r.male++
      }
      const dist = Math.min(
        ...w.flies.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)),
      )
      r.min = Math.min(dist, r.min)
      if (dist < 3) r.close++
    }
    assert.ok(w.maxError < 1e-5)
  }
  for (const [i, r] of rows.entries()) {
    const a = w.flies[i]
    r.food = a.stats.foodNL
    r.water = a.stats.waterNL
    r.spikes = a.rival.sum
    r.seal = w.links.find((q) => q.male === a)?.seal.first ?? null
  }
  return { id, mode, error: w.maxError, rows }
}
const path = process.env.CYBER_COURT_PROGRESS
const check = process.argv.includes('--check')
const result = check
  ? JSON.parse(await readFile(out))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(path))
    : { plan, data: [] }
assert.deepEqual(plan, result.plan)
for (const [j, [id, mode]] of plan.entries()) {
  if (check && ![0, 2, 6, 8].includes(j)) continue
  if (!check && result.data[j]) continue
  const a = trial(id, mode)
  if (check) assert.deepEqual(a, result.data[j])
  else {
    result.data.push(a)
    if (path) {
      await writeFile(path + '.next', JSON.stringify(result))
      await rename(path + '.next', path)
    }
  }
  const r = a.rows[0]
  console.log(
    id,
    mode,
    r.song,
    r.p1.toFixed(3),
    r.max.toFixed(3),
    r.fore,
    r.seal,
    r.food.toFixed(2),
    r.water.toFixed(2),
    r.spikes.VA1v_adPN,
    r.spikes.pC1cluster,
  )
}
assert.equal(result.data.length, plan.length)
if (!check) await writeFile(out, JSON.stringify(result) + '\n')
