import assert from 'node:assert/strict'
import fs from 'node:fs'
import { World } from '../endocrine/life.mjs'
import { create } from '../observe/scenes.mjs'
import { encode, receptor } from './memory.mjs'
import { exposeFood, odors } from './experience.mjs'
const results = []
const kc = odors.map((x) => encode(receptor(x)))
const before = (memory) => kc.map((x) => memory.mb.read(x).value)
function acquire(seed, which, cut) {
  const w = new World(seed, 'empty')
  w.flies = []
  w.serial = 0
  const a = w.addFly(-12, 0, 'M', 0, 0.58)
  const m = exposeFood(w, [[14, 4]], [odors[which]])
  w.cut = cut
  const naive = before(m)
  let first = null
  for (let i = 0; i < 600; i++) {
    w.step()
    if (a.foodIntake > 0.01) first ??= w.t
  }
  const delta = before(m).map((v, i) => v - naive[i])
  return { m, first, intake: a.foodIntake, delta, changed: m.changed }
}
function choice(seed, old, swap, block) {
  const w = create(14, seed, old, swap)
  const a = w.flies[0],
    m = a.brain.memory
  assert(m !== old)
  assert.equal(m.changed, old.changed)
  w.cut = { frozen: true, read: block }
  let yAt2,
    chosen = -1
  for (let i = 0; i < 1200; i++) {
    w.step()
    if (i === 199) yAt2 = a.y
    if (a.foodIntake > 0.01) {
      assert.equal(w.food.filter((f) => f.amount < f.initial).length, 1)
      const idx = w.food.findIndex((f) => f.amount < f.initial)
      chosen = idx < 0 ? -1 : swap ? 1 - idx : idx
      break
    }
  }
  assert.deepEqual(before(old), before(m))
  return { chosen, yAt2, time: chosen === -1 ? null : w.t }
}
const seeds = process.argv.includes('--full') ? [312, 859, 1726, 2054, 2266, 5719, 6336, 9231] : [312]
for (const seed of seeds)
  for (const which of [0, 1]) {
    const { m, ...train } = acquire(seed, which, {})
    const blocked = acquire(seed, which, { pam: true })
    assert.equal(blocked.changed, 0)
    const withoutSwallow = acquire(seed, which, { MN11: true })
    assert.equal(withoutSwallow.intake, 0)
    assert.equal(withoutSwallow.changed, 0)
    for (const swap of [false, true]) {
      const intact = choice(seed, m, swap, false)
      const mute = choice(seed, m, swap, true)
      const control = choice(seed, blocked.m, swap, false)
      results.push({ seed, which, swap, ...train, intact, mute, control })
    }
    console.log('acquire', seed, which, train.first, train.changed, train.delta)
  }
const scores = Object.fromEntries(
  ['intact', 'mute', 'control'].map((k) => [
    k,
    {
      chosen: results.filter((r) => r[k].chosen === r.which).length,
      other: results.filter((r) => r[k].chosen === 1 - r.which).length,
      noChoice: results.filter((r) => r[k].chosen < 0).length,
    },
  ]),
)
console.log(scores)
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/experience.json', import.meta.url),
    JSON.stringify({ odors, scores, results }, null, 2) + '\n',
  )
assert(results.every((r) => r.changed && r.delta[r.which] > r.delta[1 - r.which]))
assert(scores.intact.chosen > scores.control.chosen && scores.intact.chosen > scores.mute.chosen)
