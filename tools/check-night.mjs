import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Habitat } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { sample } from '../habitat/daily.mjs'
import { attach } from '../night/vision.mjs'
import { attachBlank } from '../night/blank.mjs'
import { attachPower } from '../night/power.mjs'
import { WingImpact } from '../night/impact.mjs'
import { trial, columns } from '../night/assay.mjs'
const { abs, max } = Math
const load = async (name) =>
  JSON.parse(await readFile(new URL('../results/night/' + name + '.json', import.meta.url)))
const base = await load('development')
assert.deepEqual(base.columns, columns)
for (const [i, id] of [
  [0, 'legacyDay'],
  [1, 'day'],
  [2, 'legacyDark'],
  [3, 'dark'],
]) {
  const c = base.cases[i]
  assert.equal(c.mode, id)
  const x = trial({ ...c, seconds: 2 })
  // The final step may be shorter when forced to a round second.
  assert.deepEqual(
    x.history.filter((z) => z[0] < 1.98),
    base.rows[i].history.filter((z) => z[0] < 1.98),
  )
}
function build(cut, light, method) {
  const w = new Habitat(integrate({ seed: 87117, cut, food: [], flies: [{ energy: 0.55, water: 0.72 }] }))
  w.light = light
  if (method) method(w)
  return w
}
for (const key of ['L3', 'Tm9']) {
  const w = build({ [key]: true }, 0, attach)
  w.run(0.5)
  assert.equal(w.flies[0].stimulus.dim, 0)
}
const night = build({}, 0, attachBlank)
night.run(0.5)
const vision = night.flies[0].brain.wings.vision
assert.ok(night.flies[0].stimulus.dim > 0.99)
assert.ok(vision.motion.every((x) => x === 0))
assert.ok(night.flies[0].brain.wings.flow.every((x) => abs(x - 0.32) < 0.002))
const raw = build({}, 1)
const current = build({}, 1, attach)
raw.run(1.2)
current.run(1.2)
assert.deepEqual(sample(raw), sample(current))
const model = build({}, 0, attachPower)
model.run(1.5)
assert.ok(model.maxError < 1e-5)
assert.ok(model.flies[0].strainRoute.drive.every(Number.isFinite))
const force = new WingImpact()
for (const theta of [0, 0.41, -1.08, Math.PI, 3.22]) {
  const a = Array.from(force.sample(theta, 1.28, false))
  const b = Array.from(force.sample(theta + Math.PI * 2, 1.28, false))
  for (let i = 0; i < a.length; i++) assert.ok(abs(a[i] - b[i]) < 1e-6)
}
for (const dx of [0, 1, -1])
  for (const speed of [-220, 0, 220]) {
    const w = { limits: { x: 52, y: 32, z: 38 }, boxes: [] }
    const a = {
      x: 50.5 * dx,
      y: 0,
      z: 9,
      yaw: 0.13,
      body: { frequency: 221, stroke: 1, vx: speed, vy: 0, rot: 1 },
      vz: 0,
      thorax: {},
    }
    const force = new WingImpact()
    force.step(w, a, 0.01, {}, {})
    assert.ok(force.positive <= force.dissipated + 1e-7)
    assert.ok(dx === 0 ? force.peak === 0 : dx * (a.body.vx - speed) <= 0)
    assert.equal(a.body.vy, 0)
  }
console.log(
  'Light, uniform input, developmental traces, force signs, energy bound and sensory projections checked.',
)
