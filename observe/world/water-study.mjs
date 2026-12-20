// Predefined endpoint: spontaneous liquid transfer in the contact assay.
// Distal trials count separately. No actions, sensory replay or rescue.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { loadRuntime, createPhysical } from './node.mjs'
import { mealNL, osmo } from '../../endocrine/hydration.mjs'
const runtime = await loadRuntime(process.argv.includes('--whole'))
const rows = []
function trial(seed, x, cut = 'intact', initialWater = 0.64, steps = 80, energy = 0.58) {
  const w = createPhysical(runtime, 4, seed, {
    tdt: true,
    cut,
    initialEnergy: energy,
    initialWater,
    customize(w) {
      w.addWater(x, 0)
    },
  })
  try {
    const a = w.flies[0],
      h = a.thermal,
      d = h.fluid
    const r = {
      seed,
      x,
      cut,
      initialWater,
      steps,
      energy,
      foot: 0,
      lips: 0,
      first: null,
      maxMN: 0,
      maxISN: 0,
      maxBiT: 0,
      maxHalt: 0,
      sample: [],
    }
    for (let k = 1; k <= steps; k++) {
      const last = w.food[0].amount
      w.step()
      const s = a.physical.stimulus
      r.maxHalt = Math.max(r.maxHalt, a.brain.halt)
      if (k % 10 === 0) r.sample.push([k, d.pure, a.digest.pureNL, a.digest.sips, a.brain.halt])
      r.foot += +(s.waterFoot > 0)
      r.lips += +s.waterLips.some(Boolean)
      r.maxMN = Math.max(r.maxMN, a.brain.mn)
      r.maxISN = Math.max(r.maxISN, a.endocrine.isn[0])
      r.maxBiT = Math.max(r.maxBiT, s.biT)
      assert.ok(
        Math.abs(energy + d.ingestedEnergy - a.digest.stored - a.e - d.unstoredEnergy - d.spentEnergy) < 1e-9,
      )
      if (d.pure > 0) r.first ??= k
      if (last > w.food[0].amount) assert.ok(s.waterLips.some(Boolean))
      assert.equal(
        s.left + s.right + a.gut + a.digest.stored + a.digest.foregut + a.protein + a.brain.gustatory,
        0,
      )
      assert.ok(
        Math.abs((w.food[0].initial - w.food[0].amount) * mealNL - a.digest.waterNL - d.swallowed) < 1e-8,
      )
      assert.ok(
        Math.abs(
          (h.water - initialWater) * h.waterCapacity * 1000 + d.evaporated + d.overflow + d.gut - d.swallowed,
        ) < 1e-8,
      )
    }
    Object.assign(r, {
      sips: a.digest.sips,
      drankNL: d.pure,
      absorbedNL: d.absorbed,
      lossNL: d.evaporated,
      endWater: h.water,
      delta: osmo(h),
      endEnergy: a.e,
    })
    rows.push(r)
    console.log(seed, x, cut, initialWater, r.foot, r.lips, r.sips, r.drankNL, r.maxMN)
  } finally {
    w.rig.dispose()
  }
}
for (const cut of ['intact', 'ppk28', 'waterRelay', 'tarsus', 'MN11', 'MN9', 'perBrake', 'ISN', 'Nan', 'BiT'])
  trial(495, -11, cut)
trial(495, -11, 'intact', 0.94)
trial(495, -11, 'intact', 0.64, 80, 1)
for (const seed of [51421, 70819, 21941]) {
  trial(seed, -11)
  trial(seed, -11, 'intact', 0.94)
  trial(seed, 0, 'intact', 0.64, 200)
  trial(seed, 0, 'hygroOpponent', 0.64, 200)
}
const whole = !!runtime.graph
await writeFile(
  new URL('../../results/world/water' + (whole ? '-whole' : '') + '.json', import.meta.url),
  JSON.stringify({ whole, dt: 0.01, rows }, null, 2) + '\n',
)
assert.ok(rows[0].drankNL > 0)
assert.ok(
  rows
    .filter((r) => ['ppk28', 'waterRelay', 'MN11', 'MN9', 'BiT'].includes(r.cut) || r.initialWater === 0.94)
    .every((r) => r.drankNL === 0),
)

// Matched contact challenge. Keep it separate from the original 24 trials.
if (!whole) {
  const extras = []
  for (const cut of ['intact', 'waterHalt', 'isnBiT', 'ISN']) {
    trial(495, -11, cut, 0.64, 200)
    extras.push(rows.pop())
  }
  await writeFile(
    new URL('../../results/world/water-halt.json', import.meta.url),
    JSON.stringify(
      { dt: 0.01, columns: ['step', 'swallowedNL', 'mouthNL', 'sips', 'halt'], rows: extras },
      null,
      2,
    ) + '\n',
  )
}
