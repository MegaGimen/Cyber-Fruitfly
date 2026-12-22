import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { day, hour, develop } from './time.mjs'
import { daytime } from '../physiology/sleep.mjs'
import assert from 'node:assert/strict'

export function rear(eggs, Room = Community) {
  const entries = eggs.map(({ at, egg }) => ({ at, egg }))
  for (const [i, entry] of entries.entries()) {
    const n = new Room({ ...setup('nursery'), seed: 340171 + i, brood: [] })
    n.brood.push(structuredClone(entry.egg))
    n.ms = Math.round(entry.at * 1000)
    const egg = n.brood[0]
    while (egg.stage < 5) {
      const dt = Math.min(hour, Math.max(0.001, Math.ceil((egg.span - egg.elapsed) * 1000) / 1000))
      n.ms += Math.round(dt * 1000)
      n.t = n.ms / 1000
      n.light = daytime(n.t)
      develop(n, dt)
    }
    entry.transitions = egg.history
    entry.stage = egg.stage
    if (egg.stage === 5) {
      const a = n.flies[0]
      entry.birthTime = n.t
      entry.phase = a.sleep.phase
      assert.ok(Math.abs(a.sleep.phase - (n.t % day)) < 1e-6)
      assert.equal(a.sleep.oldLight, n.light)
      const x = a.x,
        y = a.y
      for (let j = 0; j < 3000; j++) n.step()
      entry.child = {
        sex: a.sex,
        id: a.id,
        elapsed: a.age,
        alive: a.alive,
        distance: Math.hypot(a.x - x, a.y - y),
        food: a.stats.foodNL,
        water: a.stats.waterNL,
        air: a.thorax.air.total,
        error: n.maxError,
      }
      assert.ok(a.age > 29.99 && n.maxError < 1e-5)
    }
  }
  return entries
}
