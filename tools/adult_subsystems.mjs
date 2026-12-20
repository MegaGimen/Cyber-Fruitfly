// Open-loop physiology and receptor tests, distinct from all living cohorts.
import { writeFile } from 'node:fs/promises'
import { Habitat, target } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { Cleaning } from '../habitat/cleaning.mjs'
import { ambient, weather, heat } from '../observe/world/weather.mjs'
import { guard } from '../physiology/embodiment.mjs'
import { spend } from '../endocrine/reserves.mjs'
import { WaterDemand } from '../motor/thirst.mjs'
import { EnvironmentCircuit } from '../motor/periphery.mjs'
import { mean } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const { min, max, abs } = Math
const dst = new URL('../results/habitat/subsystems.json', import.meta.url)
const out = { timing: [], demand: [], groom: [] }
function timing(key, ms) {
  const hungry = key === 'sugar',
    warm = key === 'hot'
  const w = new Habitat(
    integrate({
      seed: 65199,
      flies: [{ energy: hungry ? 0.32 : 0.81, water: hungry ? 0.94 : 0.64 }],
      food: warm ? [] : [target(-11, 0, { water: !hungry, molarity: 1 })],
    }),
  )
  // Build the fluid and sugar load exclusively through the ordinary mouth.
  if (!warm) w.run(5)
  const a = w.flies[0],
    h = a.thermal
  // The preparation receives constant rest and a temperature step.
  a.vz = a.body.vx = a.body.vy = a.body.stroke = a.body.legWork = a.body.frequency = 0
  a.physical.support = 1
  const env = weather(ambient({ temperature: warm ? 39 : hungry ? 27 : 23.7, humidity: 40 }), 0)
  const value = () => [
    a.e,
    h.water,
    h.thorax,
    a.h.akh,
    a.h.insulin,
    a.h.tyramine,
    a.digest.crop,
    h.fluid.gut,
    a.vital.capacity,
  ]
  const record = [value()],
    period = ms / 1000
  for (let t = ms; t <= 600000; t += ms) {
    w.t += period
    if (a.alive) {
      heat(a, env, {}, period)
      guard(w, a, period)
      if (a.alive) {
        a.endocrine.secrete(a, {}, period)
        spend(a, (h.metabolic * period) / 4.1, period)
      }
    }
    if (t % 10000 === 0) record.push(value())
  }
  return { key, ms, record, gulp: a.foodIntake * 150, alive: a.alive, death: a.vital.cause }
}
for (const key of ['water', 'sugar', 'hot']) {
  const ref = timing(key, 10)
  out.timing.push(ref)
  if (key !== 'hot') assert.ok(ref.gulp > 0)
  for (const k of [40, 250, 500]) {
    const t = timing(key, k)
    t.errors = ref.record[0].map((_, i) => max(...t.record.map((u, j) => abs(u[i] - ref.record[j][i]))))
    console.log('time', key, k, t.alive, ...t.errors.map((x) => +x.toPrecision(3)))
    out.timing.push(t)
  }
}
for (const arm of ['intact', 'ITP', 'NPFR', 'npfSMP', 'SMP108', 'betaPAM', 'gammaPAM', 'hygro', 'restored']) {
  for (const side of [-1, 1]) {
    const cut = { [arm]: true },
      d = new WaterDemand(),
      e = new EnvironmentCircuit()
    const h = {},
      s = {
        thirst: 1,
        waterLips: [1, 1],
        biT: 0.75,
        temperature: [25, 25],
        humidity: [60 + side * 0.7, 60 - side * 0.7],
      }
    // Six-hour clamp of the osmolality input. The measured endpoint is
    // expression, not an instruction to seek or ingest water.
    const curves = []
    for (let i = 0; i <= 21600; i += 60) {
      for (let k = 0; k < 3; k++) d.step(s, h, i === 0 ? 0.01 : 20, cut)
      if (i % 3600 === 0) curves.push([i, d.expression, mean(d.npf), mean(d.smp), d.value, d.reward])
    }
    for (let j = 0; j < 150; j++) {
      d.step(s, h, 0.01, cut)
      e.sense(s, cut)
    }
    out.demand.push({
      arm,
      side,
      curves,
      ior: d.expression,
      value: d.value,
      reward: d.reward,
      janu: e.janu,
      turn: e.turn,
    })
  }
}
for (const [name, dust] of Object.entries({
  clean: [0, 0, 0],
  head: [0.95, 0, 0],
  left: [0, 0.95, 0],
  right: [0, 0, 0.95],
  mixed: [0.95, 0.95, 0.95],
})) {
  for (const cut of ['intact', 'noWipe', 'noAdapt', 'MGT']) {
    const w = new Habitat(
      integrate({
        seed: 34119,
        dust,
        cut: { [cut]: true },
        food: [],
        flies: [{ energy: 0.68, water: 0.94 }],
      }),
    )
    const a = w.flies[0],
      x = a.clean
    const series = []
    for (const t of [0.2, 1, 3, 10, 30]) {
      w.run(t - w.t)
      series.push([t, x.head, ...x.back.load, a.brain.grooming, x.reach, x.gain, ...x.contact])
    }
    out.groom.push({ name, dust, cut, series })
    if (cut === 'noWipe') assert.deepEqual([x.head, ...x.back.load], dust)
    if (cut === 'intact')
      console.log(name, ...series[2].slice(1, 4).map((x) => +x.toFixed(3)), +series.at(-1)[4].toFixed(5))
  }
}
await writeFile(dst, JSON.stringify(out) + '\n')
