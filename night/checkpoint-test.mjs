// Checkpoint the mechanically and neurally active state. Repeat the
// pre-existing implementation via a separate factory as a baseline.
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { Habitat } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { sample } from '../habitat/daily.mjs'
import { coupled } from './coupled.mjs'
import { attachPower } from './power.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import assert from 'node:assert/strict'
const env = ambient({ windX: 0, gust: 0, temperature: 25 })
const cfg = integrate({
  seed: 40000,
  env,
  food: [],
  cut: {},
  flies: [{ x: -12, y: 0, energy: 0.49, water: 0.94 }],
})
const make = () => new Habitat(cfg)
function to(w, end) {
  const points = []
  while (w.ms < end) {
    w.env = weather(env, w.t)
    w.light = 0
    w.stepUntil(end)
    const a = w.flies[0]
    points.push([
      w.t,
      a.x,
      a.y,
      a.z,
      a.vz,
      a.body.vx,
      a.body.frequency,
      a.body.left,
      a.body.right,
      a.h.insulin,
      a.thorax.flex,
      a.thorax.force,
      a.brain.wings.sweepGain,
    ])
  }
  return points
}
for (const sweep of [0, 1]) {
  const factory = () => coupled(make(), { sweep, pressure: true })
  const w = factory(),
    tag = 'night-self-test-' + sweep
  const prefix = to(w, 1800)
  const state = saveTree(w, tag)
  assert.throws(() => restoreTree(state, factory, tag + 'bad'))
  const t = restoreTree(state, factory, tag)
  const a = t.flies[0]
  assert.equal(a.thorax.brightness.env, t)
  assert.equal(a.brain.wings.source, a.thorax)
  assert.equal(a.brain.wings.strainRoute, a.strainRoute)
  assert.ok(a.thorax.air.total > 0)
  const rest = to(w, 3100)
  assert.deepEqual(to(t, 3100), rest)
  assert.deepEqual(sample(t), sample(w))
  assert.deepEqual(t.flies[0].thorax.events, w.flies[0].thorax.events)
  if (!sweep) {
    const old = attachPower(make())
    assert.deepEqual(to(old, 1800), prefix)
    assert.deepEqual(to(old, 3100), rest)
    assert.deepEqual(sample(old), sample(w))
  } else {
    assert.ok(a.thorax.maxGain > 1 && a.thorax.maxGain <= 1.22)
    assert.ok(a.thorax.integratedGain > 0)
  }
  console.log({
    sweep,
    active: a.thorax.active,
    starts: a.thorax.air.total,
    maxGain: a.thorax.maxGain,
    frames: rest.length,
    bytes: state.length,
  })
}
