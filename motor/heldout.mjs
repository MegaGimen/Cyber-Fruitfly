// Fixed, independently generated conditions. The trajectory describes the
// stimulus only. Neither identity nor target coordinates reach the neural code.
import assert from 'node:assert/strict'
import { World } from '../endocrine/life.mjs'
import { ObstacleWorld, box } from '../observe/barriers.mjs'
import fs from 'node:fs'
const { sin, cos, hypot, max, min, PI } = Math
const avg = (x) => x.reduce((a, b) => a + b, 0) / x.length
let r = 0xb8a455fc
const uniform = (l, h) => l + (h - l) * ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296)
const pursuit = [],
  walls = []
for (let i = 0; i < 24; i++)
  pursuit.push({
    seed: r,
    start: uniform(-0.53, 0.53),
    east: uniform(-5, 8),
    speed: uniform(8, 19),
    phase: uniform(0, 2 * PI),
    swing: uniform(6, 19),
    lateral: uniform(1.5, 4.4),
    drift: uniform(-6, 6),
    z: uniform(0.7, 5.2),
    vertical: uniform(0.7, 2.75),
  })
for (let i = 0; i < 32; i++)
  walls.push({
    seed: r,
    origin: uniform(-22, -9),
    y: uniform(-4, 4),
    yaw: uniform(-0.25, 0.25),
    obstacle: uniform(-2, 6),
    offset: uniform(-3, 3),
    height: uniform(1.6, 15),
    span: uniform(5.5, 22),
    foodX: uniform(19, 32),
    foodY: uniform(-9, 9),
  })
function chase(c, intervention) {
  const w = new World(c.seed, 'empty'),
    a = w.flies[0]
  a.yaw = c.start
  w.cut = { [intervention]: true }
  let seen = 0,
    faced = 0,
    distance = 0,
    minGap = Infinity,
    air = 0,
    peak = 0
  for (let j = 0; j < 220; j++) {
    const t = w.t
    w.lure = {
      x: c.east + c.speed * t,
      y: c.drift + c.swing * sin(c.lateral * t + c.phase),
      z: c.z + 0.55 * sin(c.vertical * t),
    }
    w.step()
    const dx = w.lure.x - a.x,
      dy = w.lure.y - a.y
    const gap = hypot(dx, dy, w.lure.z - a.z - 1.3)
    if (j >= 40) {
      faced += +(cos(a.yaw - Math.atan2(dy, dx)) > cos(PI / 6))
      distance += gap
      seen++
    }
    minGap = min(minGap, gap)
    air += +(a.z > 0.5)
    peak = max(peak, a.z)
    assert(Number.isFinite(peak + gap + a.yaw))
  }
  return { facing: faced / seen, meanGap: distance / seen, minGap, air: air * 0.01, peak }
}
function wall(c, variant) {
  const b = box(c.obstacle, c.offset, c.span, c.height)
  const w = new ObstacleWorld(c.seed, [b], variant)
  w.flies = []
  w.serial = 0
  const a = w.addFly(c.origin, c.y, 'M', c.yaw, 0.58)
  w.addFood(c.foodX, c.foodY)
  let first = null,
    atMeal = null,
    peak = 0
  for (let j = 0; j < 1200; j++) {
    w.step()
    peak = max(peak, a.z)
    const stat = w.stats[0]
    if (a.x > b.left - 1.5 && a.x < b.right + 1.5 && a.y > b.bottom - 1.5 && a.y < b.top + 1.5)
      assert(a.z >= b.height - 1e-8)
    assert(Number.isFinite(a.x + a.y + a.z + a.e))
    if (!first && a.foodIntake > 0.01) {
      first = (j + 1) * 0.01
      atMeal = { ...stat }
    }
  }
  const { over, around, top = 0, collisions, minClearance } = w.stats[0]
  return { first, atMeal, peak, over, around, top, collisions, minClearance, intake: a.foodIntake }
}
const results = { pursuit: [], walls: [] },
  summary = {}
for (const [trial, conditions, interventions, run] of [
  ['pursuit', pursuit, ['intact', 'track', 'blind', 'AOTU019', 'AOTU025'], chase],
  ['walls', walls, ['visual', 'passive'], wall],
]) {
  summary[trial] = {}
  for (const option of interventions) {
    const test = conditions.map((c) => run(c, option))
    results[trial].push({ option, test })
    const score =
      trial === 'pursuit'
        ? {
            facing: avg(test.map((x) => x.facing)),
            meanGap: avg(test.map((x) => x.meanGap)),
            air: avg(test.map((x) => x.air)),
            flown: test.filter((x) => x.air > 0).length,
          }
        : {
            meals: test.filter((x) => x.first).length,
            cleanMeals: test.filter((x) => x.first && !x.atMeal.collisions).length,
            collisions: test.filter((x) => x.collisions > 0).length,
            over: test.filter((x) => x.atMeal?.over).length,
          }
    console.log(trial, option, score)
    summary[trial][option] = score
  }
}
const output = { conditions: { pursuit, walls }, results, summary }
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/heldout.json', import.meta.url),
    JSON.stringify(output, (k, x) => (typeof x === 'number' ? +x.toFixed(8) : x), 2) + '\n',
  )
assert(summary.pursuit.intact.facing > summary.pursuit.track.facing)
assert(summary.pursuit.intact.facing > summary.pursuit.blind.facing)
assert(summary.walls.visual.cleanMeals > summary.walls.passive.cleanMeals)
