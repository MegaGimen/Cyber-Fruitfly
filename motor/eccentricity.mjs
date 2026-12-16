// How much does each visual projection contribute when the target starts
// away from the midline? All interventions share the same initial angle, target speed and seed.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { World, dt } from '../endocrine/life.mjs'
import { turn } from '../endocrine/brain.mjs'
const { cos, sin, abs, atan2, PI } = Math
const rad = PI / 180
const trials = []
const mean = (rows, key) => rows.reduce((s, t) => s + t[key], 0) / rows.length
const seeds = [33199, 83944, 94441, 42637, 58197, 6781, 18699, 21371]
const cuts = ['intact', 'AOTU019', 'AOTU025', 'track', 'blind']
const angles = [15, 45, 75]
for (const [i, seed] of seeds.entries()) {
  const speed = 7 + (6 * i) / 7
  for (const degrees of angles) {
    for (const side of [-1, 1]) {
      const angle = side * degrees * rad
      for (const cut of cuts) {
        const w = new World(seed, 'empty')
        const a = w.flies[0]
        const { x, y } = a
        if (cut !== 'intact') w.cut[cut] = true
        let turn150, first = null, error = 0
        for (let k = 1; k <= 80; k++) {
          const radius = 18 + w.t * speed
          w.lure = { x: x + radius * cos(angle), y: y + radius * sin(angle), z: 1.65 }
          w.step()
          const bearing = abs(turn(atan2(w.lure.y - a.y, w.lure.x - a.x) - a.yaw)) / rad
          if (k === 15) turn150 = (side * turn(a.yaw)) / rad
          if (k > 40) error += bearing / 40
          if (bearing <= 10 && first === null) first = Math.round(k * dt * 1000)
        }
        assert(Number.isFinite(error + turn150))
        trials.push({ seed, speed, degrees, side, cut, turn150, error, first })
      }
    }
  }
}
const summary = []
for (const degrees of angles) {
  for (const cut of cuts) {
    const group = trials.filter((x) => x.degrees === degrees && x.cut === cut)
    assert.equal(group.length, 16)
    summary.push({
      degrees,
      cut,
      turn150: mean(group, 'turn150'),
      error: mean(group, 'error'),
      aligned: group.filter((x) => x.first !== null).length,
    })
  }
}
console.table(summary.map((x) => ({ ...x, turn150: +x.turn150.toFixed(2), error: +x.error.toFixed(2) })))
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/eccentricity.json', import.meta.url),
    JSON.stringify({ summary, trials }, (k, v) => (typeof v === 'number' ? +v.toFixed(7) : v), 2) + '\n',
  )

// Directional predictions only. An intact near-midline response depends more
// on AOTU019, and removing AOTU025 should have a larger early cost laterally.
const score = (d, cut) => summary.find((s) => s.degrees === d && s.cut === cut)
const cost = (d, cut) => score(d, 'intact').turn150 - score(d, cut).turn150
for (const d of angles) {
  assert(score(d, 'intact').error < score(d, 'track').error)
  assert(score(d, 'intact').error < score(d, 'blind').error)
}
assert(cost(15, 'AOTU019') > cost(15, 'AOTU025'))
assert(cost(75, 'AOTU025') > cost(15, 'AOTU025'))
