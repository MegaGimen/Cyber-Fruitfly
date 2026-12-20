// Hold the public trajectory, sound and odor fixed. Fail immediately if
// inspecting the other body invokes a private physiological getter.
import { Habitat, target } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { sense } from '../habitat/sense.mjs'
import { World } from '../endocrine/life.mjs'
import assert from 'node:assert/strict'
const cfg = integrate({
  seed: 4733,
  food: [target(-5, 0), target(5, 0, { water: true })],
  boxes: [{ left: 9, right: 11, top: 3, bottom: -2, height: 4 }],
  flies: [
    { x: -3, y: 0, energy: 0.85, water: 0.63 },
    { x: -0.4, y: 1.2, sex: 'F', energy: 0.32, water: 0.91 },
  ],
})
function read(guard, body) {
  const w = new Habitat(cfg),
    [a, b] = w.flies
  b.muscle.song = 0.25
  if (guard)
    for (const key of [
      'brain',
      'h',
      'e',
      'thermal',
      'digest',
      'reserves',
      'sex',
      'sleep',
      'vital',
      'stats',
      'command',
      'memory',
      'monitor',
    ]) {
      Object.defineProperty(b, key, {
        get() {
          throw new Error('private neighbor property ' + key)
        },
      })
    }
  let s
  if (body) s = World.prototype.sense.call(w, a)
  else {
    w.t = 0.01
    sense(w, a, w.env, 0.01)
    s = a.stimulus
  }
  return s
}
for (const body of [true, false]) assert.deepStrictEqual(read(true, body), read(false, body))
console.log('Neighbor energy, hormones, neural state and sex remain private on both sensory paths.')
