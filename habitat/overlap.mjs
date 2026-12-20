// Open-loop agreement only. The articulated donor runs freely. Its measured
// temperatures, kinematics and sensory traces are replayed into a second
// chemistry/oral preparation, with independent hormones, reserves and gut.
// No motor output from the latter can affect the donor or any life trial.
import { loadRuntime, createPhysical } from '../observe/world/node.mjs'
import { Habitat } from './world.mjs'
import { integrate } from './facility.mjs'
import { command } from './controller.mjs'
import { heat, thermalBody, ambient, weather } from '../observe/world/weather.mjs'
import { spend } from '../endocrine/reserves.mjs'
import { ingest, oralSenses } from '../endocrine/feeding.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { guard } from '../physiology/embodiment.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { max, abs } = Math
const rt = await loadRuntime(false)
const dev = process.argv.includes('--dev')
const rows = []
const trial = (key, temperature, cut) => {
  const env = { temperature, windY: 2, humidity: 48 }
  const dry = key === 'water',
    water = dry ? 0.64 : 0.94,
    energy = dry ? 0.65 : 0.32
  const seed = 76403,
    w = createPhysical(rt, dry ? 20 : 1, seed, {
      cut,
      initialWater: water,
      initialEnergy: energy,
      frontAdapt: true,
      tdt: true,
      osmotic: true,
      localVapour: true,
      fluctuation: true,
      env,
      customize(w) {
        w.food[0].x = -11
        w.food[0].y = 0
      },
    })
  const native = w.flies[0]
  // Match the nutritional modulation in both preparations.
  const sensory = w.rig.sense.bind(w.rig)
  w.rig.sense = (a, s) => {
    sensory(a, s)
    s.dopamineGain = a.brain.akhr * (1 - a.h.tyramine)
  }
  const isolated = new Habitat(integrate({ seed, env, cut: w.cut, flies: [{ water, energy }], food: [] }))
  const test = isolated.flies[0]
  const solution = structuredClone(w.food[0])
  const err = {},
    trace = []
  const delta = (k, x, y) => {
    if (!Number.isFinite(x + y)) throw Error('missing ' + k)
    err[k] = max(err[k] ?? 0, abs(x - y))
  }
  try {
    for (let k = 1; k <= 130; k++) {
      // Only the heat balance uses this measured body trajectory.
      const surface = { ...test, body: {}, physical: {} }
      for (const name of ['x', 'y', 'z', 'vz']) surface[name] = native[name]
      for (const name of ['vx', 'vy', 'legWork', 'frequency', 'stroke'])
        surface.body[name] = native.body[name]
      for (const name of ['support', 'sweepGain']) surface.physical[name] = native.physical[name]
      w.step()
      isolated.t = w.t
      heat(surface, w.rig.air, w.cut, 0.01, w.food)
      guard(isolated, test, 0.01)
      test.endocrine.secrete(test, w.cut, 0.01)
      const s = {
        ...native.physical.stimulus,
        oral: test.oral,
        waterPads: [0, 0],
        odorL: [0, 0],
        odorR: [0, 0],
        crop: test.digest.crop,
        forward: 0,
        slip: 0,
      }
      oralSenses(test, s)
      test.demand.step(s, test.h, 0.01, w.cut)
      test.brain.environment.flight.maintenance.seconds = 0.01
      command(test, s, 0.01, w.cut)
      spend(test, (0.01 * test.thermal.metabolic) / 4.1, 0.01)
      const liquid = native.physical.mouth ? solution : null
      if (test.brain.feeding.batch) ingest(test, liquid)
      else test.intake = 0
      for (const field of ['pn', 'mn', 'akhr', 'gustatory', 'hunger'])
        delta(field, native.brain[field], test.brain[field])
      for (const field of ['akh', 'insulin', 'tyramine', 'itp']) delta(field, native.h[field], test.h[field])
      for (const field of ['thorax', 'loss', 'water', 'metabolic'])
        delta(field, native.thermal[field], test.thermal[field])
      for (const field of ['crop', 'volume', 'stored']) {
        const f = field.toLowerCase()
        delta(f, native.digest[f], test.digest[f])
      }
      delta('energy', native.e, test.e)
      delta('heatDamage', native.vital.capacity, test.vital.capacity)
      delta('intakeNL', 150 * native.foodIntake, 150 * test.foodIntake)
      delta('spent', native.thermal.fluid.spentEnergy, test.thermal.fluid.spentEnergy)
      if (k % 10 === 0)
        trace.push([
          k,
          native.e,
          test.e,
          native.thermal.water,
          test.thermal.water,
          native.brain.mn,
          test.brain.mn,
          native.foodIntake * 150,
          test.foodIntake * 150,
        ])
    }
    const a = native.foodIntake * 150,
      b = test.foodIntake * 150
    rows.push({ key, cut, seed, energy, water, env, referenceNL: a, replayNL: b, err, trace })
    console.log(
      key,
      cut,
      temperature,
      a.toFixed(3),
      b.toFixed(3),
      Object.entries(err)
        .filter(([, v]) => v > 1e-8)
        .map(([k, v]) => k + '=' + v.toPrecision(3))
        .join(' '),
    )
  } finally {
    w.rig.dispose()
  }
}
for (const t of dev ? [25] : [23.7, 28.3])
  for (const k of ['water', 'sugar'])
    for (const c of dev ? ['intact'] : ['intact', 'MN9', 'MN11']) trial(k, t, c)
await writeFile(
  new URL('../results/habitat/overlap' + (dev ? '-dev' : '') + '.json', import.meta.url),
  JSON.stringify({ rows }) + '\n',
)
