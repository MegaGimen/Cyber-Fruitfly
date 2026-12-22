// Same adult solver, record takeoffs rather than classifying motion by appearance.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/social/flight.json', import.meta.url)
function test(id) {
  const w = new Community(setup(id)),
    a = w.flies[0]
  const flights = []
  let height = 0,
    crossings = []
  while (w.t < 60) {
    const prior = a.thorax.air.total,
      x = a.x
    w.step()
    for (const b of w.boxes) {
      const mid = (b.left + b.right) / 2
      if ((a.x - mid) * (x - mid) <= 0) crossings.push([w.t, a.y, a.z])
      assert.ok(a.z >= b.height || a.y <= b.bottom || a.y >= b.top || a.x <= b.left || a.x >= b.right)
    }
    height = Math.max(height, a.z)
    if (prior < a.thorax.air.total) flights.push(w.t)
  }
  assert.ok(w.maxError < 1e-5)
  return {
    id,
    flights,
    height,
    crossings,
    landings: a.thorax.landed,
    food: a.stats.foodNL,
    water: a.stats.waterNL,
  }
}
const ids = ['open', 'screen', 'pool']
const check = process.argv.includes('--check')
const result = check ? JSON.parse(await readFile(dest)) : ids.map(test)
console.log(result)
assert.deepEqual(
  result.map((r) => r.id),
  ids,
)
assert.ok(result[0].flights.length > 1 && result[0].landings > 0)
assert.ok(result[1].food > 0 && result[1].crossings.length)
assert.ok(result[2].water > 0)
if (!check) await writeFile(dest, JSON.stringify(result, null, 2) + '\n')
