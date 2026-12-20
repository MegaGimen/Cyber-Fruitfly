import { Habitat, target } from '../habitat/world.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { integrate } from '../habitat/facility.mjs'
import { screen } from '../observe/world/screens.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { installDrive } from './transfer.mjs'
import { VisualDrive } from './field.mjs'
import assert from 'node:assert/strict'
const env = ambient({ temperature: 25, windX: -8, windY: -2.7 })
function sample(arm, wall, blackout, limit = 750) {
  const w = install(
    new Habitat(
      integrate({
        seed: 8402,
        flies: [{ x: -12, y: 0, energy: 0.32, water: 0.94 }],
        food: [target(6, 3.2, { r: 4.9 })],
        env,
        boxes: wall ? [screen('high', 1)] : [],
      }),
    ),
    lock.parameters,
  )
  if (arm !== 'original')
    installDrive(
      w,
      {},
      arm === 'cut' ? { disconnect: true } : arm === 'remove' ? { LLPC1: true, LC33: true, LT51: true } : {},
    )
  const rows = []
  const a = w.flies[0],
    c = a.brain.channels
  while (w.ms < limit) {
    w.env = weather(env, w.t)
    w.light = blackout ? 0 : 1
    w.stepUntil(limit)
    if (c) {
      assert.equal(c.hold, null)
      assert.equal(c.elapsedMS, w.ms)
      const s = a.stimulus
      assert.equal(s.wallL, Math.max(s.retina[0], s.retina[3], s.retina[5]))
      assert.equal(s.wallR, Math.max(s.retina[1], s.retina[4], s.retina[6]))
      assert.equal(s.front, s.retina[2])
      if (blackout || arm !== 'full') assert.equal(c.lightDrive, 0)
    }
    const b = a.brain,
      s = a.stimulus
    rows.push([
      w.ms,
      a.x,
      a.y,
      a.z,
      a.yaw,
      a.speed,
      a.e,
      a.thermal.water,
      s.front,
      s.wallL,
      s.wallR,
      s.left,
      s.right,
      b.turnL,
      b.turnR,
      b.steer,
      b.explore ?? 0,
      a.stats.foodNL,
    ])
  }
  return rows
}
for (const [wall, dark] of [
  [false, false],
  [true, true],
  [true, false],
]) {
  const primary = sample('full', wall, dark)
  const prior = sample('original', wall, dark)
  const absent = sample('cut', wall, dark)
  const cut = sample('remove', wall, dark)
  assert.deepEqual(absent, cut)
  if (wall && !dark) {
    assert.notDeepEqual(primary, prior)
    assert.notDeepEqual(primary, absent)
    // At the initial step the external signals are identical in all arms.
    assert.deepEqual(primary[0].slice(8, 13), absent[0].slice(8, 13))
  } else {
    assert.deepEqual(primary, prior)
    assert.deepEqual(primary, absent)
  }
  console.log(wall, dark, primary.length, primary.at(-1).slice(1, 3))
}
const a = new VisualDrive()
assert.throws(() => a.signal([], 0))
