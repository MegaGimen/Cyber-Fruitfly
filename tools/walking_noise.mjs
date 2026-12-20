// In a featureless arena, measure rotational bouts from the body, not
// from the generated synaptic input. No feedback from this assay to the fly.
import { writeFile } from 'node:fs/promises'
import { Habitat } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { revision } from '../habitat/checkpoint.mjs'
import { humidityAt, thermalBody, heat, ambient, weather } from '../observe/world/weather.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { Fluctuation } from '../motor/reorient.mjs'
import assert from 'node:assert/strict'
const { abs, PI, sign, max, min } = Math
const quick = process.argv.includes('--dev')
const rows = []
const seeds = quick ? [2009, 3149] : [72733, 52817, 95399, 74088, 67901, 87041]
const duration = quick ? 60 : 120
const cuts = quick ? ['intact', 'fluctuation'] : ['intact', 'fluctuation', 'PFL3', 'DNa02']
for (const seed of seeds)
  for (const k of cuts) {
    const w = new Habitat(
      integrate({
        seed,
        flies: [{ x: 0, y: 0, energy: 0.52, water: 0.94 }],
        food: [],
        env: { temperature: 24, humidity: 65 },
        cut: { [k]: true },
        limits: { x: 3000, y: 3000, z: 90 },
      }),
    )
    const a = w.flies[0]
    const s = { k, seed, duration, secondsMoving: 0, distance: 0, secondsAir: 0, bouts: [], edge: false }
    let ev = null,
      secs = 0
    while (w.t < duration) {
      const t = w.t
      w.stepUntil(duration * 1000)
      const dt = w.t - t,
        speed = (a.turn * 180) / PI
      if (abs(a.x) > 2998 || abs(a.y) > 2998) s.edge = true
      if (a.z > 0.1) s.secondsAir += dt
      const walking = a.physical.support && a.speed > 1
      if (walking) {
        s.secondsMoving += dt
        s.distance += a.speed * dt
      }
      if (walking && abs(speed) > 160 && !ev) {
        ev = { start: t, side: sign(speed), peak: 0, end: null, angle: 0 }
        s.bouts.push(ev)
      }
      if (ev && (!walking || ev.side * speed < 45)) ev = null
      if (ev) {
        ev.peak = max(ev.peak, abs(speed))
        ev.end = w.t
        ev.angle += speed * dt
      }
    }
    const n = a.brain.tonicNoise
    s.inputs = n.events
    s.trip = a.mech.travel
    s.state = n.seed
    assert.ok(a.alive && !s.edge && s.secondsMoving > 0)
    rows.push(s)
    const angles = s.bouts.map((x) => abs(x.angle)).sort((a, b) => a - b)
    const median = angles[Math.floor(angles.length / 2)] ?? 0
    console.log(
      seed,
      k,
      n.events,
      s.secondsMoving.toFixed(1),
      angles.length,
      (angles.length / s.secondsMoving).toFixed(3),
      median.toFixed(1),
    )
  }
const env = weather(ambient({ temperature: 25, humidity: 40 }), 0)
const check = []
for (const dry of [false, true])
  for (const x of [0, 10, 40]) {
    const a = {
      x,
      y: 0,
      z: 0,
      vz: 0,
      body: { vx: 0, vy: 0, stroke: 0, frequency: 0, legWork: 0 },
      physical: { support: 1 },
      sex: 'M',
      alive: true,
    }
    a.thermal = thermalBody(a, 25)
    hydration(a.thermal, 0.88)
    const drop = { x: 0, y: 0, amount: 1, r: 5.8, dry }
    for (let t = 0; t < 300; t++) heat(a, env, {}, 0.2, [drop])
    const h = a.thermal
    assert.equal(h.humidity, humidityAt(env, [drop], x, 0, 1.15))
    assert.ok(h.water < 0.88 && h.fluid.pure === 0 && h.fluid.swallowed === 0 && drop.amount === 1)
    check.push({ dry, x, rh: h.humidity, evap: h.fluid.evaporated })
  }
assert.ok(
  check[0].evap < check[1].evap &&
    check[1].evap < check[2].evap &&
    check[2].evap < check[5].evap &&
    check[3].evap === check[5].evap,
)
const a = new Fluctuation(23, 1),
  b = new Fluctuation(23, 1)
const s = { foot: 1, stroke: 0, wake: 1 }
for (let t = 0; t < 100; t++) {
  for (let i = 0; i < 100; i++) a.step(s, 0.01, {})
  b.step(s, 1, {})
  assert.equal(a.events, b.events)
  assert.equal(a.seed, b.seed)
  assert.ok(abs(a.current - b.current) < 1e-10)
}
await writeFile(
  new URL('../results/habitat/reorient' + (quick ? '-dev' : '') + '.json', import.meta.url),
  JSON.stringify({ revision, seeds, duration, rows, check }) + '\n',
)
