// Deterministic physical observations and intervention checks. Numerical
// drift or a successful control where it must not succeed are test failures.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { MotionMap } from '../motor/local-search.mjs'
import { Compass } from '../motor/compass.mjs'
import { Habitat, target } from './world.mjs'
import vector from '../motor/vector.json' with { type: 'json' }
import { freeze, resume } from './checkpoint.mjs'
import { isDeepStrictEqual } from 'node:util'
const read = async (n) => JSON.parse(await readFile(new URL('../results/' + n + '.json', import.meta.url)))
const sensor = await read('life/sensory')
for (const seed of sensor.holdout) {
  const rows = sensor.rows.filter((x) => x.seed === seed)
  assert.equal(rows.length, 4)
  const felt = rows.filter((x) => x.cut === 'intact'),
    blind = rows.filter((x) => x.cut === 'thermo')
  assert.ok(felt.every((x) => x.side * x.early < 0))
  assert.ok(blind[0].early * blind[1].early > 0)
}
assert.ok(
  sensor.screenedC < sensor.freeC &&
    sensor.initial[0] > sensor.initial[1] &&
    sensor.moved[0] > sensor.moved[1] &&
    sensor.delayed[0] < sensor.delayed[1],
)
for (const r of sensor.probes) {
  const first = r.series[0],
    last = r.series.at(-1)
  assert.ok(first[1] !== first[2] && last[1] === 0 && last[2] === 0)
  assert.ok(first[3] * first[4] < 0 && first.every(Number.isFinite))
}
assert.ok(sensor.vision[0].out[0].signal > 0 && sensor.vision[1].out.every((x) => x.signal === 0))
assert.deepEqual(
  sensor.vision.map((t) => t.out.map((o) => o.retina.length)),
  [
    [7, 8, 0],
    [7, 8, 0],
  ],
)
assert.equal(Object.keys(vector.cells).length, 211)
assert.equal(
  Object.values(vector.edges).reduce((s, a) => s + a.length / 3, 0),
  1569,
)
assert.equal(
  Object.values(vector.edges)
    .flatMap((a) => a.filter((_, i) => i % 3 === 2))
    .reduce((a, b) => a + b, 0),
  46107,
)
// Independent phases between the calibration points and a diagonal drift.
const { cos, sin, hypot, PI } = Math
const dir = new MotionMap()
let align = 0
for (let i = 0; i < 24; i++) {
  const c = new Compass(),
    phase = ((i + 0.381) * PI) / 12
  for (let j = 0; j < 50; j++) c.step({ stripe: [cos(phase), sin(phase)] }, 0)
  const m = dir.process(c, 1, 0.17)
  const aim = phase - Math.atan2(0.17, 1)
  align += (m.x * cos(aim) + m.y * sin(aim)) / hypot(m.x, m.y)
  assert.equal(dir.process(c, 1, 0, { hDeltaB: true }).x, 0)
}
assert.ok(align / 24 > 0.9, align / 24)
const base = {
  seed: 827331,
  memory: true,
  history: true,
  spatial: true,
  food: [target(0, 0)],
  flies: [{ x: -0.6, y: 0, energy: 0.34, water: 0.94 }],
}
const w = new Habitat(base)
w.run(3)
const a = w.flies[0]
assert.ok(a.stats.foodNL > 0 && a.memory.mb.changes().some((x) => x.n > 0) && a.brain.searchMap.charge > 0)
const twin = resume(freeze(w), base)
assert.ok(isDeepStrictEqual(w, twin))
for (const u of [w, twin]) {
  const f = u.food[0]
  f.removed = f.amount
  f.amount = 0
  u.run(2)
}
assert.ok(isDeepStrictEqual(w, twin))
const first = await read('habitat/first-day'),
  restart = await read('habitat/restart')
assert.equal(first.state.ms, 86400000)
assert.equal(restart.state.ms, 87300000)
for (const d of [first, restart]) assert.ok(d.state.maxError < 1e-5 && d.state.flies[0].alive)
assert.deepEqual(restart.continuous.replay, restart.resumed.replay)
assert.ok(restart.resumed.fullStateMatched && restart.continuous.replay.steps > 1000)
console.log(
  'Paired sensors, 46,107 contacts, travel alignment',
  +(align / 24).toFixed(3),
  'and active synaptic restore checked.',
)
const active = await read('habitat/restart-active')
assert.equal(active.state.ms, 87300000)
assert.deepEqual(active.continuous.replay, active.resumed.replay)
assert.ok(active.resumed.fullStateMatched && active.state.maxError < 1e-5)
assert.ok(active.continuous.replay.movingSeconds > 300 && active.continuous.replay.memoryChanges > 0)
