import './native_node.mjs'
// Matched sensory perturbations to isolate the drinking regression.
// No target, heading, end state or action enters the intact simulation.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = new URL('../results/unified/social/', import.meta.url)
const source = JSON.parse(await readFile(new URL('competition.json', dir))).rows.filter(
  (r) => r.id === 'thirst',
)
const out = new URL('thirst.json', dir)
function run(row, arm) {
  const cfg = setup(row.id)
  const w = new Community({ ...cfg, seed: row.seed })
  if (arm !== 'intact') w.cut[arm] = true
  const [m] = w.flies
  let approach = Infinity,
    foot = 0,
    lip = 0,
    pump = 0
  const water = cfg.food.find((q) => q.water)
  while (w.ms < 12000) {
    w.step()
    approach = Math.min(approach, Math.hypot(m.x - water.x, m.y - water.y, m.z) - water.r)
    const s = m.stimulus
    if (s.waterFoot > 0) foot++
    if (Math.max(...s.waterLips) > 0) {
      lip++
      if (m.brain.mouth.pump > 0.2) pump++
    }
    assert.ok(w.maxError < 1e-5)
  }
  const waterNL = m.stats.waterNL
  if (arm === 'intact') assert.equal(waterNL, row.history[12].flies[0].waterNL)
  return { seed: row.seed, arm, approach, foot, lip, pump, waterNL, first: w.links[0].seal.first }
}
const check = process.argv.includes('--check')
const all = check
  ? JSON.parse(await readFile(out))
  : source.flatMap((row) => ['intact', 'P1', 'track'].map((arm) => run(row, arm)))
for (const r of all)
  console.log(
    r.seed,
    r.arm,
    r.approach.toFixed(2),
    r.foot,
    r.lip,
    r.pump,
    r.waterNL.toFixed(2),
    r.first?.toFixed(2),
  )
if (!check) await writeFile(out, JSON.stringify(all, null, 2) + '\n')
