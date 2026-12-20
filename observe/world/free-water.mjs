// Free movement throughout. No BodyLog (bounded memory), no actions,
// hydration clamp, state reset or replacement of missed drinks.
import { createPhysical, loadRuntime } from './node.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { mealNL, pumpVolume } from '../../endocrine/hydration.mjs'
const rt = await loadRuntime(false)
const seed = +process.argv[2] || 80509
const seconds = 300
const w = createPhysical(rt, 22, seed, { tdt: true }),
  a = w.flies[0],
  h = a.thermal,
  d = h.fluid,
  f = w.food[0]
const result = {
  oralStep: 0.0005,
  seed,
  scene: 22,
  tdt: true,
  whole: false,
  dt: 0.01,
  seconds,
  initial: h.water,
  firstFoot: null,
  firstLip: null,
  firstDrink: null,
  lastDrink: null,
  series: [],
}
const path = new URL('../../results/world/free-water-' + seed + '.json', import.meta.url)
try {
  for (let k = 1; k <= seconds * 100; k++) {
    const before = f.amount
    w.step()
    const s = a.physical.stimulus
    if (s.waterFoot > 0) result.firstFoot ??= k
    if (s.waterLips.some(Boolean)) result.firstLip ??= k
    if (a.intake > 0) {
      result.firstDrink ??= k
      result.lastDrink = k
    }
    if (before > f.amount) assert.ok(s.waterLips.some(Boolean))
    assert.ok(
      Math.abs((h.water - result.initial) * 650 + d.evaporated + d.overflow + d.gut - d.swallowed) < 1e-6,
    )
    assert.ok(Math.abs((f.initial - f.amount) * mealNL - a.digest.waterNL - d.swallowed) < 1e-6)
    assert.ok(Math.abs(0.58 - a.e - d.spentEnergy) < 1e-7)
    assert.ok(d.swallowed <= a.digest.sips * mealNL * pumpVolume + 1e-7)
    if (k % 100 === 0) {
      const row = {
        t: k / 100,
        x: a.x,
        y: a.y,
        z: a.z,
        sips: a.digest.sips,
        nL: d.pure,
        absorbed: d.absorbed,
        water: h.water,
        crop: a.digest.crop,
        energy: a.e,
        remaining: f.amount,
      }
      result.series.push(row)
      if (k % 1000 === 0 || k === 200) console.log(JSON.stringify(row))
      if (k % 1000 === 0) await writeFile(path, JSON.stringify(result) + '\n')
    }
  }
} finally {
  w.rig.dispose()
}
