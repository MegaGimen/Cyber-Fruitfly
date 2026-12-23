// Check the complete heat update against the analytic solution, including
// the unchanged component of wing work. No behavioral equation is under test.
import { weather, thermalBody, heat, standard, temperatureAt } from '../observe/world/weather.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { routine, respirometry } from './budget.mjs'
import assert from 'node:assert/strict'
import power from './power.json' with { type: 'json' }
let n = 0,
  terr = 0,
  eperr = 0
const compat = respirometry({ source: () => 38 })
for (const sex of ['F', 'M'])
  for (const insulin of [0, 0.15, 0.5, 0.85, 1])
    for (const temp of [18, 24, 25, 29, 33])
      for (const humid of [0, 55, 90])
        for (const stroke of [0, 0.35, 1, 1.49])
          for (const support of [0, 0.4, 1])
            for (const fixed of [false, true])
              for (const legWork of [0, 0.9]) {
                const env = weather(
                  {
                    ...standard,
                    temperature: temp,
                    humidity: humid,
                    windX: 54,
                    windY: 15,
                    windZ: 23,
                    gradient: 0.15,
                  },
                  0.101,
                )
                const T = temp + 0.75,
                  scale = 2 ** ((T - 25) / 10)
                const dt = 0.01
                const p = {
                  alive: true,
                  sex,
                  x: 9,
                  y: -4,
                  z: 2,
                  vz: 100,
                  h: { insulin },
                  thermal: thermalBody({ sex }, T),
                  physical: { support, sweepGain: 0.86 },
                  body: { vx: 22, vy: 7, stroke, frequency: 185, legWork },
                }
                hydration(p.thermal, 0.9)
                const reference = structuredClone(p),
                  control = structuredClone(p)
                const cut = { thermalKinetics: support === 1 }
                heat(reference, env, cut, dt)
                compat(control, env, cut, dt)
                assert.deepEqual(reference, control)
                respirometry({ fixed })(p, env, cut, dt)
                const q = p.thermal
                assert.equal(q.loss, reference.thermal.loss)
                assert.deepEqual(q.fluid, reference.thermal.fluid)
                assert.equal(q.water, reference.thermal.water)
                const base = power[sex].fed * insulin + power[sex].starved * (1 - insulin)
                assert.ok(Math.abs(base - routine(sex, insulin)) < 1e-12)
                const amp = Math.min(1.35, stroke)
                const flight = 190 * scale * ((amp * 0.86 * 185) / 218) ** 3
                const expected = 1e-6 * (base * scale * (fixed ? 1 : 1 + 0.12 * legWork) + flight)
                eperr = Math.max(
                  eperr,
                  Math.abs(expected - q.metabolic),
                  Math.abs(flight * 1e-6 - (q.metabolic - q.basal - q.walking)),
                )
                const Re =
                  (0.0012 * env.rho * Math.hypot(22 - env.windX, 7 - env.windY, 100 - env.windZ) * 0.001) /
                  env.mu
                const conductance =
                  (5e-6 * (2 + 0.6 * Math.sqrt(Re) * Math.cbrt(0.71)) * 0.026) / 0.0012 +
                  8e-5 * support +
                  2.2e-4 * amp
                const eq = temperatureAt(env, 9, -4, 2) + (0.84 * expected - q.loss * 2.43) / conductance
                const final = eq + (T - eq) * Math.exp((-dt * conductance) / 0.00335)
                terr = Math.max(terr, Math.abs(q.thorax - final))
                assert.ok(q.tempo > 0 && q.wbf > 0)
                if (cut.thermalKinetics) assert.ok(q.wbf === 1 && q.tempo === 1)
                n++
              }
assert.ok(terr < 1e-10 && eperr < 1e-14, { terr, eperr })
console.log(n, terr, eperr)
