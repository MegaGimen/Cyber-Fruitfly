// Verify chronology through the observation room's own fast-forward and
// normal brain clocks, including all 3,000 living steps after eclosion.
import { Record } from './record.mjs'
import assert from 'node:assert/strict'
import proof from '../results/unified/contact/life.json' with { type: 'json' }
const test = new Record('deposited')
const sample = proof.eggs[0]
assert.equal(test.w.ms, Math.round(sample.at * 1000))
const original = test.w.brood[0]
assert.equal(original.age, sample.egg.age)
assert.deepEqual(original, sample.egg)
while (!test.frame.live && !test.frame.done) {
  test.next()
  assert.ok(test.w.ms < 30 * 86400 * 1000)
}
assert.deepEqual(original.history, sample.transitions)
assert.equal(test.w.ms, Math.round(sample.birthTime * 1000))
const fly = test.w.flies[0]
assert.equal(fly.sex, sample.child.sex)
assert.equal(fly.sleep.phase, sample.phase)
const { x, y } = fly
for (let j = 0; j < 3000; j++) test.next()
assert.equal(fly.stats.foodNL, sample.child.food)
assert.equal(fly.stats.waterNL, sample.child.water)
assert.equal(fly.age, sample.child.elapsed)
assert.equal(fly.thorax.air.total, sample.child.air)
assert.equal(fly.alive, sample.child.alive)
assert.equal(Math.hypot(fly.x - x, fly.y - y), sample.child.distance)
console.log(
  'life record, egg age, all five developmental transitions and 30 adult seconds matched',
  fly.sex,
  fly.stats.foodNL,
  fly.stats.waterNL,
)
