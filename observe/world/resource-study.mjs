// Frozen generalization test. No online targeting. All geometry used in
// scores stays outside the controller. Timeouts remain in denominators.
import { createPhysical, loadRuntime } from './node.mjs'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { mealNL, pumpVolume } from '../../endocrine/hydration.mjs'
const rt = await loadRuntime(false)
const vinegar = process.argv.includes('--vinegar')
const seeds = vinegar
  ? [11003, 37491, 88637, 58963, 93751, 49877]
  : [12647, 38261, 71693, 11003, 37491, 88637]
const rows = []
const file = new URL(
  '../../results/world/' + (vinegar ? 'vinegar' : 'resource') + '-study.json',
  import.meta.url,
)
function trial(condition, seed, side, cut = 'intact') {
  const single = condition === 'water'
  const thirsty = condition !== 'hungry'
  const energy = single ? 0.58 : thirsty ? 0.85 : 0.32
  const water = thirsty ? 0.64 : 0.94
  const steps = 220
  const w = createPhysical(rt, single ? 22 : vinegar ? 24 : 23, seed, {
    cut,
    tdt: true,
    initialWater: water,
    initialEnergy: energy,
    customize(w) {
      for (const f of w.food) {
        f.x = single ? 0 : -2
        f.y = side * (f.pure ? 6 : -6)
      }
    },
  })
  const a = w.flies[0],
    d = a.thermal.fluid
  const row = {
    condition,
    seed,
    heldOut: seeds.indexOf(seed) >= 3,
    side,
    cut,
    water,
    energy,
    steps,
    firstFoot: null,
    firstLip: null,
    firstSweet: null,
    firstWater: null,
    firstFood: null,
    waterFrames: 0,
    foodFrames: 0,
    maxError: 0,
  }
  try {
    let lastFood = 0
    for (let k = 1; k <= steps; k++) {
      const before = d.pure
      w.step()
      const s = a.physical.stimulus,
        r = a.reserves
      if (s.waterFoot > 0) row.firstFoot ??= k
      if (s.waterLips.some(Boolean)) row.firstLip ??= k
      if (s.sweet > 0) row.firstSweet ??= k
      if (d.pure > before) row.firstWater ??= k
      const food = d.swallowed - d.pure
      if (food > lastFood + 1e-9) row.firstFood ??= k
      lastFood = food
      if (a.z < 0.3)
        for (const f of w.food)
          if (Math.hypot(a.x - f.x, a.y - f.y) < f.r) row[f.pure ? 'waterFrames' : 'foodFrames']++
      const draw = w.food.reduce((v, f) => v + f.initial - f.amount, 0)
      row.maxError = Math.max(
        row.maxError,
        Math.abs(draw * mealNL - a.digest.waterNL - d.swallowed),
        Math.abs((a.thermal.water - water) * 650 + d.evaporated + d.overflow + d.gut - d.swallowed),
        Math.abs(energy + d.ingestedEnergy - a.e - a.digest.stored - d.spentEnergy - d.unstoredEnergy),
        Math.abs(r.sugar + r.glycogen + r.lipid - a.e),
        Math.abs(r.proteinIn - r.proteinGut - r.amino),
        Math.abs(r.basal + r.stroke + r.walking - d.spentEnergy),
      )
      assert.ok(row.maxError < 1e-7 && d.swallowed <= a.digest.sips * pumpVolume * mealNL + 1e-7)
    }
    if (row.firstWater) assert.ok(row.firstLip && row.firstLip <= row.firstWater)
    if (row.firstFood) assert.ok(row.firstSweet && row.firstSweet <= row.firstFood)
    Object.assign(row, {
      waterNL: d.pure,
      foodNL: lastFood,
      basal: a.reserves.basal,
      walking: a.reserves.walking,
      stroke: a.reserves.stroke,
    })
    rows.push(row)
    console.log(condition, seed, side, cut, row.firstWater, row.firstFood, row.waterFrames, row.foodFrames)
  } finally {
    w.rig.dispose()
  }
}
for (const seed of seeds)
  for (const side of [-1, 1]) {
    if (vinegar) {
      trial('thirsty', seed, side, 'DM5')
      trial('hungry', seed, side, 'DTKR')
    } else {
      trial('water', seed, side)
      trial('water', seed, side, 'hygro')
    }
    trial('thirsty', seed, side)
    trial('hungry', seed, side)
    if (!vinegar) trial('hungry', seed, side, 'isnBiT')
    await writeFile(file, JSON.stringify({ dt: 0.01, whole: false, tdt: true, rows }, null, 2) + '\n')
  }
