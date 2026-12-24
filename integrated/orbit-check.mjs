// Matched external intervention: only the volatile emission is disabled.
// No change to neural parameters, contact, nutritional value or water content.
import { IntegratedRoom } from './room.mjs'
import { prepare } from './scenes.mjs'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = new URL('../results/integrated/orbit.json', import.meta.url)
const runs = []
for (const key of ['dropHalf', 'dropFruit']) {
  const w = new IntegratedRoom(prepare(key)),
    a = w.flies[0]
  w.food[0].emit = false
  let last = Math.atan2(a.y, a.x),
    turns = 0,
    near = 0
  for (let i = 0; i < 2000; i++) {
    w.step()
    const theta = Math.atan2(a.y, a.x),
      delta = theta - last
    turns += Math.atan2(Math.sin(delta), Math.cos(delta)) / (2 * Math.PI)
    if (Math.hypot(a.x, a.y) < 5) near++
    last = theta
  }
  const result = { key, ms: w.ms, turns, within5mm: near, foodNL: a.stats.foodNL }
  console.log(result)
  runs.push(result)
}
if (process.argv.includes('--check')) assert.deepEqual(runs, JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(runs, null, 2) + '\n')
